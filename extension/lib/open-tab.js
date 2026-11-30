// Opens links in background tabs, left to right in click order.

export function createTabOpener(tabs, sourceTab) {
  let opened = 0;
  return async function openTab(url) {
    const index = sourceTab.index + 1 + opened;
    opened += 1; // before awaiting, so quick clicks get separate positions
    try {
      await tabs.create({ url, active: false, index });
    } catch (err) {
      opened -= 1;
      throw err;
    }
  };
}

/** Left click without modifier keys; anything else keeps the browser's behavior. */
export function isPlainClick(e) {
  return e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}
