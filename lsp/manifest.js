'use strict';

// Shared, side-effect-free jadeer.json discovery for both the VS Code
// extension (quick actions) and the stdio LSP server (project root probing /
// native symbols). The native CLI remains the source of truth for validation:
// this module only reads the fields the client-side integration needs and
// leaves build.* / run.* / metadata intact in `manifest`.

const fs = require('fs');
const path = require('path');

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function isRegularFile(p) {
  try { return fs.statSync(p).isFile(); } catch (_) { return false; }
}

/**
 * Read and parse one jadeer.json. Returns a record even when the file is
 * malformed/unreadable so callers can fall back safely; `valid` is false in
 * that case.
 */
function readManifestFile(manifestPath) {
  const abs = path.resolve(String(manifestPath));
  const dir = path.dirname(abs);
  let info = null;
  try { info = fs.statSync(abs); } catch (err) {
    return { found: false, path: abs, dir, valid: false, manifest: null, error: err && err.message ? err.message : String(err), semaRoot: dir, semaRootConfigured: false, entry: null, entryRaw: null };
  }
  if (!info.isFile()) {
    return { found: false, path: abs, dir, valid: false, manifest: null, error: 'not a file', semaRoot: dir, semaRootConfigured: false, entry: null, entryRaw: null };
  }
  let text;
  try { text = fs.readFileSync(abs, 'utf8'); } catch (err) {
    return { found: true, path: abs, dir, valid: false, manifest: null, error: err && err.message ? err.message : String(err), semaRoot: dir, semaRootConfigured: false, entry: null, entryRaw: null };
  }
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
  let parsed;
  let error = null;
  try { parsed = JSON.parse(text); } catch (err) { parsed = null; error = err && err.message ? err.message : String(err); }
  const valid = error === null && isPlainObject(parsed);
  if (!valid && error === null) error = 'top-level value must be an object';
  const manifest = valid ? parsed : null;
  let semaRoot = dir;
  let semaRootConfigured = false;
  if (valid && typeof manifest.semaRoot === 'string' && manifest.semaRoot.trim() !== '') {
    semaRoot = path.resolve(dir, manifest.semaRoot);
    semaRootConfigured = true;
  }
  let entry = null;
  let entryRaw = null;
  if (valid && typeof manifest.entry === 'string' && manifest.entry.trim() !== '') {
    entryRaw = manifest.entry;
    entry = path.resolve(dir, manifest.entry);
  }
  return { found: true, path: abs, dir, valid, manifest, error, semaRoot, semaRootConfigured, entry, entryRaw };
}

/**
 * Find the nearest jadeer.json at or above the directory of `startPath`.
 * `startPath` is treated as a file path; pass a synthetic file path for a
 * directory target. options.maxLevels limits the ancestor walk.
 */
function findManifest(startPath, options) {
  const opts = isPlainObject(options) ? options : {};
  const start = path.resolve(String(startPath || '.'));
  const maxLevels = typeof opts.maxLevels === 'number' && opts.maxLevels > 0 ? Math.floor(opts.maxLevels) : Number.MAX_SAFE_INTEGER;
  let dir = opts.startDir === true ? start : path.dirname(start);
  for (let k = 0; k < maxLevels; k++) {
    const candidate = path.join(dir, 'jadeer.json');
    if (isRegularFile(candidate)) return readManifestFile(candidate);
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** True when child is parent itself or a descendant (case-insensitive on Windows). */
function isPathInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  if (rel === '') return true;
  return !rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel);
}

/** Normalize a path to forward slashes for matching symbol-export file paths. */
function slashPath(p) {
  return String(p).split(path.sep).join('/');
}

module.exports = {
  isPlainObject,
  readManifestFile,
  findManifest,
  isPathInside,
  slashPath
};
