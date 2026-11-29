// Fetcher that goes through the Cloudflare Worker proxy.
// Interface shared by all fetchers: fetchPage(url, {signal}) → {html, finalUrl}.

export function createWorkerFetcher({ endpoint = '/api/fetch', fetchImpl = (...a) => fetch(...a) } = {}) {
  return async function fetchPage(url, { signal } = {}) {
    let res;
    try {
      res = await fetchImpl(`${endpoint}?url=${encodeURIComponent(url)}`, { signal });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      throw new Error('Could not reach the link-lister server. Check your connection and try again.');
    }

    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(body?.error || `The server returned an error (HTTP ${res.status}).`);
    return { html: body.html, finalUrl: body.finalUrl };
  };
}

export const fetchPage = createWorkerFetcher();
