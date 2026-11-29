import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeInput } from '../src/core/input.js';

test('full http(s) URLs pass through (normalized)', () => {
  assert.equal(normalizeInput('https://example.com/a?b=1'), 'https://example.com/a?b=1');
  assert.equal(normalizeInput('http://Example.com'), 'http://example.com/');
});

test('surrounding whitespace is trimmed', () => {
  assert.equal(normalizeInput('  https://example.com/  '), 'https://example.com/');
});

test('https:// is added when the scheme is omitted', () => {
  assert.equal(normalizeInput('example.com/page'), 'https://example.com/page');
  assert.equal(normalizeInput('//example.com'), 'https://example.com/');
});

test('host:port without a scheme still gets https:// prepended', () => {
  assert.equal(normalizeInput('example.com:8443/x'), 'https://example.com:8443/x');
});

test('empty input and non-web schemes give null', () => {
  assert.equal(normalizeInput(''), null);
  assert.equal(normalizeInput('   '), null);
  assert.equal(normalizeInput('ftp://example.com'), null);
  assert.equal(normalizeInput('mailto:a@b.com'), null);
  assert.equal(normalizeInput('javascript:alert(1)'), null);
});

test('garbage that cannot form a URL with a dotted host gives null', () => {
  assert.equal(normalizeInput('hello world'), null);
  assert.equal(normalizeInput('nodot'), null);
});
