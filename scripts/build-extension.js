// Assembles the browser extension packages. Copies files as they are: no
// bundling, so the store reviewers see the real source.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const COPY = ['extension', 'src/core', 'src/platform', 'LICENSE'];

const readJson = async (file) => JSON.parse(await readFile(file, 'utf8'));

/** @param {{root: string, outDir: string}} dirs */
export async function buildExtension({ root, outDir }) {
  const shared = await readJson(join(root, 'extension/manifest.json'));
  const firefox = await readJson(join(root, 'extension/manifest.firefox.json'));
  const manifests = { firefox: { ...shared, ...firefox }, chromium: shared };

  for (const [name, manifest] of Object.entries(manifests)) {
    const dir = join(outDir, name);
    await rm(dir, { recursive: true, force: true });
    await mkdir(dir, { recursive: true });
    for (const path of COPY) {
      await cp(join(root, path), join(dir, path), {
        recursive: true,
        filter: (src) => !/^manifest.*\.json$/.test(basename(src)),
      });
    }
    await writeFile(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  await buildExtension({ root, outDir: join(root, 'dist') });
  console.log('Built dist/firefox and dist/chromium');
}
