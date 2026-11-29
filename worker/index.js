// Cloudflare Worker: GET /api/fetch?url=… → { html, finalUrl, status }.
// Everything else is served from static assets (web/ and src/).
import { validateTarget } from './validate.js';

const DEFAULTS = { timeoutMs: 10_000, maxBytes: 5 * 1024 * 1024, maxRedirects: 5 };
const HTML_TYPES = ['text/html', 'application/xhtml+xml'];
const UPSTREAM_HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
  'accept-language': 'en-US,en;q=0.8',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

async function readCapped(res, maxBytes) {
  const declared = Number(res.headers.get('content-length'));
  if (declared > maxBytes) throw new HttpError(413, tooBig(maxBytes));
  if (!res.body) return new Uint8Array();

  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new HttpError(413, tooBig(maxBytes));
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

const tooBig = (n) =>
  `The page is larger than the ${n >= 1048576 ? `${n / 1048576} MB` : `${n} byte`} limit.`;

function decode(bytes, contentType) {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  try {
    return new TextDecoder(charset || 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

async function fetchFollowing(start, fetchImpl, signal, maxRedirects) {
  let url = start;
  for (let hop = 0; ; hop++) {
    const res = await fetchImpl(url.href, { headers: UPSTREAM_HEADERS, redirect: 'manual', signal });
    const location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!location) return { res, finalUrl: url };

    if (hop >= maxRedirects) throw new HttpError(502, `Too many redirects (more than ${maxRedirects}).`);
    const check = validateTarget(new URL(location, url).href);
    if (!check.ok) throw new HttpError(400, `Redirect blocked: ${check.error}`);
    url = check.url;
  }
}

/**
 * @param {Request} request
 * @param {{fetchImpl?: typeof fetch, timeoutMs?: number, maxBytes?: number, maxRedirects?: number}} [deps]
 */
export async function handleFetch(request, deps = {}) {
  const { fetchImpl = fetch, timeoutMs, maxBytes, maxRedirects } = { ...DEFAULTS, ...deps };

  const target = new URL(request.url).searchParams.get('url');
  if (!target) return json(400, { error: 'Missing ?url= parameter.' });
  const check = validateTarget(target);
  if (!check.ok) return json(400, { error: check.error });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const { res, finalUrl } = await fetchFollowing(check.url, fetchImpl, controller.signal, maxRedirects);
    if (!res.ok) throw new HttpError(502, `The page responded with HTTP ${res.status}.`);

    const contentType = res.headers.get('content-type') || '';
    const mime = contentType.split(';')[0].trim().toLowerCase();
    if (!HTML_TYPES.includes(mime)) {
      throw new HttpError(415, `That URL is not an HTML page (it returned ${mime || 'an unknown type'}).`);
    }

    const html = decode(await readCapped(res, maxBytes), contentType);
    return json(200, { html, finalUrl: finalUrl.href, status: res.status });
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message });
    if (controller.signal.aborted) return json(504, { error: `Timed out: the page took longer than ${timeoutMs / 1000} s to respond.` });
    return json(502, { error: `Could not fetch the page (${err?.message || 'network error'}).` });
  } finally {
    clearTimeout(timer);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/fetch') {
      if (request.method !== 'GET') return json(405, { error: 'Use GET.' });
      return handleFetch(request);
    }
    if (url.pathname === '/') return Response.redirect(`${url.origin}/web/${url.search}`, 302);
    return env.ASSETS.fetch(request);
  },
};
