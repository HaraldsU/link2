// Normalize what the user typed into a fetchable http(s) URL, or null.

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const HOST_PORT = /^[^/?#\s:]+:\d/; // "example.com:8443/..." — not a scheme
const OTHER_SCHEME = /^[a-z][a-z0-9+.-]*:/i; // mailto:, javascript:, ...

/** @param {string} input  @returns {string|null} */
export function normalizeInput(input) {
  let s = String(input ?? '').trim();
  if (!s) return null;

  if (s.startsWith('//')) s = 'https:' + s;
  else if (!HAS_SCHEME.test(s)) {
    if (OTHER_SCHEME.test(s) && !HOST_PORT.test(s)) return null;
    s = 'https://' + s;
  }

  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (!u.hostname.includes('.') && !u.hostname.startsWith('[')) return null;
  return u.href;
}
