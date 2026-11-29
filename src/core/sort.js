// Sorting / grouping of classified links. Pure.
// Every mode returns groups: [{ site, links }]. Flat modes return a single
// group with site === null, so callers have exactly one rendering path.

export const SORT_MODES = [
  { id: 'appearance', label: 'Order of appearance' },
  { id: 'alpha', label: 'Alphabetical' },
  { id: 'repeats', label: 'Most repeated first' },
  { id: 'site-grouped', label: 'Grouped by site' },
  { id: 'site-az', label: 'By site, A–Z' },
  { id: 'site-count', label: 'Most-linked site first' },
  { id: 'site-repeats', label: 'By site, most repeated first' },
];

// Compare key that ignores scheme and a leading "www." so http/https and
// www/apex variants of the same page sort next to each other.
const urlKey = (url) => url.toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '');

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byIndex = (a, b) => a.index - b.index;
const byUrlKey = (a, b) => cmp(urlKey(a.url), urlKey(b.url)) || byIndex(a, b);
const byRepeats = (a, b) => b.count - a.count || byIndex(a, b); // highest ×N first

function groupBySite(links) {
  const groups = new Map(); // insertion order = first appearance
  for (const link of [...links].sort(byIndex)) {
    if (!groups.has(link.site)) groups.set(link.site, { site: link.site, links: [] });
    groups.get(link.site).links.push(link);
  }
  return [...groups.values()];
}

const total = (g) => g.links.reduce((n, l) => n + l.count, 0);

/**
 * @param {Array<{url: string, site: string, index: number, count: number}>} links
 * @param {string} mode  one of SORT_MODES ids; unknown → 'appearance'
 * @returns {{site: string|null, links: object[]}[]}
 */
export function sortLinks(links, mode) {
  if (links.length === 0) return [];
  switch (mode) {
    case 'alpha':
      return [{ site: null, links: [...links].sort(byUrlKey) }];
    case 'repeats':
      return [{ site: null, links: [...links].sort(byRepeats) }];
    case 'site-grouped':
      return groupBySite(links);
    case 'site-az':
      return groupBySite(links)
        .sort((a, b) => cmp(a.site, b.site))
        .map((g) => ({ site: g.site, links: g.links.sort(byUrlKey) }));
    case 'site-count':
      return groupBySite(links).sort((a, b) => total(b) - total(a)); // stable → ties keep first appearance
    case 'site-repeats':
      return groupBySite(links).map((g) => ({ site: g.site, links: g.links.sort(byRepeats) }));
    default:
      return [{ site: null, links: [...links].sort(byIndex) }];
  }
}
