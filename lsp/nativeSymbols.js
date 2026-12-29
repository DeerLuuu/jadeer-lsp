'use strict';

// Native document-symbol bridge: for a saved project file with a valid
// jadeer.json, ask `jadeer symbols --stdout` for the compiler's stable symbol
// export and map the current module to LSP DocumentSymbol[]. Unsaved buffers,
// files outside a manifest project, and CLI failures return null so the
// in-process JS analyzer remains the fail-soft fallback.

const fs = require('fs');
const path = require('path');
const childProcess = require('child_process');
const manifestLib = require('./manifest');

const SYMBOL_KIND = Object.freeze({
  function: 12,
  class: 5,
  trait: 11,
  interface: 11,
  enum: 10,
  enumMember: 22,
  method: 6,
  field: 7,
  property: 7,
  const: 14,
  variable: 13,
  signal: 24
});
const SYMBOL_KIND_DEFAULT = 13;

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function nonNegativeInt(v, fallback) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;
}

/** Convert a 1-based export span into a zero-based LSP Range. */
function spanToRange(span) {
  const s = isObject(span) ? span : {};
  let startLine = Math.max(0, nonNegativeInt(s.startLine, 1) - 1);
  let endLine = Math.max(0, nonNegativeInt(s.endLine, nonNegativeInt(s.startLine, 1)) - 1);
  let startChar = Math.max(0, nonNegativeInt(s.startColumn, 1) - 1);
  let endChar = Math.max(0, nonNegativeInt(s.endColumn, 1) - 1);
  if (endLine < startLine) endLine = startLine;
  if (endLine === startLine && endChar < startChar) endChar = startChar;
  return {
    start: { line: startLine, character: startChar },
    end: { line: endLine, character: endChar }
  };
}

function sortNodes(nodes) {
  nodes.sort((a, b) => {
    if (a.range.start.line !== b.range.start.line) return a.range.start.line - b.range.start.line;
    if (a.range.start.character !== b.range.start.character) return a.range.start.character - b.range.start.character;
    return String(a.name).localeCompare(String(b.name));
  });
  for (const n of nodes) if (n.children.length > 0) sortNodes(n.children);
  return nodes;
}

/**
 * Pure mapping from a jadeer symbols export document to LSP DocumentSymbol[].
 * `module.file` is relative to semaRoot; `entryPath` must be that project
 * file. Returns null when the document is not a usable schemaVersion 1 export
 * or does not contain the entry's module.
 */
function buildDocumentSymbols(exportDoc, entryPath, semaRoot) {
  if (!isObject(exportDoc) || exportDoc.schemaVersion !== 1) return null;
  if (typeof exportDoc.format === 'string' && exportDoc.format !== 'jadeer-symbols') return null;
  if (!Array.isArray(exportDoc.modules) || !Array.isArray(exportDoc.symbols)) return null;
  const rel = manifestLib.slashPath(path.relative(path.resolve(semaRoot), path.resolve(entryPath)));
  if (!rel || rel === '.' || rel.startsWith('../') || path.isAbsolute(rel)) return null;
  const module = exportDoc.modules.find((m) => isObject(m) && typeof m.file === 'string' &&
    manifestLib.slashPath(m.file) === rel);
  if (!module) return null;
  const moduleName = typeof module.name === 'string' ? module.name : '';
  const byQualified = new Map();
  const roots = [];
  for (const raw of exportDoc.symbols) {
    if (!isObject(raw) || typeof raw.qualifiedName !== 'string') continue;
    if (typeof raw.module === 'string' && raw.module !== moduleName) continue;
    const range = spanToRange(raw.span);
    const kind = SYMBOL_KIND[raw.kind] !== undefined ? SYMBOL_KIND[raw.kind] : SYMBOL_KIND_DEFAULT;
    const node = {
      name: typeof raw.name === 'string' ? raw.name : raw.qualifiedName,
      detail: typeof raw.signature === 'string' && raw.signature.length > 0 ? raw.signature : (typeof raw.kind === 'string' ? raw.kind : ''),
      kind,
      range,
      selectionRange: {
        start: { line: range.start.line, character: range.start.character },
        end: {
          line: range.start.line,
          character: range.end.line === range.start.line
            ? Math.min(range.end.character, range.start.character + Math.max(0, String(raw.name || '').length))
            : range.start.character + Math.max(0, String(raw.name || '').length)
        }
      },
      children: [],
      _container: typeof raw.container === 'string' ? raw.container : null,
      _qualified: raw.qualifiedName
    };
    byQualified.set(raw.qualifiedName, node);
  }
  for (const node of byQualified.values()) {
    const parent = node._container ? byQualified.get(node._container) : null;
    if (parent && parent !== node && parent.range.start.line <= node.range.start.line) parent.children.push(node);
    else roots.push(node);
  }
  for (const node of byQualified.values()) { delete node._container; delete node._qualified; }
  return sortNodes(roots);
}

/**
 * Try the native symbols export for a clean saved project document.
 * Returns DocumentSymbol[] or null (fall back to the JS analyzer).
 */
function nativeDocumentSymbols(options) {
  const o = isObject(options) ? options : {};
  const entryPath = typeof o.entryPath === 'string' ? o.entryPath : '';
  if (!entryPath) return null;
  const readFile = typeof o.readFileSync === 'function' ? o.readFileSync : (p) => fs.readFileSync(p, 'utf8');
  let onDisk;
  try { onDisk = readFile(entryPath); } catch (_) { return null; }
  if (typeof o.text === 'string' && onDisk !== o.text) return null; // unsaved buffer: static fallback
  const manifest = manifestLib.findManifest(entryPath);
  if (!manifest || !manifest.valid) return null;
  const spawnSync = typeof o.spawnSync === 'function' ? o.spawnSync : childProcess.spawnSync;
  const cliPath = typeof o.cliPath === 'string' && o.cliPath.length > 0 ? o.cliPath : 'jadeer';
  const timeout = typeof o.timeoutMs === 'number' && o.timeoutMs > 0 ? o.timeoutMs : 5000;
  let result;
  try {
    result = spawnSync(cliPath, ['symbols', entryPath, '--stdout'], {
      cwd: manifest.dir,
      encoding: 'utf8',
      timeout,
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024
    });
  } catch (_) { return null; }
  if (!result || result.error || result.status !== 0) return null;
  let doc;
  try { doc = JSON.parse(result.stdout); } catch (_) { return null; }
  return buildDocumentSymbols(doc, entryPath, manifest.semaRoot);
}

module.exports = {
  SYMBOL_KIND,
  spanToRange,
  buildDocumentSymbols,
  nativeDocumentSymbols
};
