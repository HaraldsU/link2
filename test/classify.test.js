import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyLinks } from '../src/core/classify.js';

const PAGE = 'https://www.example.com/articles/post.html';
const L = (href, text = '') => ({ href, text });
const urls = (out) => out.map((l) => l.url);

test('absolute external links are kept with full shape', () => {
  const out = classifyLinks([L('https://other.org/a?b=1', 'Other')], PAGE);
  assert.deepEqual(out, [
    { url: 'https://other.org/a?b=1', host: 'other.org', site: 'other.org', text: 'Other', index: 0, count: 1 },
  ]);
});

test('relative links resolve against the page URL (and are internal)', () => {
  assert.deepEqual(classifyLinks([L('../x'), L('/y'), L('z.html'), L('?q=1')], PAGE), []);
});

test('protocol-relative links resolve to the page scheme', () => {
  assert.deepEqual(urls(classifyLinks([L('//cdn.other.org/lib.js')], PAGE)), ['https://cdn.other.org/lib.js']);
});

test('baseHref takes priority over the page URL when resolving', () => {
  const out = classifyLinks([L('page')], PAGE, { baseHref: 'https://docs.other.org/v2/' });
  assert.deepEqual(urls(out), ['https://docs.other.org/v2/page']);
});

test('a relative baseHref is itself resolved against the page URL', () => {
  const out = classifyLinks([L('page')], PAGE, { baseHref: '/root/' });
  assert.deepEqual(out, []); // still on example.com
});

test('non-web schemes and fragment-only links are dropped', () => {
  const raw = [L('mailto:a@b.com'), L('tel:123'), L('javascript:void(0)'), L('#top'), L('ftp://f.org/x'), L('data:text/plain,hi')];
  assert.deepEqual(classifyLinks(raw, PAGE), []);
});

test('unparseable hrefs are dropped', () => {
  assert.deepEqual(classifyLinks([L('http://')], PAGE), []);
});

test('links to the same site are internal: apex, www and other subdomains', () => {
  const raw = [L('https://example.com/'), L('http://www.example.com/x'), L('https://blog.example.com/')];
  assert.deepEqual(classifyLinks(raw, PAGE), []);
});

test('co.uk sites compare by registrable domain', () => {
  const raw = [L('https://shop.bbc.co.uk/'), L('https://itv.co.uk/')];
  assert.deepEqual(urls(classifyLinks(raw, 'https://www.bbc.co.uk/news')), ['https://itv.co.uk/']);
});

test('subdomainsSeparate keeps other subdomains of the page site', () => {
  const raw = [L('https://blog.example.com/'), L('https://example.com/')];
  const out = classifyLinks(raw, PAGE, { subdomainsSeparate: true });
  assert.deepEqual(urls(out), ['https://blog.example.com/']);
  assert.equal(out[0].site, 'blog.example.com');
});

test('subdomainsSeparate still treats www as the same host', () => {
  assert.deepEqual(classifyLinks([L('https://example.com/')], PAGE, { subdomainsSeparate: true }), []);
});

test('index is the position in the raw link list', () => {
  const raw = [L('/in'), L('https://a.org/'), L('/in2'), L('https://b.org/')];
  assert.deepEqual(classifyLinks(raw, PAGE).map((l) => l.index), [1, 3]);
});

test('duplicates collapse by default, keeping the first and counting all', () => {
  const raw = [L('https://a.org/', 'first'), L('https://b.org/'), L('https://a.org/', 'second'), L('https://a.org/')];
  const out = classifyLinks(raw, PAGE);
  assert.deepEqual(out.map((l) => [l.url, l.count, l.index, l.text]), [
    ['https://a.org/', 3, 0, 'first'],
    ['https://b.org/', 1, 1, ''],
  ]);
});

test('URLs differing only by fragment count as duplicates', () => {
  const out = classifyLinks([L('https://a.org/p#one'), L('https://a.org/p#two')], PAGE);
  assert.equal(out.length, 1);
  assert.equal(out[0].count, 2);
  assert.equal(out[0].url, 'https://a.org/p#one');
});

test('a collapsed duplicate borrows text from a later occurrence if the first has none', () => {
  const out = classifyLinks([L('https://a.org/', ''), L('https://a.org/', 'Named')], PAGE);
  assert.equal(out[0].text, 'Named');
});

test('collapseDuplicates=false keeps every occurrence with count 1', () => {
  const raw = [L('https://a.org/'), L('https://a.org/')];
  const out = classifyLinks(raw, PAGE, { collapseDuplicates: false });
  assert.deepEqual(out.map((l) => [l.index, l.count]), [[0, 1], [1, 1]]);
});

test('an invalid page URL throws', () => {
  assert.throws(() => classifyLinks([], 'not a url'), TypeError);
});
