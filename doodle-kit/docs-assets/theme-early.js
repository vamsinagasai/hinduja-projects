// Loaded in <head> without defer, so a saved theme is in place before the first paint.
try {
  const saved = JSON.parse(localStorage.getItem('doodle-kit-theme'));
  for (const [token, value] of Object.entries(saved?.tokens ?? {})) {
    document.documentElement.style.setProperty(token, value);
  }
} catch {
  // Storage can be blocked. The default theme still works.
}
