import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortUrl, rowTitle, countLine, errorMessage, listMessage, normalizePrefs } from '../../extension/lib/view.js';

test('shortUrl drops the scheme and a leading www.', () => {
  assert.equal(shortUrl('https://www.W3.org/TR/?a=1#b'), 'W3.org/TR/?a=1#b');
  assert.equal(shortUrl('http://wwwhat.example/'), 'wwwhat.example/');
});

test('rowTitle shows the full URL and the text, if any', () => {
  assert.equal(rowTitle({ url: 'https://a.example/', text: 'Home' }), 'https://a.example/\nHome');
  assert.equal(rowTitle({ url: 'https://a.example/', text: '' }), 'https://a.example/');
});

test('countLine shows totals, filtering and a non-default sort', () => {
  assert.equal(countLine(12, 12, 'appearance'), '12 external links');
  assert.equal(countLine(1, 1, 'appearance'), '1 external link');
  assert.equal(countLine(3, 12, 'appearance'), '3 of 12 external links');
  assert.equal(countLine(12, 12, 'repeats'), '12 external links · Most repeated first');
});

test('errorMessage explains each failure', () => {
  assert.equal(errorMessage({ code: 'unsupported' }), 'link2 works on regular web pages. Open a website and try again.');
  assert.equal(errorMessage({ code: 'blocked' }), "Your browser doesn't let extensions read this page.");
  assert.equal(errorMessage(new Error('x')), 'Something went wrong.');
});

test('normalizePrefs falls back to defaults for anything invalid', () => {
  const defaults = { sort: 'appearance', showDuplicates: false, subdomainsSeparate: false };
  for (const raw of [null, undefined, 'x', 5, [], { sort: 'gone', showDuplicates: 'yes' }]) {
    assert.deepEqual(normalizePrefs(raw), defaults);
  }
  assert.deepEqual(normalizePrefs({ sort: 'alpha', showDuplicates: true, extra: 1 }), { ...defaults, sort: 'alpha', showDuplicates: true });
});

test('listMessage explains empty and partial lists', () => {
  const partial = 'This page is still loading, so some links may be missing.';
  assert.equal(listMessage({ total: 5, shown: 5, partial: false }), '');
  assert.equal(listMessage({ total: 0, shown: 0, partial: false }), 'No external links found on this page.');
  assert.equal(listMessage({ total: 5, shown: 0, partial: false }), 'No links match the filter.');
  assert.equal(listMessage({ total: 5, shown: 0, partial: true }), 'No links match the filter.');
  assert.equal(listMessage({ total: 5, shown: 5, partial: true }), partial);
  assert.equal(listMessage({ total: 0, shown: 0, partial: true }), partial);
});
