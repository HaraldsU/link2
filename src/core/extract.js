// Pull raw links out of a parsed Document, in DOM order.
// Pure with respect to its input: works on a DOMParser document, the live
// `document` of a tab (extension), or any object with the same tiny surface.

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim();

function linkText(node) {
  return (
    clean(node.textContent) ||
    clean(node.getAttribute('alt')) ||
    clean(node.getAttribute('aria-label')) ||
    clean(node.getAttribute('title'))
  );
}

/**
 * @param {{querySelectorAll: Function, querySelector: Function}} doc
 * @returns {{ links: {href: string, text: string}[], baseHref: string|null }}
 */
export function collectLinks(doc) {
  const links = Array.from(doc.querySelectorAll('a[href], area[href]'), (node) => ({
    href: node.getAttribute('href').trim(),
    text: linkText(node),
  }));
  const base = doc.querySelector('base[href]');
  const baseHref = base ? base.getAttribute('href').trim() || null : null;
  return { links, baseHref };
}
