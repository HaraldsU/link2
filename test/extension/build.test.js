import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir, writeFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExtension } from '../../scripts/build-extension.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const json = async (file) => JSON.parse(await readFile(file, 'utf8'));
const PACKAGES = ['firefox', 'chromium'];
let out;

before(async () => {
  out = await mkdtemp(join(tmpdir(), 'link2-build-'));
  await buildExtension({ root, outDir: out });
});
after(() => rm(out, { recursive: true, force: true }));

test('each package gets its own manifest', async () => {
  const shared = await json(join(root, 'extension/manifest.json'));
  const firefox = await json(join(root, 'extension/manifest.firefox.json'));
  assert.deepEqual(await json(join(out, 'chromium/manifest.json')), shared);
  assert.deepEqual(await json(join(out, 'firefox/manifest.json')), { ...shared, ...firefox });
});

// Every module reachable through static imports, starting at `file`.
async function modulesFrom(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const code = await readFile(file, 'utf8'); // rejects if the file was not packaged
  for (const [, spec] of code.matchAll(/^import\s[^'"]*['"]([^'"]+)['"]/gm)) await modulesFrom(join(dirname(file), spec), seen);
  return seen;
}

for (const name of PACKAGES) {
  test(`${name}: everything the package refers to is inside it`, async () => {
    const dir = join(out, name);
    const m = await json(join(dir, 'manifest.json'));
    const refs = [m.action.default_popup, ...Object.values(m.icons), ...Object.values(m.action.default_icon)];
    const html = await readFile(join(dir, 'extension/popup.html'), 'utf8');
    const local = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((x) => join('extension', x[1]));
    assert.ok(local.length >= 4);
    for (const ref of [...refs, ...local]) await access(join(dir, ref));

    const modules = await modulesFrom(join(dir, 'extension/popup.js'));
    assert.ok(modules.size >= 9, `only ${modules.size} modules found`);
    for (const file of modules) assert.ok(!relative(dir, file).startsWith('..'), file);
  });

  test(`${name}: scripts are copied unmodified`, async () => {
    const dir = join(out, name);
    const files = (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.js'));
    assert.ok(files.length >= 10);
    for (const f of files) assert.deepEqual(await readFile(join(dir, f)), await readFile(join(root, f)), f);
  });

  test(`${name}: contains nothing extra`, async () => {
    const dir = join(out, name);
    assert.deepEqual((await readdir(dir)).sort(), ['LICENSE', 'extension', 'manifest.json', 'src']);
    assert.deepEqual((await readdir(join(dir, 'src'))).sort(), ['core', 'platform']);
    assert.deepEqual((await readdir(join(dir, 'extension'))).filter((f) => f.startsWith('manifest')), []);
  });
}

test('rebuilding removes leftovers but keeps other files in outDir', async () => {
  await writeFile(join(out, 'firefox/stale.js'), '');
  await writeFile(join(out, 'keep.zip'), '');
  await buildExtension({ root, outDir: out });
  await assert.rejects(access(join(out, 'firefox/stale.js')));
  await access(join(out, 'keep.zip'));
});
