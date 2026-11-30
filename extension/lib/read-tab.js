// Reads the active tab's live HTML. Browser APIs are injected for testing.

export class ReadError extends Error {
  /** @param {'unsupported'|'blocked'} code */
  constructor(code) {
    super(code);
    this.name = 'ReadError';
    this.code = code;
  }
}

// Serialized into the page by executeScript: must not use anything from this module.
export function snapshot() {
  return { html: document.documentElement.outerHTML, url: document.URL };
}

// DOMParser turns <noscript> content into real elements, but with scripting on
// the page never showed those links.
export function dropNoscript(doc) {
  for (const node of doc.querySelectorAll('noscript')) node.remove();
}

/** @param {{waitMs?: number}} [opts] how long to wait for the page to load before reading it as it is */
export function createTabReader({ tabs, scripting }, { waitMs = 3000 } = {}) {
  async function inject(tabId) {
    const script = { target: { tabId }, func: snapshot };
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, waitMs); })
      .then(() => scripting.executeScript({ ...script, injectImmediately: true }))
      .then((results) => ({ results, partial: true }));
    const loaded = scripting.executeScript(script).then((results) => ({ results, partial: false }));
    try {
      return await Promise.race([loaded, late]);
    } finally {
      clearTimeout(timer);
    }
  }

  return async function readTab() {
    const [tab] = await tabs.query({ active: true, currentWindow: true });
    if (!/^https?:\/\//i.test(tab?.url ?? '')) throw new ReadError('unsupported');

    let outcome;
    try {
      outcome = await inject(tab.id);
    } catch {
      throw new ReadError('blocked');
    }
    const result = outcome.results?.[0]?.result;
    if (typeof result?.html !== 'string') throw new ReadError('blocked');
    return { html: result.html, finalUrl: result.url, partial: outcome.partial, tab };
  };
}
