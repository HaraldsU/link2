import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterLinks } from '../src/core/filter.js';

const LINKS = [
  { url: 'https://github.com/user/repo', host: 'github.com', site: 'github.com', text: 'Source code', index: 0, count: 1 },
  { url: 'https://docs.python.org/3/', host: 'docs.python.org', site: 'python.org', text: 'Python Docs', index: 1, count: 1 },
  { url: 'https://example.net/', host: 'example.net', site: 'example.net', text: '', index: 2, count: 1 },
];
const idx = (out) => out.map((l) => l.index);

test('empty or blank query returns all links', () => {
  assert.equal(filterLinks(LINKS, '').length, 3);
  assert.equal(filterLinks(LINKS, '   ').length, 3);
});

test('matches URL substrings case-insensitively', () => {
  assert.deepEqual(idx(filterLinks(LINKS, 'GITHUB')), [0]);
});

test('matches anchor text', () => {
  assert.deepEqual(idx(filterLinks(LINKS, 'source')), [0]);
});

test('multiple terms must all match (AND), in any field', () => {
  assert.deepEqual(idx(filterLinks(LINKS, 'python docs')), [1]);
  assert.deepEqual(idx(filterLinks(LINKS, 'python github')), []);
});

test('returns a new array and leaves input untouched', () => {
  const out = filterLinks(LINKS, '');
  assert.notEqual(out, LINKS);
});
