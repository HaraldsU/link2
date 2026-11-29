// UI glue. All logic lives in src/core; this file only wires DOM ↔ core.
// The fetcher and storage are injected, so the extension popup can mount the
// same UI with an active-tab fetcher and chrome.storage.
import { collectLinks } from '../src/core/extract.js';
import { classifyLinks } from '../src/core/classify.js';
import { sortLinks, SORT_MODES } from '../src/core/sort.js';
import { filterLinks } from '../src/core/filter.js';
import { normalizeInput } from '../src/core/input.js';

const DEFAULT_PREFS = { sort: 'appearance', showDuplicates: false, subdomainsSeparate: false };

/**
 * @param {{
 *   fetchPage: (url: string, opts?: {signal?: AbortSignal}) => Promise<{html: string, finalUrl: string}>,
 *   storage: {get: Function, set: Function},
 *   syncUrl?: boolean,
 * }} deps
 */
export async function mount({ fetchPage, storage, syncUrl = true }) {
  const $ = (id) => document.getElementById(id);
  const ui = {
    form: $('url-form'), input: $('url-input'), go: $('url-form').querySelector('button'),
    toolbar: $('toolbar'), sort: $('sort-select'), dupes: $('dupes-toggle'), subs: $('subdomain-toggle'),
    filter: $('filter-input'), count: $('count'), copy: $('copy-btn'),
    info: $('page-info'), status: $('status'), results: $('results'), theme: $('theme-toggle'),
  };

  // ---------- theme ----------
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const effectiveTheme = () => document.documentElement.dataset.theme || (media.matches ? 'dark' : 'light');
  const updateThemeLabel = () => {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    ui.theme.setAttribute('aria-label', `Switch to ${next} mode`);
    ui.theme.title = `Switch to ${next} mode`;
  };
  const saved = await storage.get('theme', null);
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
  updateThemeLabel();
  media.addEventListener('change', updateThemeLabel); // CSS follows the OS live; keep label in sync
  ui.theme.addEventListener('click', () => {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    storage.set('theme', next);
    updateThemeLabel();
  });

  // ---------- prefs ----------
  const prefs = { ...DEFAULT_PREFS, ...((await storage.get('prefs', {})) || {}) };
  if (!SORT_MODES.some((m) => m.id === prefs.sort)) prefs.sort = DEFAULT_PREFS.sort;
  for (const m of SORT_MODES) ui.sort.append(new Option(m.label, m.id));
  ui.sort.value = prefs.sort;
  ui.dupes.checked = prefs.showDuplicates;
  ui.subs.checked = prefs.subdomainsSeparate;

  const savePrefs = () => storage.set('prefs', prefs);
  ui.sort.addEventListener('change', () => { prefs.sort = ui.sort.value; savePrefs(); render(); });
  ui.dupes.addEventListener('change', () => { prefs.showDuplicates = ui.dupes.checked; savePrefs(); render(); });
  ui.subs.addEventListener('change', () => { prefs.subdomainsSeparate = ui.subs.checked; savePrefs(); render(); });
  ui.filter.addEventListener('input', () => render());

  // ---------- state ----------
  let page = null; // { raw, baseHref, finalUrl }
  let visible = []; // links currently shown, in display order (for Copy all)
  let inflight = null;

  function setStatus(kind, message) {
    ui.status.className = `status ${kind}`;
    ui.status.textContent = message;
  }

  async function load(target, { push = true } = {}) {
    const url = normalizeInput(target);
    if (!url) {
      setStatus('error', 'Please enter a valid http(s) web address, like example.com/page.');
      return;
    }
    ui.input.value = url;
    if (syncUrl) {
      const qs = new URL(location.href);
      qs.searchParams.set('url', url);
      if (qs.href !== location.href) history[push ? 'pushState' : 'replaceState'](null, '', qs);
    }

    inflight?.abort();
    const ac = (inflight = new AbortController());
    page = null;
    ui.results.replaceChildren();
    ui.toolbar.hidden = true;
    ui.info.hidden = true;
    ui.go.disabled = true;
    setStatus('loading', 'Fetching page…');

    try {
      const { html, finalUrl } = await fetchPage(url, { signal: ac.signal });
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const { links, baseHref } = collectLinks(doc);
      page = { raw: links, baseHref, finalUrl };
      setStatus('', '');
      render();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setStatus('error', err?.message || 'Something went wrong.');
    } finally {
      if (inflight === ac) { ui.go.disabled = false; inflight = null; }
    }
  }

  function render() {
    if (!page) return;
    const all = classifyLinks(page.raw, page.finalUrl, {
      baseHref: page.baseHref,
      subdomainsSeparate: prefs.subdomainsSeparate,
      collapseDuplicates: !prefs.showDuplicates,
    });
    const filtered = filterLinks(all, ui.filter.value);
    const groups = sortLinks(filtered, prefs.sort);
    visible = groups.flatMap((g) => g.links);

    ui.toolbar.hidden = false;
    ui.info.hidden = false;
    const a = Object.assign(document.createElement('a'), { href: page.finalUrl, textContent: page.finalUrl, target: '_blank', rel: 'noopener noreferrer' });
    ui.info.replaceChildren('External links on ', a);

    const noun = (n) => `${n} external link${n === 1 ? '' : 's'}`;
    ui.count.textContent = filtered.length === all.length ? noun(all.length) : `${filtered.length} of ${noun(all.length)}`;
    ui.copy.disabled = visible.length === 0;

    if (all.length === 0) {
      ui.results.replaceChildren();
      setStatus('empty', 'No external links found on this page. (Links added later by JavaScript are not visible to this tool.)');
      return;
    }
    if (filtered.length === 0) {
      ui.results.replaceChildren();
      setStatus('empty', 'No links match the filter.');
      return;
    }
    setStatus('', '');

    const frag = document.createDocumentFragment();
    let n = 0;
    for (const g of groups) {
      const list = document.createElement('ol');
      list.className = 'list';
      for (const link of g.links) list.append(row(link, ++n));
      if (g.site === null) {
        list.classList.add('group');
        frag.append(list);
      } else {
        const sec = document.createElement('section');
        sec.className = 'group';
        const head = document.createElement('div');
        head.className = 'group-head';
        const total = g.links.reduce((s, l) => s + l.count, 0);
        head.append(g.site, Object.assign(document.createElement('span'), { className: 'n', textContent: String(total) }));
        sec.append(head, list);
        frag.append(sec);
      }
    }
    ui.results.replaceChildren(frag);
  }

  function row(link, n) {
    const li = document.createElement('li');
    li.className = 'row';
    const num = Object.assign(document.createElement('span'), { className: 'num', textContent: String(n) });
    const a = Object.assign(document.createElement('a'), {
      className: 'url', href: link.url, textContent: link.url, target: '_blank', rel: 'noopener noreferrer',
    });
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.append(
      Object.assign(document.createElement('span'), { className: 'text', textContent: link.text, title: link.text }),
      Object.assign(document.createElement('span'), { className: 'host', textContent: link.host }),
    );
    li.append(num, a);
    if (link.count > 1) {
      li.append(Object.assign(document.createElement('span'), {
        className: 'badge', textContent: `×${link.count}`, title: `Appears ${link.count} times on the page`,
      }));
    } else {
      li.append(document.createElement('span'));
    }
    li.append(meta);
    return li;
  }

  // ---------- copy ----------
  ui.copy.addEventListener('click', async () => {
    const text = visible.map((l) => l.url).join('\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = Object.assign(document.createElement('textarea'), { value: text });
      document.body.append(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    const label = ui.copy.textContent;
    ui.copy.textContent = `Copied ${visible.length}`;
    setTimeout(() => { ui.copy.textContent = label; }, 1400);
  });

  // ---------- input / URL sync ----------
  ui.form.addEventListener('submit', (e) => {
    e.preventDefault();
    load(ui.input.value);
  });
  // type=url rejects "example.com"; we add https:// ourselves, so skip native validation.
  ui.form.noValidate = true;

  if (syncUrl) {
    const initial = new URL(location.href).searchParams.get('url');
    if (initial) load(initial, { push: false });
    window.addEventListener('popstate', () => {
      const u = new URL(location.href).searchParams.get('url');
      if (u) load(u, { push: false });
    });
  }
  ui.input.focus();

  return { load };
}
