// Source guards for the popup: extension security rules, required elements,
// and color tokens that must stay in step with the website.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');
const tagWithId = (html, id) => html.match(new RegExp(`<[^>]*\\sid="${id}"[^>]*>`))?.[0];

test('popup.html has no inline code or remote resources', () => {
  const html = read('extension/popup.html');
  for (const [tag] of html.matchAll(/<script\b[^>]*>/g)) assert.match(tag, /\ssrc="/);
  assert.doesNotMatch(html, /\son\w+=/);
  assert.doesNotMatch(html, /(?:src|href)="(?:https?:)?\/\//);
});

test('theme.js is a classic script in head, before the stylesheet', () => {
  const head = read('extension/popup.html').match(/<head>([\s\S]*)<\/head>/)[1];
  const script = head.match(/<script\b[^>]*src="theme\.js"[^>]*>/);
  assert.ok(script);
  assert.doesNotMatch(script[0], /module|defer|async/);
  assert.ok(script.index < head.indexOf('rel="stylesheet"'));
});

test('popup.html contains every element the script uses', () => {
  const html = read('extension/popup.html');
  for (const id of ['host', 'theme-toggle', 'filter', 'options-btn', 'copy-btn', 'options', 'sort', 'dupes', 'subs', 'count', 'status', 'list']) {
    assert.ok(tagWithId(html, id), `#${id} is missing`);
  }
});

test('controls are labelled and Options starts closed', () => {
  const html = read('extension/popup.html');
  assert.match(tagWithId(html, 'options'), /\shidden\b/);
  assert.match(tagWithId(html, 'options-btn'), /aria-controls="options"/);
  assert.match(tagWithId(html, 'options-btn'), /aria-expanded="false"/);
  assert.match(tagWithId(html, 'status'), /role="status"/);
  assert.match(tagWithId(html, 'filter'), /aria-label="/);
});

test('popup.html turns off DNS lookups for listed links', () => {
  assert.match(read('extension/popup.html'), /<meta http-equiv="x-dns-prefetch-control" content="off">/);
});

test('popup code never injects HTML or uses the network', () => {
  const files = ['popup.js', 'theme.js', ...readdirSync(new URL('extension/lib/', root)).map((f) => `lib/${f}`)];
  for (const f of files) {
    assert.doesNotMatch(read(`extension/${f}`), /innerHTML|insertAdjacentHTML|\bfetch\(|XMLHttpRequest/, f);
  }
});

// Custom properties of the first block with exactly this selector.
function tokens(css, selector) {
  const at = css.indexOf(`${selector} {`);
  assert.notEqual(at, -1, `${selector} is missing`);
  const block = css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

for (const selector of [':root', ':root:not([data-theme="light"])', ':root[data-theme="dark"]']) {
  test(`color tokens match the website for ${selector}`, () => {
    const ours = tokens(read('extension/popup.css'), selector);
    const site = tokens(read('web/styles.css'), selector);
    assert.ok(Object.keys(ours).length > 0);
    for (const [name, value] of Object.entries(ours)) assert.equal(value, site[name], name);
  });
}
