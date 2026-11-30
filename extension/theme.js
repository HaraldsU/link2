// Apply a saved explicit theme before first paint (no flash).
try {
  const t = JSON.parse(localStorage.getItem('ell:theme'));
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch {
  // storage blocked or corrupt: follow the OS
}
