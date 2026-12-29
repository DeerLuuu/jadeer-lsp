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
      "fs.mkdirSync(path.join(target, 'app'), { recursive: true });",
      "fs.writeFileSync(path.join(target, 'app', 'main.jde'), 'func main() -> void:\\n    print(5)\\n');",
      "fs.writeFileSync(path.join(target, 'jadeer.json'), JSON.stringify({ semaRoot: '.', entry: 'app/main.jde' }));",
      "process.stdout.write('init-ok ' + target + '\\n');"
    ].join('\n')));
    h.mock.infoChoice = '打开入口文件';
    await h.mock.executeCommand('jadeer.initProject');
    assert.ok(fs.existsSync(path.join(workspaceDir, 'main.jde')));
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('项目已初始化')));
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('main.jde + jadeer.json')));
    const opened = h.mock.executedCommands.filter((c) => c.name === 'vscode.open');
    assert.equal(opened.length, 1);
    assert.ok(String(opened[0].args[0].fsPath).endsWith(path.join('app', 'main.jde')));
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

test('build/check quick actions: a jadeer.json project omits --sema-root so manifest entry/build/run defaults apply', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-manifest-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    const appDir = path.join(workspaceDir, 'app');
    fs.mkdirSync(appDir, { recursive: true });
    const entry = path.join(appDir, 'main.jde');
    fs.writeFileSync(entry, 'func main() -> void:\n    print(1)\n');
    fs.writeFileSync(path.join(workspaceDir, 'jadeer.json'), JSON.stringify({
      name: 'demo', description: '', semaRoot: '.', entry: 'app/main.jde',
      build: { outDir: 'build', artifactName: 'main.jbc' }, run: { maxSteps: 'unlimited' }
    }), 'utf8');
    const argvFile = path.join(workspaceDir, 'argv.json');
    fs.writeFileSync(path.join(workspaceDir, 'build'), scriptFor('build', [
      "fs.writeFileSync(path.join(process.cwd(), 'argv.json'), JSON.stringify(process.argv.slice(2)));",
      "process.stdout.write('build-ok\\n');"
    ].join('\n')));
    const doc = h.mock.openDocument({ fsPath: entry, text: fs.readFileSync(entry, 'utf8') });
    h.mock.setActiveEditor(doc);
    await h.mock.executeCommand('jadeer.buildMain', doc.uri.toString());
    assert.deepEqual(JSON.parse(fs.readFileSync(argvFile, 'utf8')), [entry]);
    assert.equal(h.mock.messages.error.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});

test('build quick action: without a manifest it keeps passing the detected --sema-root', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-nomanifest-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    const appDir = path.join(workspaceDir, 'app');
    fs.mkdirSync(appDir, { recursive: true });
    const entry = path.join(appDir, 'other.jde');
    fs.writeFileSync(entry, 'func main() -> void:\n    print(1)\n');
    fs.writeFileSync(path.join(workspaceDir, 'main.jde'), 'func main() -> void:\n    print(2)\n');
    fs.writeFileSync(path.join(workspaceDir, 'build'), scriptFor('build', [
      "fs.writeFileSync(path.join(process.cwd(), 'argv.json'), JSON.stringify(process.argv.slice(2)));",
      "process.stdout.write('build-ok\\n');"
    ].join('\n')));
    const doc = h.mock.openDocument({ fsPath: entry, text: fs.readFileSync(entry, 'utf8') });
    h.mock.setActiveEditor(doc);
    await h.mock.executeCommand('jadeer.buildMain', doc.uri.toString());
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(workspaceDir, 'argv.json'), 'utf8')),
      [entry, '--sema-root', workspaceDir]);
    assert.equal(h.mock.messages.error.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});

test('jadeer.newProject opens the manifest entry file, not a hard-coded main.jde', async () => {
  const workspaceDir = makeTempDir('jadeer-cli-new-entry-');
  const h = setup(process.execPath);
  try {
    h.mock.workspace.workspaceFolders = [{ uri: { fsPath: workspaceDir }, name: 'ws' }];
    fs.writeFileSync(path.join(workspaceDir, 'new'), scriptFor('new', [
      "fs.mkdirSync(path.join(target, 'app'), { recursive: true });",
      "fs.writeFileSync(path.join(target, 'main.jde'), 'func main() -> void:\\n    print(1)\\n');",
      "fs.writeFileSync(path.join(target, 'app', 'main.jde'), 'func main() -> void:\\n    print(3)\\n');",
      "fs.writeFileSync(path.join(target, 'jadeer.json'), JSON.stringify({ semaRoot: '.', entry: 'app/main.jde' }));",
      "process.stdout.write('new-ok ' + target + '\\n');"
    ].join('\n')));
    h.mock.inputBoxValue = path.join(workspaceDir, 'my-app');
    h.mock.infoChoice = '打开入口文件';
    await h.mock.executeCommand('jadeer.newProject');
    const opened = h.mock.executedCommands.filter((c) => c.name === 'vscode.open');
    assert.equal(opened.length, 1);
    assert.ok(String(opened[0].args[0].fsPath).endsWith(path.join('my-app', 'app', 'main.jde')));
    assert.ok(h.mock.messages.info.some((m) => m.message.includes('main.jde + jadeer.json')));
    assert.equal(h.mock.messages.error.length, 0);
  } finally {
    h.dispose();
    fs.rmSync(workspaceDir, { recursive: true, force: true });
  }
});
