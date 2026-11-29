// Turn raw {href, text} links into a list of external links.
// Pure: relies only on the standard URL class (available in browsers,
// workers, extensions and Node).
import { siteOf } from './site.js';

const WEB_SCHEMES = new Set(['http:', 'https:']);

const stripWww = (host) => host.replace(/^www\./, '');

function tryUrl(href, base) {
  try {
    return new URL(href, base);
  } catch {
    return null;
  }
}

/**
 * @param {{href: string, text: string}[]} rawLinks  in document order
 * @param {string} pageUrl  final URL of the page (after redirects)
 * @param {{baseHref?: string|null, subdomainsSeparate?: boolean, collapseDuplicates?: boolean}} [opts]
 * @returns {{url: string, host: string, site: string, text: string, index: number, count: number}[]}
 */
export function classifyLinks(rawLinks, pageUrl, opts = {}) {
  const { baseHref = null, subdomainsSeparate = false, collapseDuplicates = true } = opts;

  const page = new URL(pageUrl); // throws TypeError on bad input
  const base = (baseHref && tryUrl(baseHref, page)) || page;
  const siteKey = subdomainsSeparate ? (h) => stripWww(h.toLowerCase()) : siteOf;
  const pageSite = siteKey(page.hostname);

  const out = [];
  const seen = new Map(); // dedupe key -> entry

  rawLinks.forEach((raw, index) => {
    const href = raw.href ?? '';
    if (href.startsWith('#')) return;
    const u = tryUrl(href, base);
    if (!u || !WEB_SCHEMES.has(u.protocol) || !u.hostname) return;

    const site = siteKey(u.hostname);
    if (site === pageSite) return;

    const text = raw.text ?? '';
    if (collapseDuplicates) {
      const key = u.href.replace(/#.*$/, '');
      const prev = seen.get(key);
      if (prev) {
        prev.count += 1;
        if (!prev.text && text) prev.text = text;
        return;
      }
      const entry = { url: u.href, host: u.hostname, site, text, index, count: 1 };
      seen.set(key, entry);
      out.push(entry);
    } else {
      out.push({ url: u.href, host: u.hostname, site, text, index, count: 1 });
    }
  });

  return out;
}
