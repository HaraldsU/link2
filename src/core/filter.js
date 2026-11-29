// Quick-filter: every whitespace-separated term must appear (case-insensitive)
// in the link's URL or anchor text.

/** @param {Array<{url: string, text: string}>} links  @param {string} query */
export function filterLinks(links, query) {
  const terms = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return links.slice();
  return links.filter((l) => {
    const hay = `${l.url}\n${l.text}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
