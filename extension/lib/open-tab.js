// Opens links in background tabs, left to right in click order.

export function createTabOpener(tabs, sourceTab) {
  let next = sourceTab.index + 1;
  let queue = Promise.resolve();

  async function create(url) {
    // openerTabId keeps the link in the source tab's Firefox container.
    const tab = await tabs.create({ url, active: false, index: next, openerTabId: sourceTab.id });
    next = tab.index + 1; // the browser moves tabs past pinned ones, so use the real position
  }

  // One at a time: each position depends on where the previous tab landed.
  return function openTab(url) {
    const result = queue.then(() => create(url));
    queue = result.catch(() => {});
    return result;
  };
}

/** Left click without modifier keys; anything else keeps the browser's behavior. */
export function isPlainClick(e) {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}
