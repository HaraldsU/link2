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

export function createTabReader({ tabs, scripting }) {
  return async function readTab() {
    const [tab] = await tabs.query({ active: true, currentWindow: true });
    if (!/^https?:\/\//i.test(tab?.url ?? '')) throw new ReadError('unsupported');

    let results;
    try {
      results = await scripting.executeScript({ target: { tabId: tab.id }, func: snapshot });
    } catch {
      throw new ReadError('blocked');
    }
    const result = results?.[0]?.result;
    if (typeof result?.html !== 'string') throw new ReadError('blocked');
    return { html: result.html, finalUrl: result.url, tab };
  };
}
