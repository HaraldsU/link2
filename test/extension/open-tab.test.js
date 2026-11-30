import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTabOpener, isPlainClick } from '../../extension/lib/open-tab.js';

const source = { id: 7, index: 2 };
function recorder() {
  const calls = [];
  return { calls, create: async (opts) => { calls.push(opts); } };
}

test('opens without focus, right after the source tab', async () => {
  const tabs = recorder();
  await createTabOpener(tabs, source)('https://b.example/');
  assert.deepEqual(tabs.calls, [{ url: 'https://b.example/', active: false, index: 3 }]);
});

test('later links open after earlier ones', async () => {
  const tabs = recorder();
  const open = createTabOpener(tabs, source);
  await Promise.all(['https://b.example/', 'https://c.example/', 'https://d.example/'].map(open));
  assert.deepEqual(tabs.calls.map((c) => [c.url, c.index]), [
    ['https://b.example/', 3], ['https://c.example/', 4], ['https://d.example/', 5],
  ]);
});

test('a failed open does not use up a position', async () => {
  const calls = [];
  const tabs = { create: async (o) => { calls.push(o.index); if (calls.length === 1) throw new Error('no'); } };
  const open = createTabOpener(tabs, source);
  await assert.rejects(open('https://b.example/'), /no/);
  await open('https://c.example/');
  assert.deepEqual(calls, [3, 3]);
});

test('only an unmodified left click is plain', () => {
  const click = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  assert.equal(isPlainClick(click), true);
  assert.equal(isPlainClick({ button: 0 }), true);
  assert.equal(isPlainClick({ ...click, button: 1 }), false);
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey']) {
    assert.equal(isPlainClick({ ...click, [key]: true }), false, key);
  }
});
