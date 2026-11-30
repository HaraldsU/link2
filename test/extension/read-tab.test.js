import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTabReader, dropNoscript, snapshot } from '../../extension/lib/read-tab.js';

const tab = { id: 7, index: 2, url: 'https://a.example/p' };
const reader = (t, exec) => createTabReader({
  tabs: { query: async () => (t ? [t] : []) },
  scripting: { executeScript: exec },
});
const ok = async () => [{ result: { html: '<a>', url: 'https://a.example/p2' } }];

test('returns the tab HTML and its current URL', async () => {
  assert.deepEqual(await reader(tab, ok)(), { html: '<a>', finalUrl: 'https://a.example/p2', partial: false, tab });
});

for (const bad of [null, { id: 1 }, { id: 1, url: 'about:addons' }, { id: 1, url: 'chrome://x' }, { id: 1, url: 'file:///x.html' }]) {
  test(`unsupported: ${bad?.url ?? JSON.stringify(bad)}`, () =>
    assert.rejects(reader(bad, ok)(), { name: 'ReadError', code: 'unsupported' }));
}

for (const res of [[], [{}], [{ result: null }], [{ result: { url: 'https://a.example/' } }]]) {
  test(`blocked: ${JSON.stringify(res)}`, () =>
    assert.rejects(reader(tab, async () => res)(), { name: 'ReadError', code: 'blocked' }));
}

test('a refused script is reported as blocked', () =>
  assert.rejects(reader(tab, async () => { throw new Error('Cannot access'); })(), { name: 'ReadError', code: 'blocked' }));

test('queries the active tab of the current window', async () => {
  let seen;
  await createTabReader({
    tabs: { query: async (q) => { seen = q; return [tab]; } },
    scripting: { executeScript: ok },
  })();
  assert.deepEqual(seen, { active: true, currentWindow: true });
});

test('runs snapshot in that tab', async () => {
  let seen;
  await reader(tab, async (arg) => { seen = arg; return ok(); })();
  assert.deepEqual(seen, { target: { tabId: 7 }, func: snapshot });
});

test('snapshot uses only page globals', () => {
  const rebuilt = new Function('document', `return (${snapshot})()`);
  assert.deepEqual(
    rebuilt({ documentElement: { outerHTML: '<html>' }, URL: 'https://a.example/' }),
    { html: '<html>', url: 'https://a.example/' },
  );
});

test('a page that never finishes loading is read as it is, and marked partial', async () => {
  const calls = [];
  const exec = (arg) => { calls.push(arg); return arg.injectImmediately ? ok() : new Promise(() => {}); };
  const read = createTabReader({ tabs: { query: async () => [tab] }, scripting: { executeScript: exec } }, { waitMs: 5 });
  assert.deepEqual(await read(), { html: '<a>', finalUrl: 'https://a.example/p2', partial: true, tab });
  assert.deepEqual(calls, [
    { target: { tabId: 7 }, func: snapshot },
    { target: { tabId: 7 }, func: snapshot, injectImmediately: true },
  ]);
});

test('a page that loads in time is read only once', async () => {
  let calls = 0;
  const read = createTabReader({ tabs: { query: async () => [tab] }, scripting: { executeScript: () => { calls += 1; return ok(); } } }, { waitMs: 5 });
  await read();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(calls, 1);
});

test('an unreadable unfinished page is reported as blocked', () => {
  const exec = async (arg) => (arg.injectImmediately ? [{ result: null }] : new Promise(() => {}));
  const read = createTabReader({ tabs: { query: async () => [tab] }, scripting: { executeScript: exec } }, { waitMs: 5 });
  return assert.rejects(read(), { name: 'ReadError', code: 'blocked' });
});

test('dropNoscript removes every noscript element', () => {
  const removed = [];
  const node = (n) => ({ remove: () => removed.push(n) });
  dropNoscript({ querySelectorAll: (sel) => (sel === 'noscript' ? [node(1), node(2)] : []) });
  assert.deepEqual(removed, [1, 2]);
});
