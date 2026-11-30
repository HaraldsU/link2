// Extension sources and docs live in the website's asset folder (the repo
// root), so they must stay excluded from deploys.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const lines = (file) => readFileSync(new URL(file, root), 'utf8').split('\n').map((l) => l.trim());

test('.assetsignore excludes extension, scripts, dist, docs and local tool folders', () => {
  const entries = lines('.assetsignore');
  for (const name of ['extension', 'scripts', 'dist', 'docs', '.superpowers', '.claude']) assert.ok(entries.includes(name), `${name} is not excluded`);
});

test('.gitignore excludes dist/', () => {
  assert.ok(lines('.gitignore').includes('dist/'));
});
