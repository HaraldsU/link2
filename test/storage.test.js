import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStorage } from '../src/platform/storage.js';

function memoryBackend() {
  const m = new Map();
  return {
    map: m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('set then get round-trips JSON values', async () => {
  const s = createStorage(memoryBackend());
  await s.set('prefs', { sort: 'alpha', dupes: false });
  assert.deepEqual(await s.get('prefs'), { sort: 'alpha', dupes: false });
});

test('get returns the fallback for missing keys', async () => {
  const s = createStorage(memoryBackend());
  assert.equal(await s.get('nope', 'dflt'), 'dflt');
  assert.equal(await s.get('nope'), undefined);
});

test('keys are namespaced in the backend', async () => {
  const b = memoryBackend();
  await createStorage(b).set('theme', 'dark');
  assert.deepEqual([...b.map.keys()], ['ell:theme']);
});

test('corrupt stored JSON yields the fallback', async () => {
  const b = memoryBackend();
  b.setItem('ell:prefs', '{not json');
  assert.equal(await createStorage(b).get('prefs', 'fb'), 'fb');
});

test('remove deletes the key', async () => {
  const s = createStorage(memoryBackend());
  await s.set('theme', 'light');
  await s.remove('theme');
  assert.equal(await s.get('theme', null), null);
});

test('a throwing backend (e.g. blocked storage) degrades silently', async () => {
  const boom = () => { throw new Error('SecurityError'); };
  const s = createStorage({ getItem: boom, setItem: boom, removeItem: boom });
  await s.set('x', 1);
  await s.remove('x');
  assert.equal(await s.get('x', 'fb'), 'fb');
});

test('a missing backend degrades silently', async () => {
  const s = createStorage(null);
  await s.set('x', 1);
  assert.equal(await s.get('x', 'fb'), 'fb');
});
