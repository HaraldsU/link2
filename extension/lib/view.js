// Pure text and preference helpers for the popup.
import { SORT_MODES } from '../../src/core/sort.js';

export const shortUrl = (url) => url.replace(/^https?:\/\/(www\.)?/i, '');

export const rowTitle = ({ url, text }) => (text ? `${url}\n${text}` : url);

export function countLine(shown, total, sort) {
  const noun = `${total} external link${total === 1 ? '' : 's'}`;
  const count = shown === total ? noun : `${shown} of ${noun}`;
  const mode = SORT_MODES.find((m) => m.id === sort);
  return mode && mode.id !== 'appearance' ? `${count} · ${mode.label}` : count;
}

/** Message shown above the list; empty when there is nothing to explain. */
export function listMessage({ total, shown, partial }) {
  if (total > 0 && shown === 0) return 'No links match the filter.';
  if (partial) return 'This page is still loading, so some links may be missing.';
  return total === 0 ? 'No external links found on this page.' : '';
}

const ERRORS = {
  unsupported: 'link2 works on regular web pages. Open a website and try again.',
  blocked: "Your browser doesn't let extensions read this page.",
};
export const errorMessage = (err) => ERRORS[err?.code] ?? 'Something went wrong.';

export function normalizePrefs(raw) {
  return {
    sort: SORT_MODES.some((m) => m.id === raw?.sort) ? raw.sort : 'appearance',
    showDuplicates: raw?.showDuplicates === true,
    subdomainsSeparate: raw?.subdomainsSeparate === true,
  };
}
