// SSRF guard for the fetch proxy. Pure: uses only the URL class.
// Relies on WHATWG URL normalization, which canonicalizes IPv4 spellings
// (2130706433, 0x7f.1 → 127.0.0.1) and compresses IPv6.

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.home.arpa'];

function ipv4Blocked(host) {
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return null; // not an IPv4 literal
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0 || // "this" network / unspecified
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    (a === 169 && b === 254) || // link-local incl. cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) || // IETF / TEST-NET-1 neighbourhood
    (a === 198 && (b === 18 || b === 19)) || // benchmarking
    a >= 224 // multicast + reserved + broadcast
  );
}

function expandIpv6(addr) {
  const [head, tail] = addr.includes('::') ? addr.split('::') : [addr, null];
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const fill = tail === null ? [] : Array(8 - h.length - t.length).fill('0');
  return [...h, ...fill, ...t].map((x) => parseInt(x || '0', 16));
}

function ipv6Blocked(host) {
  if (!host.startsWith('[')) return null;
  const w = expandIpv6(host.slice(1, -1));
  const allZeroUntil = (n) => w.slice(0, n).every((x) => x === 0);
  return (
    (allZeroUntil(7) && (w[7] === 0 || w[7] === 1)) || // :: and ::1
    (allZeroUntil(5) && w[5] === 0xffff) || // IPv4-mapped
    (w[0] & 0xfe00) === 0xfc00 || // ULA fc00::/7
    (w[0] & 0xffc0) === 0xfe80 || // link-local fe80::/10
    (w[0] & 0xff00) === 0xff00 // multicast
  );
}

/**
 * @param {string} input
 * @returns {{ok: true, url: URL} | {ok: false, error: string}}
 */
export function validateTarget(input) {
  let url;
  try {
    url = new URL(String(input ?? ''));
  } catch {
    return { ok: false, error: 'That is not a valid URL.' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'URLs with embedded credentials are not allowed.' };
  }
  if (url.port !== '') {
    return { ok: false, error: 'Only the default ports (80 and 443) are allowed.' };
  }

  const host = url.hostname.toLowerCase().replace(/\.+$/, '');
  const local = 'Local and private network addresses are not allowed.';
  if (host === 'localhost' || BLOCKED_SUFFIXES.some((s) => host.endsWith(s))) return { ok: false, error: local };

  const v4 = ipv4Blocked(host);
  if (v4 !== null) return v4 ? { ok: false, error: local } : { ok: true, url };
  const v6 = ipv6Blocked(host);
  if (v6 !== null) return v6 ? { ok: false, error: local } : { ok: true, url };

  if (!host.includes('.')) return { ok: false, error: local };
  return { ok: true, url };
}
