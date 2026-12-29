'use strict';

// Quick-run feature: CodeLens above top-level `func main(...)` and the
// `jadeer.runMain` command (save dirty buffer, open terminal running the CLI).

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { createMockVscode } = require('./mock-vscode');
const { createProviders } = require('../../extension.js');

function expectedRunCommand(cliPath, entryPath, cwd, semaRoot) {
  const suffix = semaRoot ? ' --sema-root ' + (process.platform === 'win32'
    ? "'" + String(semaRoot).replace(/'/g, "''") + "'"
    : "'" + String(semaRoot).replace(/'/g, "'\\''") + "'") : '';
  if (process.platform === 'win32') {
    const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
    return 'Set-Location -LiteralPath ' + q(cwd) + '; & ' + q(cliPath) + ' run ' + q(entryPath) + suffix;
  }
  const q = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'";
  return 'cd ' + q(cwd) + ' && ' + q(cliPath) + ' run ' + q(entryPath) + suffix;
}

function setup(configOverrides) {
  const mock = createMockVscode();
  const config = Object.assign({
    cliPath: 'C:\\tools\\jadeer.exe',
    enableDiagnostics: false,
    debounceMs: 0,
    checkTimeoutMs: 10000,
    enableFormatting: false,
    maxAnalysisChars: 400000,
    lsp: { enabled: false }
  }, configOverrides || {});
  const errors = [];
  let serviceDisposed = 0;
  const service = {
    setDocument() {},
    removeDocument() {},
    dispose() { serviceDisposed += 1; },
    diagnostics: {
      runCheck() { throw new Error('legacy diagnostics must not run in quick-run tests'); },
      cancelAll() {}
    },
    completions() { return []; },
    hover() { return null; },
    definition() { return null; },
    documentSymbols() { return []; },
    foldingRanges() { return []; },
    formatDocument() { return []; }
  };
  const env = {
    log: () => {},
    getConfig: () => config,
    showErrorMessage: (message) => { errors.push(String(message)); return Promise.resolve(undefined); },
    createService: () => service
  };
  const result = createProviders(mock, service, env);
  return {
    mock, errors, result, service,
    dispose() {
      try { result.dispose(); } catch (_) { /* ignore */ }
      try { service.dispose(); } catch (_) { /* ignore */ }
    },
    get serviceDisposed() { return serviceDisposed; }
  };
}

test('CodeLens: one "▶ Run main" lens on main line, none without main', () => {
  const h = setup();
  try {
    const provider = h.mock.provider('codeLens');
    assert.ok(provider, 'registerCodeLensProvider registered');
    assert.equal(h.mock.registered.codeLens.length, 1);
    assert.equal(h.mock.registered.codeLens[0].selector, 'jadeer');

    const doc = h.mock.openDocument({
      fsPath: path.join(os.tmpdir(), 'jadeer-quick-run', 'main.jde'),
      text: '# func main() -> void:\nfunc helper() -> int:\n    return 1\n\nfunc main() -> void:\n    print(1)\n'
    });
    const lenses = provider.provideCodeLenses(doc);
    assert.equal(lenses.length, 1);
    assert.equal(lenses[0].range.start.line, 4, 'comment and helper lines are skipped');
    assert.equal(lenses[0].range.start.character, 0);
    assert.equal(lenses[0].range.end.line, 4);
    assert.equal(lenses[0].range.end.character, 0);
    assert.equal(lenses[0].command.title, '▶ Run main');
    assert.equal(lenses[0].command.command, 'jadeer.runMain');
    assert.deepEqual(lenses[0].command.arguments, [doc.uri.toString()]);

    const noMain = h.mock.createDocument({ text: 'func helper() -> void:\n    pass\n' });
    assert.deepEqual(provider.provideCodeLenses(noMain), []);

    const nonJadeer = h.mock.createDocument({ text: 'func main() -> void:\n    pass\n', languageId: 'javascript' });
    assert.deepEqual(provider.provideCodeLenses(nonJadeer), []);
    assert.deepEqual(provider.provideCodeLenses(h.mock.createDocument({ text: '' })), []);
  } finally {
    h.dispose();
  }
});

test('jadeer.runMain: saves dirty document and opens a persistent default-shell terminal with the run command', async () => {
  const h = setup();
  try {
    const dir = path.join(os.tmpdir(), 'jadeer-quick-run');
    const entry = path.join(dir, 'main.jde');
    const doc = h.mock.openDocument({ fsPath: entry, text: 'func main() -> void:\n    print(1)\n' });
    h.mock.setActiveEditor(doc);

    let saves = 0;
    doc.isDirty = true;
    doc.save = async () => { saves += 1; doc.isDirty = false; return true; };

    await h.mock.executeCommand('jadeer.runMain', doc.uri.toString());
    assert.equal(saves, 1, 'dirty buffer saved once');
    assert.equal(h.errors.length, 0);
    assert.equal(h.mock.terminals.length, 1);
    const term = h.mock.terminals[0];
    assert.equal(term.options.name, 'Jadeer Run');
    assert.equal(term.options.cwd, path.dirname(entry));
    assert.equal(term.options.shellPath, undefined, 'default interactive shell, not the CLI itself');
    assert.equal(term.options.shellArgs, undefined);
    assert.equal(term.sentText, expectedRunCommand('C:\\tools\\jadeer.exe', entry, path.dirname(entry), path.dirname(entry)));
    assert.equal(term.shown, true);
  } finally {
    h.dispose();
  }
});

test('jadeer.runMain: command palette (no URI arg) runs active Jadeer document; workspace folder used as cwd', async () => {
  const h = setup();
  try {
    const workspaceDir = path.join(os.tmpdir(), 'jadeer-quick-run-ws');
    const entry = path.join(workspaceDir, 'src', 'main.jde');
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    const doc = h.mock.openDocument({ fsPath: entry, text: 'func main() -> void:\n    print(1)\n' });
    h.mock.setActiveEditor(doc);
    doc.isDirty = false;

    await h.mock.executeCommand('jadeer.runMain');
    assert.equal(h.errors.length, 0);
    assert.equal(h.mock.terminals.length, 1);
    const term = h.mock.terminals[0];
    assert.equal(term.options.cwd, workspaceDir);
    assert.equal(term.sentText, expectedRunCommand('C:\\tools\\jadeer.exe', entry, workspaceDir, path.dirname(entry)));
  } finally {
    h.dispose();
  }
});

test('jadeer.runMain: reuses one Jadeer Run terminal across runs; creates a new one after exit', async () => {
  const h = setup();
  try {
    const dir = path.join(os.tmpdir(), 'jadeer-quick-run-reuse');
    const doc1 = h.mock.openDocument({ fsPath: path.join(dir, 'one.jde'), text: 'func main() -> void:\n    print(1)\n' });
    h.mock.setActiveEditor(doc1);
    doc1.isDirty = false;
    await h.mock.executeCommand('jadeer.runMain', doc1.uri.toString());
    assert.equal(h.mock.terminals.length, 1);
    const first = h.mock.terminals[0];
    assert.equal(first.sentText, expectedRunCommand('C:\\tools\\jadeer.exe', doc1.uri.fsPath, path.dirname(doc1.uri.fsPath), path.dirname(doc1.uri.fsPath)));

    const doc2 = h.mock.openDocument({ fsPath: path.join(dir, 'two.jde'), text: 'func main() -> void:\n    print(2)\n' });
    h.mock.setActiveEditor(doc2);
    doc2.isDirty = false;
    await h.mock.executeCommand('jadeer.runMain', doc2.uri.toString());
    assert.equal(h.mock.terminals.length, 1, 'existing Jadeer Run terminal is reused');
    assert.equal(h.mock.terminals[0], first);
    assert.equal(first.sentText, expectedRunCommand('C:\\tools\\jadeer.exe', doc2.uri.fsPath, path.dirname(doc2.uri.fsPath), path.dirname(doc2.uri.fsPath)));

    first.exitStatus = { code: 0 };
    await h.mock.executeCommand('jadeer.runMain', doc2.uri.toString());
    assert.equal(h.mock.terminals.length, 2, 'a terminal whose process exited is replaced');
    assert.notEqual(h.mock.terminals[1], first);
  } finally {
    h.dispose();
  }
});

test('jadeer.runMain: jadeer.json is discovered by the CLI instead of passing --sema-root', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jadeer-project-root-'));
  const h = setup();
  try {
    const srcDir = path.join(root, 'app', 'src');
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(path.join(root, 'jadeer.json'), JSON.stringify({
      name: 'demo', description: '', semaRoot: 'app', entry: 'src/main.jde',
      build: { outDir: 'build', artifactName: 'main.jbc' }, run: { maxSteps: 'unlimited' }
    }), 'utf8');
    const entry = path.join(srcDir, 'main.jde');
    fs.writeFileSync(entry, 'func main() -> void:\n    print(1)\n', 'utf8');
    const doc = h.mock.openDocument({ fsPath: entry, text: 'func main() -> void:\n    print(1)\n' });
    h.mock.setActiveEditor(doc);
    doc.isDirty = false;
    await h.mock.executeCommand('jadeer.runMain', doc.uri.toString());
    assert.equal(h.mock.terminals.length, 1);
    const term = h.mock.terminals[0];
    // No --sema-root: the explicit entry discovers jadeer.json itself and
    // therefore keeps semaRoot/build/run.maxSteps from being bypassed.
    assert.equal(term.sentText, expectedRunCommand('C:\\tools\\jadeer.exe', entry, srcDir, null));
  } finally {
    h.dispose();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('jadeer.runMain: untitled / missing / failed save produce errors and never spawn a terminal', async () => {
  const h = setup();
  try {
    const untitled = h.mock.openDocument({ scheme: 'untitled', text: 'func main() -> void:\n    pass\n' });
    h.mock.setActiveEditor(untitled);
    await h.mock.executeCommand('jadeer.runMain');
    assert.equal(h.mock.terminals.length, 0);
    assert.ok(h.errors.some((m) => m.includes('保存')));

    h.errors.length = 0;
    const entry = path.join(os.tmpdir(), 'jadeer-quick-run', 'fail.jde');
    const doc = h.mock.openDocument({ fsPath: entry, text: 'func main() -> void:\n    pass\n' });
    h.mock.setActiveEditor(doc);
    doc.isDirty = true;
    doc.save = async () => false;
    await h.mock.executeCommand('jadeer.runMain', doc.uri.toString());
    assert.equal(h.mock.terminals.length, 0);
    assert.ok(h.errors.some((m) => m.includes('保存')));
  } finally {
    h.dispose();
  }
});
