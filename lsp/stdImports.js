'use strict';

// Missing standard-library import quick fixes. The compiler reports
// UndefinedName for calls such as is_dir(...) when the name was not imported.
// This pure helper turns those diagnostics into minimal text edits; the VS Code
// layer maps the edits to CodeActions/WorkspaceEdits and the LSP server stays
// unchanged.

const tables = require('../src/vscode/tokenLists');

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function normalizeNewline(text) {
  return String(text).includes('\r\n') ? '\r\n' : '\n';
}

function parseImports(lines) {
  const imports = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = /^\s*from\s+(std\.[A-Za-z_][A-Za-z0-9_]*)\s+import\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const codePart = m[2];
    let namesPart = codePart;
    let hasInlineComment = false;
    const hash = codePart.indexOf('#');
    if (hash !== -1) {
      namesPart = codePart.slice(0, hash).trim();
      hasInlineComment = true;
    }
    const names = [];
    for (const part of namesPart.split(',')) {
      const item = part.trim();
      if (!item) continue;
      const imported = item.split(/\s+as\s+/i)[0].trim();
      if (imported) names.push(imported);
    }
    imports.push({ line: i, module: m[1], names, hasInlineComment });
  }
  return imports;
}

function moduleCandidatesForName(name) {
  const modules = [];
  for (const mod of Object.keys(tables.STD_APIS || {})) {
    const entries = tables.STD_APIS[mod] || [];
    if (entries.some((e) => e && e.name === name)) modules.push(mod);
  }
  return modules;
}

/**
 * Build pure quick-fix descriptors from VS Code-style diagnostics.
 *
 * options: { diagnostics: Array<{code, message}>, tables? }
 * returns Array<{ title, kind:'quickfix', isPreferred, module, name, edits:[{range:{start,end},newText}] }>
 *
 * `range` is zero-based LSP/VS Code style. Only UndefinedName diagnostics whose
 * name is a known std API produce fixes.
 */
function buildMissingStdImportFixes(text, diagnostics, options) {
  const source = typeof text === 'string' ? text : '';
  const lines = source.split(/\r\n|\n|\r/);
  const newline = normalizeNewline(source);
  const imports = parseImports(lines);
  const lastImportLine = imports.reduce((max, imp) => Math.max(max, imp.line), -1);
  const list = Array.isArray(diagnostics) ? diagnostics : [];
  const seen = new Set();
  const fixes = [];
  for (const d of list) {
    if (!isObject(d)) continue;
    if (String(d.code === undefined || d.code === null ? '' : d.code) !== 'UndefinedName') continue;
    const message = typeof d.message === 'string' ? d.message : '';
    const m = /undefined name ['"]([A-Za-z_][A-Za-z0-9_]*)['"]/.exec(message);
    if (!m) continue;
    const name = m[1];
    const modules = moduleCandidatesForName(name);
    if (modules.length === 0) continue;
    for (const mod of modules) {
      const key = mod + '.' + name;
      if (seen.has(key)) continue;
      seen.add(key);
      const existing = imports.find((imp) => imp.module === mod);
      const alreadyImported = imports.some((imp) => imp.names.includes(name));
      if (alreadyImported) continue;
      let edit;
      if (existing && !existing.hasInlineComment) {
        edit = {
          range: {
            start: { line: existing.line, character: lines[existing.line].length },
            end: { line: existing.line, character: lines[existing.line].length }
          },
          newText: ', ' + name
        };
      } else {
        const insertLine = lastImportLine >= 0 ? lastImportLine + 1 : 0;
        edit = {
          range: {
            start: { line: insertLine, character: 0 },
            end: { line: insertLine, character: 0 }
          },
          newText: 'from ' + mod + ' import ' + name + newline
        };
      }
      fixes.push({
        title: 'Import ' + name + ' from ' + mod,
        kind: 'quickfix',
        isPreferred: modules.length === 1,
        module: mod,
        name,
        edits: [edit]
      });
    }
  }
  return fixes;
}

module.exports = {
  buildMissingStdImportFixes,
  parseImports,
  moduleCandidatesForName
};
