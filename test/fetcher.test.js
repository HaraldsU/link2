import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorkerFetcher } from '../src/fetchers/worker.js';

const jsonRes = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('calls the endpoint with the encoded url and returns html + finalUrl', async () => {
  let called;
  const fetchPage = createWorkerFetcher({
    endpoint: '/api/fetch',
    fetchImpl: async (u) => { called = u; return jsonRes(200, { html: '<p/>', finalUrl: 'https://e.com/x', status: 200 }); },
  });
  assert.deepEqual(await fetchPage('https://e.com/a?b=1&c'), { html: '<p/>', finalUrl: 'https://e.com/x' });
  assert.equal(called, '/api/fetch?url=https%3A%2F%2Fe.com%2Fa%3Fb%3D1%26c');
});

test('error responses throw with the server message', async () => {
  const fetchPage = createWorkerFetcher({ fetchImpl: async () => jsonRes(415, { error: 'Not HTML' }) });
  await assert.rejects(fetchPage('https://e.com/'), { message: 'Not HTML' });
});

test('error responses without JSON throw a generic message with the status', async () => {
  const fetchPage = createWorkerFetcher({ fetchImpl: async () => new Response('Bad gateway', { status: 502 }) });
  await assert.rejects(fetchPage('https://e.com/'), /502/);
});

test('network failure throws a friendly message', async () => {
  const fetchPage = createWorkerFetcher({ fetchImpl: async () => { throw new TypeError('Failed to fetch'); } });
  await assert.rejects(fetchPage('https://e.com/'), /could not reach/i);
});

test('passes an abort signal through', async () => {
  let seen;
  const fetchPage = createWorkerFetcher({
    fetchImpl: async (_u, init) => { seen = init?.signal; return jsonRes(200, { html: '', finalUrl: 'https://e.com/' }); },
  });
  const ac = new AbortController();
  await fetchPage('https://e.com/', { signal: ac.signal });
  assert.equal(seen, ac.signal);
});

test('an aborted request rethrows the AbortError', async () => {
  const fetchPage = createWorkerFetcher({
    fetchImpl: async () => { throw new DOMException('aborted', 'AbortError'); },
  });
  await assert.rejects(fetchPage('https://e.com/'), { name: 'AbortError' });
});
