// Popup entry point: wires browser APIs and the DOM to the shared core.
import { collectLinks } from '../src/core/extract.js';
import { classifyLinks } from '../src/core/classify.js';
import { filterLinks } from '../src/core/filter.js';
import { sortLinks, SORT_MODES } from '../src/core/sort.js';
import { createStorage } from '../src/platform/storage.js';
import { createTabReader, dropNoscript } from './lib/read-tab.js';
import { createTabOpener, isPlainClick } from './lib/open-tab.js';
import { shortUrl, rowTitle, countLine, listMessage, errorMessage, normalizePrefs } from './lib/view.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const ui = {
  host: $('host'), theme: $('theme-toggle'), filter: $('filter'), optionsBtn: $('options-btn'), copy: $('copy-btn'),
  options: $('options'), sort: $('sort'), dupes: $('dupes'), subs: $('subs'),
  count: $('count'), status: $('status'), list: $('list'),
};
const storage = createStorage();

function setStatus(kind, message) {
  ui.status.className = `status ${kind}`;
  ui.status.textContent = message;
}

// ---------- theme (the saved theme is applied by theme.js) ----------
const media = window.matchMedia('(prefers-color-scheme: dark)');
const effectiveTheme = () => document.documentElement.dataset.theme || (media.matches ? 'dark' : 'light');
const nextTheme = () => (effectiveTheme() === 'dark' ? 'light' : 'dark');
function updateThemeLabel() {
  const label = `Switch to ${nextTheme()} mode`;
  ui.theme.setAttribute('aria-label', label);
  ui.theme.title = label;
}
updateThemeLabel();
media.addEventListener('change', updateThemeLabel);
ui.theme.addEventListener('click', () => {
  const next = nextTheme();
  document.documentElement.dataset.theme = next;
  storage.set('theme', next);
  updateThemeLabel();
});

// ---------- state ----------
const prefs = normalizePrefs(await storage.get('prefs', null));
let page = null; // { raw, baseHref, finalUrl, partial }
let openTab = null;
let visible = []; // links currently shown, in display order (for Copy all)

// ---------- rendering ----------
function row(link) {
  const a = el('a', {
    href: link.url, textContent: shortUrl(link.url), title: rowTitle(link), target: '_blank', rel: 'noopener noreferrer',
  });
  a.addEventListener('click', (e) => {
    if (!isPlainClick(e)) return;
    e.preventDefault();
    openTab(link.url).catch(() => setStatus('error', 'Could not open the link.'));
  });
  const li = el('li', { className: 'row' }, a);
  if (link.count > 1) {
    li.append(el('span', { className: 'badge', textContent: `×${link.count}`, title: `Appears ${link.count} times on the page` }));
  }
  return li;
}

function render() {
  const all = classifyLinks(page.raw, page.finalUrl, {
    baseHref: page.baseHref,
    subdomainsSeparate: prefs.subdomainsSeparate,
    collapseDuplicates: !prefs.showDuplicates,
  });
  const shown = filterLinks(all, ui.filter.value);
  const groups = sortLinks(shown, prefs.sort);
  visible = groups.flatMap((g) => g.links);

  ui.count.hidden = false;
  ui.count.textContent = countLine(shown.length, all.length, prefs.sort);
  ui.copy.disabled = visible.length === 0;

  setStatus('', listMessage({ total: all.length, shown: shown.length, partial: page.partial }));

  const frag = document.createDocumentFragment();
  for (const g of groups) {
    if (g.site !== null) {
      const total = g.links.reduce((n, l) => n + l.count, 0);
      frag.append(el('div', { className: 'group-head' }, g.site, el('span', { className: 'n', textContent: String(total) })));
    }
    frag.append(el('ol', {}, ...g.links.map(row)));
  }
  ui.list.replaceChildren(frag);
}

// ---------- controls ----------
for (const m of SORT_MODES) ui.sort.append(new Option(m.label, m.id));
ui.sort.value = prefs.sort;
ui.dupes.checked = prefs.showDuplicates;
ui.subs.checked = prefs.subdomainsSeparate;

const changed = () => { storage.set('prefs', prefs); render(); };
ui.sort.addEventListener('change', () => { prefs.sort = ui.sort.value; changed(); });
ui.dupes.addEventListener('change', () => { prefs.showDuplicates = ui.dupes.checked; changed(); });
ui.subs.addEventListener('change', () => { prefs.subdomainsSeparate = ui.subs.checked; changed(); });
ui.filter.addEventListener('input', render);
ui.optionsBtn.addEventListener('click', () => {
  ui.options.hidden = !ui.options.hidden;
  ui.optionsBtn.setAttribute('aria-expanded', String(!ui.options.hidden));
});

let copyTimer;
ui.copy.addEventListener('click', async () => {
  let label = `Copied ${visible.length}`;
  try {
    await navigator.clipboard.writeText(visible.map((l) => l.url).join('\n'));
  } catch {
    label = 'Copy failed';
  }
  ui.copy.textContent = label;
  clearTimeout(copyTimer);
  copyTimer = setTimeout(() => { ui.copy.textContent = 'Copy all'; }, 1400);
});

// ---------- start ----------
setStatus('', 'Reading page…');
try {
  const { html, finalUrl, partial, tab } = await createTabReader(chrome)();
  const doc = new DOMParser().parseFromString(html, 'text/html');
  dropNoscript(doc);
  const { links, baseHref } = collectLinks(doc);
  page = { raw: links, baseHref, finalUrl, partial };
  openTab = createTabOpener(chrome.tabs, tab);
  ui.host.textContent = new URL(finalUrl).hostname;
  ui.filter.disabled = false;
  ui.optionsBtn.disabled = false;
  render();
  ui.filter.focus();
} catch (err) {
  for (const control of [ui.filter, ui.optionsBtn, ui.copy]) control.disabled = true;
  setStatus('error', errorMessage(err));
}
