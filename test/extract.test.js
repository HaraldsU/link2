import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectLinks } from '../src/core/extract.js';
import { el, fakeDoc } from './helpers.js';

test('returns links in document order with href and text', () => {
  const doc = fakeDoc([
    el('a', { href: 'https://b.com' }, 'B'),
    el('a', { href: '/local' }, 'Local'),
    el('a', { href: 'https://a.com' }, 'A'),
  ]);
  assert.deepEqual(collectLinks(doc).links, [
    { href: 'https://b.com', text: 'B' },
    { href: '/local', text: 'Local' },
    { href: 'https://a.com', text: 'A' },
  ]);
});

test('anchor text is trimmed and inner whitespace collapsed', () => {
  const doc = fakeDoc([el('a', { href: 'https://x.com' }, '\n   Hello \n\t  world  ')]);
  assert.equal(collectLinks(doc).links[0].text, 'Hello world');
});

test('area elements use alt, then title, as their text', () => {
  const doc = fakeDoc([
    el('area', { href: 'https://map.com', alt: 'Map region' }),
    el('area', { href: 'https://t.com', title: 'Titled' }),
  ]);
  assert.deepEqual(collectLinks(doc).links.map((l) => l.text), ['Map region', 'Titled']);
});

test('anchors with no text fall back to aria-label or title', () => {
  const doc = fakeDoc([
    el('a', { href: 'https://i.com', 'aria-label': 'Icon link' }, '  '),
    el('a', { href: 'https://j.com', title: 'Tip' }, ''),
  ]);
  assert.deepEqual(collectLinks(doc).links.map((l) => l.text), ['Icon link', 'Tip']);
});

test('href is trimmed', () => {
  const doc = fakeDoc([el('a', { href: '  https://x.com/  ' }, 'x')]);
  assert.equal(collectLinks(doc).links[0].href, 'https://x.com/');
});

test('baseHref reflects <base href> when present', () => {
  const doc = fakeDoc([], el('base', { href: 'https://cdn.example.com/dir/' }));
  assert.equal(collectLinks(doc).baseHref, 'https://cdn.example.com/dir/');
});

test('baseHref is null without a <base> element', () => {
  assert.equal(collectLinks(fakeDoc([])).baseHref, null);
});
