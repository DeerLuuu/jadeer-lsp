'use strict';

// 0.16.0 regressions: full jadeer.json fields, manifest-aware project root,
// native jadeer symbols document symbols, modern syntax fail-soft behavior and
// latest native `check --json` diagnostics compatibility.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const manifestLib = require('../../lsp/manifest');
const rootProbe = require('../../lsp/rootProbe');
const nativeSymbols = require('../../lsp/nativeSymbols');
const features = require('../../lsp/features');
const { runNativeCheck } = require('../../lsp/nativeCheck');

function tempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFile(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return file;
}

test('manifest: full default jadeer.json exposes entry/build/run metadata and resolved paths', () => {
  const root = tempDir('jadeer-manifest-full-');
  try {
    writeFile(path.join(root, 'jadeer.json'), JSON.stringify({
      name: 'demo', description: 'desc', semaRoot: 'app', entry: 'app/src/main.jde',
      build: { outDir: 'build', artifactName: 'main.jbc' }, run: { maxSteps: 1000 }
    }));
    const entry = writeFile(path.join(root, 'app', 'src', 'main.jde'), 'func main() -> void:\n    pass\n');
    const mf = manifestLib.findManifest(entry);
    assert.ok(mf && mf.found && mf.valid);
    assert.equal(mf.semaRoot, path.join(root, 'app'));
    assert.equal(mf.entry, entry);
    assert.equal(mf.entryRaw, 'app/src/main.jde');
    assert.equal(mf.manifest.build.artifactName, 'main.jbc');
    assert.equal(mf.manifest.run.maxSteps, 1000);
    assert.equal(rootProbe.findProjectRoot(entry, '', {}), path.join(root, 'app'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('rootProbe: valid jadeer.json semaRoot takes precedence over imports/main.jde heuristics', () => {
  const root = tempDir('jadeer-manifest-root-');
  try {
    writeFile(path.join(root, 'jadeer.json'), JSON.stringify({ semaRoot: 'src', entry: 'src/main.jde' }));
    writeFile(path.join(root, 'main.jde'), 'func main() -> void:\n    pass\n');
    const entry = writeFile(path.join(root, 'src', 'main.jde'), 'func main() -> void:\n    pass\n');
    assert.equal(rootProbe.findProjectRoot(entry, '', {}), path.join(root, 'src'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('nativeSymbols: maps jadeer symbols JSON to nested LSP DocumentSymbol[]', () => {
  const root = tempDir('jadeer-native-symbols-map-');
  try {
    const entry = path.join(root, 'app', 'main.jde');
    const doc = {
      schemaVersion: 1,
      format: 'jadeer-symbols',
      mode: 'project',
      entry: 'app/main.jde',
      files: [],
      modules: [{ name: 'app.main', file: 'app/main.jde' }],
      symbols: [
        { name: 'Box', qualifiedName: 'app.main::Box', kind: 'class', module: 'app.main', container: null, signature: 'class Box[T]', span: { startLine: 1, startColumn: 1, endLine: 10, endColumn: 1 } },
        { name: 'value', qualifiedName: 'app.main::Box.value', kind: 'field', module: 'app.main', container: 'app.main::Box', signature: 'var value: T', span: { startLine: 2, startColumn: 5, endLine: 2, endColumn: 18 } },
        { name: 'changed', qualifiedName: 'app.main::Box.changed', kind: 'signal', module: 'app.main', container: 'app.main::Box', signature: 'signal changed(amount: int)', span: { startLine: 3, startColumn: 5, endLine: 3, endColumn: 32 } },
        { name: 'main', qualifiedName: 'app.main::main', kind: 'function', module: 'app.main', container: null, signature: 'func main() -> void', span: { startLine: 12, startColumn: 1, endLine: 14, endColumn: 1 } }
      ],
      edges: []
    };
    const roots = nativeSymbols.buildDocumentSymbols(doc, entry, root);
    assert.ok(Array.isArray(roots));
    assert.deepEqual(roots.map((r) => r.name), ['Box', 'main']);
    assert.equal(roots[0].kind, 5);
    assert.equal(roots[0].range.start.line, 0);
    assert.deepEqual(roots[0].children.map((c) => c.name), ['value', 'changed']);
    assert.equal(roots[0].children[0].kind, 7);
    assert.equal(roots[0].children[1].kind, 24);
    assert.equal(roots[1].kind, 12);
    assert.equal(nativeSymbols.buildDocumentSymbols(doc, path.join(root, 'other.jde'), root), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('nativeSymbols: clean manifest project calls `jadeer symbols <entry> --stdout` without --sema-root; dirty buffers fall back', () => {
  const root = tempDir('jadeer-native-symbols-call-');
  try {
    writeFile(path.join(root, 'jadeer.json'), JSON.stringify({ semaRoot: '.', entry: 'main.jde' }));
    const entry = writeFile(path.join(root, 'main.jde'), 'func main() -> void:\n    pass\n');
    const doc = {
      schemaVersion: 1, format: 'jadeer-symbols',
      modules: [{ name: 'main', file: 'main.jde' }],
      symbols: [{ name: 'main', qualifiedName: 'main::main', kind: 'function', module: 'main', container: null, span: { startLine: 1, startColumn: 1, endLine: 2, endColumn: 9 } }]
    };
    let calls = 0;
    let observed = null;
    const result = nativeSymbols.nativeDocumentSymbols({
      cliPath: 'jadeer.exe', entryPath: entry, text: fs.readFileSync(entry, 'utf8'),
      readFileSync: (p) => fs.readFileSync(p, 'utf8'),
      spawnSync: (cli, args, opts) => {
        calls += 1; observed = { cli, args, opts };
        return { status: 0, stdout: JSON.stringify(doc), stderr: '' };
      }
    });
    assert.equal(calls, 1);
    assert.deepEqual(observed.args, ['symbols', entry, '--stdout']);
    assert.equal(observed.opts.cwd, root);
    assert.equal(result[0].name, 'main');
    const dirty = nativeSymbols.nativeDocumentSymbols({
      cliPath: 'jadeer.exe', entryPath: entry, text: 'func main() -> void:\n    print(2)\n',
      readFileSync: (p) => fs.readFileSync(p, 'utf8'),
      spawnSync: () => { calls += 1; return { status: 0, stdout: '{}', stderr: '' }; }
    });
    assert.equal(dirty, null);
    assert.equal(calls, 1);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('modern syntax: async/await, signal and generic types never crash LSP feature handlers', () => {
  const uri = 'file:///virtual/async-signal-generics-016.jde';
  const text = [
    'from std.async import yield_now',
    '',
    'class Box[T]:',
    '    var value: T',
    '    signal changed(amount: int)',
    '',
    '    func get() -> T:',
    '        return self.value',
    '',
    'func greet(name: String) -> String:',
    '    await yield_now()',
    '    return "hello " + name',
    '',
    'func main() -> void:',
    '    var b: Box[int] = Box[int].new()',
    '    print(await greet("jadeer"))',
    ''
  ].join('\n');
  const doc = { uri, languageId: 'jadeer', version: 1, text };
  const ctx = {
    getDocument: (u) => (u === uri ? doc : null),
    getMaxDocumentChars: () => 400000,
    getConfig: () => ({ cliPath: 'not-a-real-jadeer-exe', checkTimeoutMs: 1000 }),
    log: () => {}
  };
  const params = { textDocument: { uri } };
  const outline = features.documentSymbol(params, ctx);
  assert.ok(Array.isArray(outline));
  const box = outline.find((n) => n.name === 'Box');
  assert.ok(box, 'generic class Box should be indexed');
  assert.deepEqual(box.children.map((c) => c.name).sort(), ['changed', 'get', 'value']);
  assert.equal(box.children.find((c) => c.name === 'changed').kind, 24);
  assert.ok(outline.some((n) => n.name === 'greet'));
  assert.doesNotThrow(() => features.completion({ textDocument: { uri }, position: { line: 14, character: 4 } }, ctx));
  assert.doesNotThrow(() => features.hover({ textDocument: { uri }, position: { line: 10, character: 8 } }, ctx));
  assert.doesNotThrow(() => features.definition({ textDocument: { uri }, position: { line: 14, character: 22 } }, ctx));
  assert.doesNotThrow(() => features.foldingRange(params, ctx));
});

test('native check --json: latest runtime diagnostics still map (skipped when no native CLI is available)', async (t) => {
  const candidates = [
    process.env.JADEER_NATIVE_CLI,
    path.resolve(__dirname, '..', '..', 'build', 'Release', process.platform === 'win32' ? 'jadeer.exe' : 'jadeer'),
    path.resolve(__dirname, '..', '..', '..', 'jadeer', 'build', 'Release', process.platform === 'win32' ? 'jadeer.exe' : 'jadeer'),
    path.resolve(__dirname, '..', '..', '..', 'jadeer-public', 'build', 'Release', process.platform === 'win32' ? 'jadeer.exe' : 'jadeer')
  ].filter((p) => typeof p === 'string' && p.length > 0 && fs.existsSync(p));
  if (candidates.length === 0) { t.skip('no native jadeer.exe'); return; }
  const cliPath = candidates[0];
  const dir = tempDir('jadeer-lsp-check-json-');
  try {
    const bad = writeFile(path.join(dir, 'bad.jde'), 'func main() -> void:\n    print(undefined_name)\n');
    const good = writeFile(path.join(dir, 'good.jde'), 'func main() -> void:\n    print(1)\n');
    const badResult = await runNativeCheck({ cliPath, entry: bad, semaRoot: null, cwd: dir, timeoutMs: 15000 });
    assert.equal(badResult.kind, 'ok');
    assert.equal(badResult.exitCode, 4);
    assert.equal(badResult.document.schemaVersion, 1);
    assert.equal(badResult.document.ok, false);
    assert.equal(badResult.document.diagnostics[0].code, 'UndefinedName');
    const goodResult = await runNativeCheck({ cliPath, entry: good, semaRoot: null, cwd: dir, timeoutMs: 15000 });
    assert.equal(goodResult.kind, 'ok');
    assert.equal(goodResult.exitCode, 0);
    assert.deepEqual(goodResult.document.diagnostics, []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
