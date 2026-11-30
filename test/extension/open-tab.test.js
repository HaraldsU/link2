import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTabOpener, isPlainClick } from '../../extension/lib/open-tab.js';

const source = { id: 7, index: 2 };
// Like a browser: unpinned tabs can't be placed before the pinned ones.
function fakeTabs({ pinned = 0 } = {}) {
  const calls = [];
  return {
    calls,
    strip: [],
    async create(opts) {
      calls.push(opts);
      await Promise.resolve();
      const index = Math.max(opts.index, pinned);
      this.strip.splice(index - pinned, 0, opts.url);
      return { index };
    },
  };
}

test('opens without focus, right after the source tab', async () => {
  const tabs = fakeTabs();
  await createTabOpener(tabs, source)('https://b.example/');
  assert.deepEqual(tabs.calls, [{ url: 'https://b.example/', active: false, index: 3, openerTabId: 7 }]);
});

test('later links open after earlier ones', async () => {
  const tabs = fakeTabs();
  const open = createTabOpener(tabs, source);
  await Promise.all(['https://b.example/', 'https://c.example/', 'https://d.example/'].map((u) => open(u)));
  assert.deepEqual(tabs.calls.map((c) => [c.url, c.index]), [
    ['https://b.example/', 3], ['https://c.example/', 4], ['https://d.example/', 5],
  ]);
});

test('links from a pinned tab keep click order', async () => {
  const tabs = fakeTabs({ pinned: 3 });
  const open = createTabOpener(tabs, { id: 7, index: 0 });
  await Promise.all(['a', 'b', 'c'].map((u) => open(u)));
  assert.deepEqual(tabs.strip, ['a', 'b', 'c']);
});

test('a failed open does not use up a position', async () => {
  const calls = [];
  const tabs = { create: async (o) => { calls.push(o.index); if (calls.length === 1) throw new Error('no'); return { index: o.index }; } };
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
