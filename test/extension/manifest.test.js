import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const json = (file) => JSON.parse(readFileSync(new URL(file, root), 'utf8'));
const SIZES = [16, 32, 48, 128];
const ICONS = Object.fromEntries(SIZES.map((n) => [n, `extension/icons/icon-${n}.png`]));

test('shared manifest identity, popup and icons', () => {
  const m = json('extension/manifest.json');
  assert.equal(m.manifest_version, 3);
  assert.equal(m.name, 'link2 – External Link Lister');
  assert.equal(m.version, '1.0.0');
  assert.equal(m.action.default_popup, 'extension/popup.html');
  assert.deepEqual(m.icons, ICONS);
  assert.deepEqual(m.action.default_icon, ICONS);
});

test('description is the agreed copy and fits the store limit', () => {
  const { description } = json('extension/manifest.json');
  assert.equal(description, 'List every external link on the current page. Sort, filter and copy them in one click.');
  assert.ok(description.length <= 132);
});

test('only the minimal permissions are requested', () => {
  const m = json('extension/manifest.json');
  assert.deepEqual(m.permissions, ['activeTab', 'scripting']);
  for (const key of ['host_permissions', 'optional_host_permissions', 'content_scripts', 'background', 'content_security_policy']) {
    assert.ok(!(key in m), `${key} must not be present`);
  }
});

test('firefox manifest only adds the gecko settings', () => {
  assert.deepEqual(json('extension/manifest.firefox.json'), {
    browser_specific_settings: {
      gecko: {
        id: 'link2@link2.dev',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
    },
  });
});

for (const size of SIZES) {
  test(`icon-${size}.png is a ${size}px PNG`, () => {
    const png = readFileSync(new URL(`extension/icons/icon-${size}.png`, root));
    assert.equal(png.toString('latin1', 1, 4), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size]);
  });
}
