'use strict';

// Quick CLI actions: jadeer.newProject / jadeer.initProject / jadeer.buildMain / jadeer.checkMain.
// A tiny Node script (placed in the workspace temp dir) stands in for the
// native CLI; cliPath is process.execPath so spawn works cross-platform without
// a shell.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMockVscode } = require('./mock-vscode');
const { createProviders } = require('../../extension.js');

function makeTempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  return dir;
}

function scriptFor(action, body) {
  return [
    "'use strict';",
    "const fs = require('fs');",
    "const path = require('path');",
    "const action = " + JSON.stringify(action) + ';',
    "const target = process.argv[2] || '';",
    body
  ].join('\n');
}

function setup(cliPath) {
  const mock = createMockVscode();
  const config = {
    cliPath: cliPath,
    enableDiagnostics: false,
    debounceMs: 0,
    checkTimeoutMs: 10000,
    enableFormatting: false,
    maxAnalysisChars: 400000,
    lsp: { enabled: false }
  };
  const service = {
    setDocument() {}, removeDocument() {}, dispose() {},
    diagnostics: { runCheck() { throw new Error('legacy diagnostics must not run'); }, cancelAll() {} },
    completions() { return []; }, hover() { return null; }, definition() { return null; },
    documentSymbols() { return []; }, foldingRanges() { return []; }, formatDocument() { return []; }
  };
  const env = {
    log: () => {},
    getConfig: () => config,
    showErrorMessage: (message) => { mock.messages.error.push({ message: String(message) }); return Promise.resolve(undefined); },
    createService: () => service
  };
  const result = createProviders(mock, service, env);
  return { mock, config, result, dispose() { try { result.dispose(); } catch (_) { /* ignore */ } } };
}

test('jadeer.newProject: prompts for a path, runs `jadeer new`, and reports the created project', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-new-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    fs.writeFileSync(path.join(workspaceDir, 'new'), scriptFor('new', [
      "fs.mkdirSync(target, { recursive: true });",
      "fs.writeFileSync(path.join(target, 'main.jde'), 'func main() -> void:\\n    print(1)\\n');",
      "process.stdout.write('new-ok ' + target + '\\n');"
    ].join('\n')));
    h.mock.inputBoxValue = path.join(workspaceDir, 'my-app');
    await h.mock.executeCommand('jadeer.newProject');
    assert.equal(h.mock.inputBoxCalls.length, 1);
    assert.ok(fs.existsSync(path.join(workspaceDir, 'my-app', 'main.jde')));
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('项目已创建') && m.message.includes('my-app')));
    assert.equal(h.mock.messages.error.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});

test('jadeer.initProject: runs `jadeer init` in the workspace folder and reports success', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-init-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    fs.writeFileSync(path.join(workspaceDir, 'init'), scriptFor('init', [
      "fs.writeFileSync(path.join(target, 'main.jde'), 'func main() -> void:\\n    print(2)\\n');",
      "process.stdout.write('init-ok ' + target + '\\n');"
    ].join('\n')));
    await h.mock.executeCommand('jadeer.initProject');
    assert.ok(fs.existsSync(path.join(workspaceDir, 'main.jde')));
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('项目已初始化')));
    assert.equal(h.mock.messages.error.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});

test('jadeer.buildMain / jadeer.checkMain: save dirty document and invoke the CLI with the entry path', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-build-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    fs.writeFileSync(path.join(workspaceDir, 'build'), scriptFor('build', "process.stdout.write('build-ok ' + target + '\\n');"));
    fs.writeFileSync(path.join(workspaceDir, 'check'), scriptFor('check', "process.stdout.write('check-ok ' + target + '\\n');"));
    const entry = path.join(workspaceDir, 'main.jde');
    const doc = h.mock.openDocument({ fsPath: entry, text: 'func main() -> void:\n    print(3)\n' });
    h.mock.setActiveEditor(doc);
    let saves = 0;
    doc.isDirty = true;
    doc.save = async () => { saves += 1; doc.isDirty = false; return true; };

    await h.mock.executeCommand('jadeer.buildMain', doc.uri.toString());
    assert.equal(saves, 1, 'build saves the dirty buffer');
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('build 完成')));
    assert.equal(h.mock.messages.error.length, 0);

    await h.mock.executeCommand('jadeer.checkMain', doc.uri.toString());
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('check 完成')));
    assert.equal(h.mock.messages.error.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});

test('jadeer.checkMain: non-zero CLI exit is reported with stderr detail', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-fail-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    fs.writeFileSync(path.join(workspaceDir, 'check'), scriptFor('check', [
      "process.stderr.write('main.jde:1:1: error: broken\\n');",
      "process.exit(4);"
    ].join('\n')));
    const entry = path.join(workspaceDir, 'main.jde');
    const doc = h.mock.openDocument({ fsPath: entry, text: 'func main() -> void:\n    print(4)\n' });
    h.mock.setActiveEditor(doc);
    doc.isDirty = false;
    await h.mock.executeCommand('jadeer.checkMain', doc.uri.toString());
    assert.ok(h.mock.messages.error.some((m) => m.message.includes('check 失败') && m.message.includes('error: broken')));
    assert.equal(h.mock.messages.info.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});
