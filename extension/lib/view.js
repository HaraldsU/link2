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
