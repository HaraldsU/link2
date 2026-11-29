// Guards on web/index.html: it is served at "/" by the Worker, so relative
// asset paths would break, and its SEO metadata must stay present and valid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('web/index.html', root), 'utf8');
const attr = (re) => [...html.matchAll(re)].map((m) => m[1]);
const meta = (key) => {
  const m = html.match(new RegExp(`<meta\\s+(?:name|property)="${key}"\\s+content="([^"]*)"`));
  return m && m[1];
};

test('every linked asset and script uses a root-absolute path', () => {
  const refs = [...attr(/<link[^>]*\shref="([^"]+)"/g), ...attr(/<script[^>]*\ssrc="([^"]+)"/g)]
    .filter((h) => !h.startsWith('{{SITE_URL}}'));
  assert.ok(refs.length > 0);
  for (const ref of refs) assert.match(ref, /^\//, `${ref} must start with /`);
});

test('every root-absolute asset reference exists on disk', () => {
  const refs = [...attr(/\s(?:href|src|content)="\{\{SITE_URL\}\}(\/[^"]+)"/g), ...attr(/<(?:link|script)[^>]*\s(?:href|src)="(\/[^"]+)"/g)];
  for (const ref of refs.filter((r) => r !== '/')) {
    assert.ok(existsSync(new URL('.' + ref, root)), `${ref} is missing`);
  }
});

test('title is descriptive and within 60 characters', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  assert.match(title, /link2/);
  assert.ok(title.length <= 60, `title is ${title.length} chars`);
});

test('meta description is 70–160 characters', () => {
  const d = meta('description');
  assert.ok(d, 'missing meta description');
  assert.ok(d.length >= 70 && d.length <= 160, `description is ${d.length} chars`);
});

test('canonical points at the site root via {{SITE_URL}}', () => {
  assert.match(html, /<link rel="canonical" href="\{\{SITE_URL\}\}\/">/);
});

test('Open Graph and Twitter card tags are present with absolute URLs', () => {
  for (const k of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'twitter:card']) {
    assert.ok(meta(k), `missing ${k}`);
  }
  assert.equal(meta('og:url'), '{{SITE_URL}}/');
  assert.match(meta('og:image'), /^\{\{SITE_URL\}\}\/.+\.png$/);
  assert.equal(meta('twitter:card'), 'summary_large_image');
});

test('JSON-LD structured data is valid WebApplication JSON', () => {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'missing JSON-LD');
  const data = JSON.parse(m[1]);
  assert.equal(data['@context'], 'https://schema.org');
  assert.equal(data['@type'], 'WebApplication');
  assert.equal(data.url, '{{SITE_URL}}/');
  assert.ok(data.name && data.description);
});

test('has exactly one h1 and crawlable explanatory content', () => {
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
  assert.ok((html.match(/<h2[\s>]/g) || []).length >= 2, 'expected h2 sections explaining the tool');
});
