// Registrable-domain ("site") heuristic. Pure: no DOM, no network.
// Not a full Public Suffix List — a small built-in list of common
// multi-label suffixes covers the vast majority of real pages.

const MULTI_LABEL_SUFFIXES = new Set([
  // UK
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'ltd.uk', 'plc.uk', 'net.uk', 'sch.uk', 'nhs.uk',
  // Australia / NZ
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au', 'asn.au', 'id.au',
  'co.nz', 'org.nz', 'net.nz', 'govt.nz', 'ac.nz',
  // Asia
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'go.jp',
  'co.kr', 'or.kr', 'ac.kr', 'go.kr',
  'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn',
  'com.hk', 'org.hk', 'edu.hk', 'gov.hk',
  'com.tw', 'org.tw', 'edu.tw', 'gov.tw',
  'com.sg', 'edu.sg', 'gov.sg', 'org.sg',
  'co.in', 'net.in', 'org.in', 'ac.in', 'gov.in', 'edu.in',
  'co.id', 'or.id', 'ac.id', 'go.id',
  'com.my', 'com.ph', 'com.vn', 'co.th', 'ac.th', 'in.th', 'com.pk',
  'co.il', 'org.il', 'ac.il', 'gov.il',
  'com.tr', 'org.tr', 'gov.tr', 'edu.tr',
  'com.sa', 'com.eg',
  // Americas
  'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br',
  'com.mx', 'org.mx', 'gob.mx', 'edu.mx',
  'com.ar', 'gob.ar', 'com.co', 'com.pe', 'com.ve', 'com.uy', 'cl.cl',
  // Africa / other
  'co.za', 'org.za', 'gov.za', 'ac.za', 'co.ke', 'or.ke', 'com.ng',
  'com.ua', 'org.ua', 'co.ua', 'com.pl', 'com.ru',
  // Per-user hosting: each subdomain is a different owner
  'github.io', 'gitlab.io', 'pages.dev', 'workers.dev', 'netlify.app',
  'vercel.app', 'herokuapp.com', 'blogspot.com', 'wordpress.com',
  'tumblr.com', 'substack.com', 'neocities.org', 'glitch.me',
  'web.app', 'firebaseapp.com', 'azurewebsites.net', 'cloudfront.net',
  'appspot.com', 's3.amazonaws.com', 'fly.dev', 'onrender.com', 'replit.app',
]);

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

/** @param {string} hostname  @returns {string} registrable domain */
export function siteOf(hostname) {
  const host = String(hostname).toLowerCase().replace(/\.+$/, '');
  if (host.startsWith('[') || host.includes(':') || IPV4.test(host)) return host;

  const labels = host.split('.');
  if (labels.length <= 2) return host;

  const lastTwo = labels.slice(-2).join('.');
  const lastThree = labels.slice(-3).join('.');
  if (MULTI_LABEL_SUFFIXES.has(lastThree)) return labels.slice(-4).join('.');
  if (MULTI_LABEL_SUFFIXES.has(lastTwo)) return lastThree;
  return lastTwo;
}
