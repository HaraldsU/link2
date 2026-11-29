import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { handleFetch } from '../worker/index.js';

const api = (target) => new Request(`https://lister.test/api/fetch${target === undefined ? '' : '?url=' + encodeURIComponent(target)}`);
const html = (body, init = {}) =>
  new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, ...init });
const redirect = (location, status = 301) => new Response(null, { status, headers: { location } });

async function call(target, fetchImpl, opts = {}) {
  const res = await handleFetch(api(target), { fetchImpl, ...opts });
  return { status: res.status, body: await res.json(), headers: res.headers };
}
const never = () => assert.fail('fetch should not be called');

test('success returns html, finalUrl and upstream status as JSON', async () => {
  const r = await call('https://example.com/', async () => html('<a href="https://iana.org">x</a>'));
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /application\/json/);
  assert.deepEqual(r.body, { html: '<a href="https://iana.org">x</a>', finalUrl: 'https://example.com/', status: 200 });
});

test('sends a browser-like User-Agent, an HTML Accept header and manual redirects', async () => {
  let seen;
  await call('https://example.com/', async (url, init) => { seen = { url: String(url), init }; return html(''); });
  assert.equal(seen.url, 'https://example.com/');
  assert.match(new Headers(seen.init.headers).get('user-agent'), /Mozilla\/5\.0/);
  assert.match(new Headers(seen.init.headers).get('accept'), /text\/html/);
  assert.equal(seen.init.redirect, 'manual');
  assert.ok(seen.init.signal, 'passes an abort signal');
});

test('missing url parameter gives 400', async () => {
  const r = await call(undefined, never);
  assert.equal(r.status, 400);
  assert.match(r.body.error, /url/i);
});

test('invalid url gives 400', async () => {
  assert.equal((await call('not a url', never)).status, 400);
});

test('blocked hosts give 400 without fetching', async () => {
  const r = await call('http://localhost/', never);
  assert.equal(r.status, 400);
  assert.match(r.body.error, /private|local/i);
});

test('redirects are followed and finalUrl reflects the last hop', async () => {
  const hops = {
    'http://example.com/': redirect('https://www.example.com/'),
    'https://www.example.com/': redirect('/landing', 302),
    'https://www.example.com/landing': html('<p>hi</p>'),
  };
  const r = await call('http://example.com/', async (u) => hops[String(u)]);
  assert.equal(r.status, 200);
  assert.equal(r.body.finalUrl, 'https://www.example.com/landing');
});

test('a redirect into a private address is blocked', async () => {
  const r = await call('https://example.com/', async (u) =>
    String(u) === 'https://example.com/' ? redirect('http://169.254.169.254/latest/meta-data') : never());
  assert.equal(r.status, 400);
  assert.match(r.body.error, /private|local/i);
});

test('too many redirects gives 502', async () => {
  let n = 0;
  const r = await call('https://example.com/', async () => redirect(`https://example.com/${++n}`));
  assert.equal(r.status, 502);
  assert.match(r.body.error, /redirect/i);
});

test('non-HTML content type gives 415', async () => {
  const r = await call('https://example.com/img.png', async () =>
    new Response('PNG', { headers: { 'content-type': 'image/png' } }));
  assert.equal(r.status, 415);
  assert.match(r.body.error, /image\/png/);
});

test('application/xhtml+xml is accepted', async () => {
  const r = await call('https://example.com/', async () =>
    new Response('<html/>', { headers: { 'content-type': 'application/xhtml+xml' } }));
  assert.equal(r.status, 200);
});

test('body over the size cap gives 413', async () => {
  const r = await call('https://example.com/', async () => html('x'.repeat(2000)), { maxBytes: 1000 });
  assert.equal(r.status, 413);
});

test('content-length over the cap gives 413 before reading', async () => {
  const r = await call('https://example.com/', async () =>
    html('small', { headers: { 'content-type': 'text/html', 'content-length': '999999' } }), { maxBytes: 1000 });
  assert.equal(r.status, 413);
});

test('timeout gives 504', async () => {
  const hang = (_u, init) => new Promise((_, reject) =>
    init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
  const r = await call('https://example.com/', hang, { timeoutMs: 20 });
  assert.equal(r.status, 504);
  assert.match(r.body.error, /time/i);
});

test('network failure gives 502', async () => {
  const r = await call('https://example.com/', async () => { throw new TypeError('fetch failed'); });
  assert.equal(r.status, 502);
});

test('upstream HTTP error gives 502 naming the status', async () => {
  const r = await call('https://example.com/missing', async () => html('nope', { status: 404 }));
  assert.equal(r.status, 502);
  assert.match(r.body.error, /404/);
});

test('decodes the declared charset', async () => {
  const bytes = new Uint8Array([0x63, 0x61, 0x66, 0xe9]); // "café" in latin1
  const r = await call('https://example.com/', async () =>
    new Response(bytes, { headers: { 'content-type': 'text/html; charset=iso-8859-1' } }));
  assert.equal(r.body.html, 'café');
});

test('default export routes /api/fetch to the handler and the rest to assets', async () => {
  const env = { ASSETS: { fetch: async (req) => new Response(`asset:${new URL(req.url).pathname}`) } };
  const asset = await worker.fetch(new Request('https://lister.test/web/app.js'), env);
  assert.equal(await asset.text(), 'asset:/web/app.js');

  const api400 = await worker.fetch(new Request('https://lister.test/api/fetch'), env);
  assert.equal(api400.status, 400);
});

test('root path redirects to the web UI, preserving the query string', async () => {
  const res = await worker.fetch(new Request('https://lister.test/?url=example.com'), { ASSETS: { fetch: never } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://lister.test/web/?url=example.com');
});

test('non-GET methods on the API give 405', async () => {
  const res = await worker.fetch(new Request('https://lister.test/api/fetch?url=x', { method: 'POST' }), {});
  assert.equal(res.status, 405);
});
