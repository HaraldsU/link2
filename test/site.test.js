import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteOf } from '../src/core/site.js';

test('a bare two-label domain is its own site', () => {
  assert.equal(siteOf('example.com'), 'example.com');
});

test('www and other subdomains collapse to the registrable domain', () => {
  assert.equal(siteOf('www.example.com'), 'example.com');
  assert.equal(siteOf('blog.example.com'), 'example.com');
  assert.equal(siteOf('a.b.c.example.org'), 'example.org');
});

test('known two-level public suffixes keep three labels', () => {
  assert.equal(siteOf('a.b.example.co.uk'), 'example.co.uk');
  assert.equal(siteOf('www.abc.net.au'), 'abc.net.au');
  assert.equal(siteOf('shop.example.com.au'), 'example.com.au');
});

test('per-user hosting suffixes treat each user as a site', () => {
  assert.equal(siteOf('foo.github.io'), 'foo.github.io');
  assert.equal(siteOf('docs.foo.github.io'), 'foo.github.io');
  assert.notEqual(siteOf('foo.github.io'), siteOf('bar.github.io'));
});

test('single-label hosts are returned unchanged', () => {
  assert.equal(siteOf('localhost'), 'localhost');
});

test('IP literals are returned unchanged', () => {
  assert.equal(siteOf('192.168.1.10'), '192.168.1.10');
  assert.equal(siteOf('[2001:db8::1]'), '[2001:db8::1]');
});

test('hostnames are lowercased and trailing dots dropped', () => {
  assert.equal(siteOf('WWW.Example.COM.'), 'example.com');
});

test('three-label hosting suffixes keep four labels', () => {
  assert.equal(siteOf('my-bucket.s3.amazonaws.com'), 'my-bucket.s3.amazonaws.com');
  assert.notEqual(siteOf('a.s3.amazonaws.com'), siteOf('b.s3.amazonaws.com'));
});
