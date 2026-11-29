import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortLinks, SORT_MODES } from '../src/core/sort.js';

// Fixture in page order (index = page position).
const mk = (url, site, index, count = 1) => ({ url, host: new URL(url).hostname, site, text: '', index, count });
const LINKS = [
  mk('https://zeta.com/docs/b', 'zeta.com', 0),
  mk('https://alpha.org/x', 'alpha.org', 1),
  mk('https://zeta.com/docs/a', 'zeta.com', 2),
  mk('https://mid.net/', 'mid.net', 3, 4),
  mk('http://www.zeta.com/about', 'zeta.com', 4),
];
const flat = (groups) => groups.flatMap((g) => g.links.map((l) => l.url));
const sites = (groups) => groups.map((g) => g.site);

test('exposes the seven sort modes in dropdown order', () => {
  assert.deepEqual(SORT_MODES.map((m) => m.id),
    ['appearance', 'alpha', 'repeats', 'site-grouped', 'site-az', 'site-count', 'site-repeats']);
  for (const m of SORT_MODES) assert.equal(typeof m.label, 'string');
});

test('appearance: one ungrouped group in page order', () => {
  const groups = sortLinks(LINKS, 'appearance');
  assert.deepEqual(sites(groups), [null]);
  assert.deepEqual(flat(groups), LINKS.map((l) => l.url));
});

test('alpha: ungrouped, by URL ignoring scheme and www', () => {
  const groups = sortLinks(LINKS, 'alpha');
  assert.deepEqual(sites(groups), [null]);
  assert.deepEqual(flat(groups), [
    'https://alpha.org/x',
    'https://mid.net/',
    'http://www.zeta.com/about',
    'https://zeta.com/docs/a',
    'https://zeta.com/docs/b',
  ]);
});

test('site-grouped: groups by first appearance, links keep page order', () => {
  const groups = sortLinks(LINKS, 'site-grouped');
  assert.deepEqual(sites(groups), ['zeta.com', 'alpha.org', 'mid.net']);
  assert.deepEqual(groups[0].links.map((l) => l.index), [0, 2, 4]);
});

test('site-az: groups alphabetical, links sorted by path', () => {
  const groups = sortLinks(LINKS, 'site-az');
  assert.deepEqual(sites(groups), ['alpha.org', 'mid.net', 'zeta.com']);
  assert.deepEqual(groups[2].links.map((l) => l.url), [
    'http://www.zeta.com/about',
    'https://zeta.com/docs/a',
    'https://zeta.com/docs/b',
  ]);
});

test('site-count: most-linked site first, counting duplicate occurrences', () => {
  const groups = sortLinks(LINKS, 'site-count');
  // mid.net has one entry with count 4; zeta.com has 3; alpha.org 1
  assert.deepEqual(sites(groups), ['mid.net', 'zeta.com', 'alpha.org']);
  assert.deepEqual(groups[1].links.map((l) => l.index), [0, 2, 4]);
});

test('site-count: ties keep first-appearance order', () => {
  const links = [mk('https://b.com/', 'b.com', 0), mk('https://a.com/', 'a.com', 1)];
  assert.deepEqual(sites(sortLinks(links, 'site-count')), ['b.com', 'a.com']);
});

test('alpha: identical sort keys keep page order (stable)', () => {
  const links = [mk('https://a.com/', 'a.com', 0), mk('http://a.com/', 'a.com', 1)];
  assert.deepEqual(sortLinks(links, 'alpha')[0].links.map((l) => l.index), [0, 1]);
});

test('unknown mode falls back to appearance', () => {
  assert.deepEqual(flat(sortLinks(LINKS, 'bogus')), LINKS.map((l) => l.url));
});

test('does not mutate the input array', () => {
  const copy = LINKS.slice();
  for (const m of SORT_MODES) sortLinks(LINKS, m.id);
  assert.deepEqual(LINKS, copy);
});

test('empty input gives no groups', () => {
  assert.deepEqual(sortLinks([], 'appearance'), []);
  assert.deepEqual(sortLinks([], 'site-az'), []);
});

// Fixture with varied duplicate counts (count = ×N badge).
const REP = [
  mk('https://a.com/1', 'a.com', 0, 1),
  mk('https://b.com/1', 'b.com', 1, 3),
  mk('https://a.com/2', 'a.com', 2, 5),
  mk('https://c.com/1', 'c.com', 3, 3),
  mk('https://b.com/2', 'b.com', 4, 2),
  mk('https://a.com/3', 'a.com', 5, 3),
];

test('repeats: ungrouped, highest ×N first', () => {
  const groups = sortLinks(REP, 'repeats');
  assert.deepEqual(sites(groups), [null]);
  assert.deepEqual(groups[0].links.map((l) => l.count), [5, 3, 3, 3, 2, 1]);
});

test('repeats: equal counts keep page order', () => {
  const groups = sortLinks(REP, 'repeats');
  assert.deepEqual(groups[0].links.map((l) => l.index), [2, 1, 3, 5, 4, 0]);
});

test('site-repeats: groups by first appearance, links by ×N within each group', () => {
  const groups = sortLinks(REP, 'site-repeats');
  assert.deepEqual(sites(groups), ['a.com', 'b.com', 'c.com']);
  assert.deepEqual(groups[0].links.map((l) => l.url), ['https://a.com/2', 'https://a.com/3', 'https://a.com/1']);
  assert.deepEqual(groups[1].links.map((l) => l.url), ['https://b.com/1', 'https://b.com/2']);
});

test('site-repeats: equal counts within a group keep page order', () => {
  const links = [mk('https://a.com/x', 'a.com', 0, 2), mk('https://a.com/y', 'a.com', 1, 2)];
  const groups = sortLinks(links, 'site-repeats');
  assert.deepEqual(sites(groups), ['a.com']);
  assert.deepEqual(groups[0].links.map((l) => l.index), [0, 1]);
});
