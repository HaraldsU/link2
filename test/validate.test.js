import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateTarget } from '../worker/validate.js';

const ok = (u) => {
  const r = validateTarget(u);
  assert.equal(r.ok, true, `${u} should be allowed, got: ${r.error}`);
  return r;
};
const blocked = (u) => {
  const r = validateTarget(u);
  assert.equal(r.ok, false, `${u} should be blocked`);
  assert.equal(typeof r.error, 'string');
  return r;
};

test('public http and https URLs are allowed and returned as URL objects', () => {
  const r = ok('https://en.wikipedia.org/wiki/Web_browser');
  assert.equal(r.url.href, 'https://en.wikipedia.org/wiki/Web_browser');
  ok('http://example.com/');
  ok('https://example.com:443/');
  ok('http://example.com:80/');
});

test('missing or unparseable URLs are blocked', () => {
  blocked('');
  blocked(null);
  blocked('not a url');
});

test('non-http schemes are blocked', () => {
  blocked('ftp://example.com/');
  blocked('file:///etc/passwd');
  blocked('javascript:alert(1)');
});

test('localhost names are blocked', () => {
  blocked('http://localhost/');
  blocked('http://LOCALHOST./');
  blocked('http://app.localhost/');
  blocked('http://printer.local/');
  blocked('http://db.internal/');
});

test('single-label hostnames are blocked', () => {
  blocked('http://intranet/');
});

test('private, loopback, link-local and unspecified IPv4 are blocked', () => {
  for (const ip of ['127.0.0.1', '127.1.2.3', '10.0.0.1', '172.16.0.1', '172.31.255.255',
    '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '224.0.0.1', '255.255.255.255']) {
    blocked(`http://${ip}/`);
  }
});

test('alternate IPv4 spellings that normalize to loopback are blocked', () => {
  blocked('http://2130706433/'); // 127.0.0.1
  blocked('http://0x7f.1/');
});

test('public IPv4 literals are allowed', () => {
  ok('http://93.184.216.34/');
  ok('http://172.32.0.1/');
});

test('loopback, ULA, link-local and mapped IPv6 are blocked', () => {
  for (const ip of ['::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1']) {
    blocked(`http://[${ip}]/`);
  }
});

test('public IPv6 is allowed', () => {
  ok('http://[2606:4700:4700::1111]/');
});

test('non-default ports are blocked', () => {
  blocked('http://example.com:8080/');
  blocked('https://example.com:22/');
});

test('embedded credentials are blocked', () => {
  blocked('https://user:pass@example.com/');
});
