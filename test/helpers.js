// Minimal stand-in for a DOM Document: just what collectLinks touches.
export function el(tagName, attrs = {}, textContent = '') {
  return {
    tagName: tagName.toUpperCase(),
    textContent,
    getAttribute: (n) => (n in attrs ? attrs[n] : null),
  };
}

export function fakeDoc(elements, base = null) {
  return {
    querySelectorAll(sel) {
      if (sel !== 'a[href], area[href]') throw new Error(`unexpected selector ${sel}`);
      return elements.filter((e) => e.getAttribute('href') !== null);
    },
    querySelector(sel) {
      if (sel !== 'base[href]') throw new Error(`unexpected selector ${sel}`);
      return base;
    },
  };
}
