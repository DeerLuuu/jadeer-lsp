'use strict';

// Regression for the full current std library surface (0.17.0). The catalog
// is curated from docs-site/content/docs/stdlib.md; this test guards against
// silently dropping newer APIs such as std.fs.walk / copy_tree and
// std.async.sleep / yield_now.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const tables = require('../../src/vscode/tokenLists');
const { scan } = require('../../src/vscode/scanner');
const { indexSymbols } = require('../../src/vscode/symbols');
const { getHoverInfo } = require('../../src/vscode/hover');

test('stdlib catalog: all 13 current std modules and their API names are present', () => {
  assert.deepEqual(Object.keys(tables.STD_APIS), [
    'std.fs', 'std.env', 'std.io', 'std.time', 'std.text', 'std.num', 'std.bytes', 'std.json',
    'std.path', 'std.process', 'std.log', 'std.random', 'std.async'
  ]);
  const expected = {
    'std.fs': ['read_text', 'write_text', 'read_bytes', 'write_bytes', 'list_dir', 'exists', 'is_dir', 'is_file', 'mkdir', 'remove', 'rename', 'temp_dir', 'temp_file', 'temp_directory', 'walk', 'copy_file', 'copy_tree'],
    'std.env': ['args', 'get', 'has', 'get_or'],
    'std.io': ['read_line', 'read_all', 'read_all_bytes', 'write', 'write_line', 'write_err', 'write_err_line', 'write_bytes', 'write_err_bytes', 'flush', 'flush_err'],
    'std.time': ['unix_ms', 'monotonic_ms'],
    'std.text': ['utf8_bytes'],
    'std.num': ['float_bits'],
    'std.bytes': ['concat', 'fnv1a64'],
    'std.json': ['is_valid', 'parse', 'kind', 'is_null', 'as_bool', 'as_int', 'as_float', 'as_string', 'as_array', 'as_object', 'stringify', 'stringify_pretty'],
    'std.path': ['separator', 'join', 'normalize', 'basename', 'dirname', 'extname', 'stem', 'is_absolute', 'relative'],
    'std.process': ['run', 'run_bytes'],
    'std.log': ['trace', 'debug', 'info', 'warn', 'error', 'log', 'default_logger', 'create', 'set_level', 'close'],
    'std.random': ['seed', 'randomize', 'next_u64', 'next_int', 'next_range', 'next_float', 'next_bool', 'choice', 'shuffle'],
    'std.async': ['CancelledError', 'spawn', 'sleep', 'yield_now']
  };
  let total = 0;
  for (const mod of Object.keys(expected)) {
    const entries = tables.STD_APIS[mod];
    assert.deepEqual(entries.map((e) => e.name), expected[mod], mod + ' names');
    assert.equal(new Set(entries.map((e) => e.name)).size, entries.length, mod + ' duplicate names');
    for (const e of entries) {
      assert.equal(e.namespace, mod);
      assert.ok(typeof e.signature === 'string' && e.signature.length > 0, mod + '.' + e.name + ' signature');
      assert.ok(typeof e.insert === 'string' && e.insert.length > 0, mod + '.' + e.name + ' insert');
      assert.ok(typeof e.doc === 'string' && e.doc.length > 0, mod + '.' + e.name + ' doc');
      assert.equal(typeof tables.API_DOCS[e.name], 'string');
    }
    total += entries.length;
  }
  assert.equal(total, 84);
  assert.deepEqual(tables.STD_NAMESPACES.std.slice().sort(), Object.keys(expected).map((m) => m.slice(4)).sort());
});

test('stdlib catalog: std.fs.walk and std.async sleep/yield_now have current signatures and hover docs', () => {
  const walk = tables.STD_APIS['std.fs'].find((e) => e.name === 'walk');
  assert.equal(walk.signature, 'walk(root: String, max_depth: int = -1) -> Array[String]');
  assert.ok(walk.doc.includes('max_depth'));
  const sleep = tables.STD_APIS['std.async'].find((e) => e.name === 'sleep');
  assert.equal(sleep.signature, 'sleep(ms: int) -> Task[void]');
  const yieldNow = tables.STD_APIS['std.async'].find((e) => e.name === 'yield_now');
  assert.equal(yieldNow.signature, 'yield_now() -> Task[void]');
  const spawn = tables.STD_APIS['std.async'].find((e) => e.name === 'spawn');
  assert.equal(spawn.signature, 'spawn[T](task: Task[T]) -> void');

  const src = 'from std.fs import walk\nfunc main() -> void:\n    walk("src", -1)\n';
  const sc = scan(src);
  const hover = getHoverInfo(src, sc, src.indexOf('walk("src"') + 2, indexSymbols(src, sc));
  assert.ok(hover, 'std.fs.walk should have hover');
  assert.ok(hover.markdown.includes('std.fs.walk(root: String, max_depth: int = -1) -> Array[String]'));
  assert.ok(hover.markdown.includes('max_depth'));
});
