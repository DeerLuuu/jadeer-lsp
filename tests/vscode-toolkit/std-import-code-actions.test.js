'use strict';

// 0.18.0: quick fixes that add a missing `from std.<module> import <name>`
// when the compiler reports UndefinedName for a known std API.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildMissingStdImportFixes } = require('../../lsp/stdImports');
const { createMockVscode } = require('./mock-vscode');
const { createProviders } = require('../../extension.js');

function diag(name) {
  return { code: 'UndefinedName', message: "undefined name '" + name + "'" };
}

test('missing std import: inserts a new import at the top when no imports exist', () => {
  const text = 'func main() -> void:\n    is_dir(i)\n';
  const fixes = buildMissingStdImportFixes(text, [diag('is_dir')]);
  assert.equal(fixes.length, 1);
  assert.equal(fixes[0].title, 'Import is_dir from std.fs');
  assert.equal(fixes[0].isPreferred, true);
  assert.deepEqual(fixes[0].edits, [{
    range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
    newText: 'from std.fs import is_dir\n'
  }]);
});

test('missing std import: extends the matching existing import line', () => {
  const text = 'from std.fs import walk\nfunc main() -> void:\n    is_dir(i)\n';
  const fixes = buildMissingStdImportFixes(text, [diag('is_dir')]);
  assert.equal(fixes.length, 1);
  assert.deepEqual(fixes[0].edits, [{
    range: { start: { line: 0, character: 23 }, end: { line: 0, character: 23 } },
    newText: ', is_dir'
  }]);
});

test('missing std import: inserts after the last import when the module is absent', () => {
  const text = 'from std.path import join\nfunc main() -> void:\n    is_dir(i)\n';
  const fixes = buildMissingStdImportFixes(text, [diag('is_dir')]);
  assert.equal(fixes.length, 1);
  assert.deepEqual(fixes[0].edits, [{
    range: { start: { line: 1, character: 0 }, end: { line: 1, character: 0 } },
    newText: 'from std.fs import is_dir\n'
  }]);
});

test('missing std import: already imported or unknown/non-UndefinedName diagnostics produce no fix', () => {
  assert.deepEqual(buildMissingStdImportFixes('from std.fs import is_dir\nfunc main() -> void:\n    is_dir(i)\n', [diag('is_dir')]), []);
  assert.deepEqual(buildMissingStdImportFixes('func main() -> void:\n    nope()\n', [diag('nope')]), []);
  assert.deepEqual(buildMissingStdImportFixes('func main() -> void:\n    is_dir(i)\n', [
    { code: 'TypeMismatch', message: "undefined name 'is_dir'" }
  ]), []);
});

test('missing std import: a name exported by multiple std modules offers both imports, neither preferred', () => {
  const text = 'func main() -> void:\n    write_bytes("x", [])\n';
  const fixes = buildMissingStdImportFixes(text, [diag('write_bytes')]);
  assert.deepEqual(fixes.map((f) => f.title).sort(), ['Import write_bytes from std.fs', 'Import write_bytes from std.io']);
  assert.ok(fixes.every((f) => f.isPreferred === false));
  assert.equal(fixes.length, 2);
});

test('missing std import: CRLF documents use CRLF when a new import line is inserted', () => {
  const text = 'func main() -> void:\r\n    is_dir(i)\r\n';
  const fixes = buildMissingStdImportFixes(text, [diag('is_dir')]);
  assert.equal(fixes[0].edits[0].newText, 'from std.fs import is_dir\r\n');
});

test('VS Code provider: maps UndefinedName diagnostics to a quickfix CodeAction/WorkspaceEdit', () => {
  const mock = createMockVscode();
  const config = {
    cliPath: 'jadeer', enableDiagnostics: false, debounceMs: 0, checkTimeoutMs: 10000,
    enableFormatting: false, maxAnalysisChars: 400000, lsp: { enabled: true }
  };
  const service = {
    setDocument() {}, removeDocument() {}, dispose() {}, diagnostics: { runCheck() {}, cancelAll() {} },
    completions() { return []; }, hover() { return null; }, definition() { return null; },
    documentSymbols() { return []; }, foldingRanges() { return []; }, formatDocument() { return []; }
  };
  const env = { log() {}, getConfig: () => config, showErrorMessage: () => Promise.resolve(undefined), createService: () => service };
  const providers = createProviders(mock, service, env);
  try {
    assert.equal(mock.registered.codeActions.length, 1);
    const provider = mock.provider('codeActions');
    assert.equal(typeof provider.provideCodeActions, 'function');
    const text = 'func main() -> void:\n    is_dir(i)\n';
    const doc = mock.openDocument({ fsPath: 'S:/proj/main.jde', text });
    const actions = provider.provideCodeActions(doc, new mock.Range(1, 4, 1, 10), { diagnostics: [diag('is_dir')] }, { isCancellationRequested: false });
    assert.equal(actions.length, 1);
    assert.equal(actions[0].title, 'Import is_dir from std.fs');
    assert.equal(actions[0].kind, 'quickfix');
    assert.equal(actions[0].isPreferred, true);
    assert.equal(actions[0].edit.edits.length, 1);
    assert.equal(actions[0].edit.edits[0].newText, 'from std.fs import is_dir\n');
    assert.deepEqual(actions[0].edit.edits[0].range, new mock.Range(0, 0, 0, 0));
    assert.equal(actions[0].edit.edits[0].uri.fsPath, doc.uri.fsPath);
  } finally {
    providers.dispose();
  }
});
