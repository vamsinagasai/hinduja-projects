export const THEMES = {
  Lavender: { '--dk-ink': '#17171c', '--dk-soft': '#55555f', '--dk-paper': '#ffffff', '--dk-fill': '#e3e1ff', '--dk-pop': '#ffe08a', '--dk-focus': '#5b4be0', '--dk-danger': '#b3261e' },
  Mint: { '--dk-ink': '#12211c', '--dk-soft': '#465850', '--dk-paper': '#ffffff', '--dk-fill': '#cdf3e6', '--dk-pop': '#ffd3b8', '--dk-focus': '#0a7a5c', '--dk-danger': '#b3261e' },
  Sky: { '--dk-ink': '#131d2b', '--dk-soft': '#4a5668', '--dk-paper': '#ffffff', '--dk-fill': '#d9effb', '--dk-pop': '#ffdcef', '--dk-focus': '#1f5fc4', '--dk-danger': '#b3261e' },
  Sunny: { '--dk-ink': '#241a08', '--dk-soft': '#5f5338', '--dk-paper': '#ffffff', '--dk-fill': '#ffe08a', '--dk-pop': '#d9effb', '--dk-focus': '#8a4b00', '--dk-danger': '#a3211a' },
  Pink: { '--dk-ink': '#25131d', '--dk-soft': '#614c58', '--dk-paper': '#ffffff', '--dk-fill': '#ffdcef', '--dk-pop': '#e3e1ff', '--dk-focus': '#a8246f', '--dk-danger': '#a3211a' },
};

const KEY = 'doodle-kit-theme';

export function currentTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.tokens) return { name: saved.name, tokens: { ...THEMES.Lavender, ...saved.tokens } };
  } catch {
    // Fall through to the default.
  }
  return { name: 'Lavender', tokens: { ...THEMES.Lavender } };
}

export function applyTheme(name, tokens = THEMES[name]) {
  for (const [token, value] of Object.entries(tokens)) document.documentElement.style.setProperty(token, value);
  try {
    localStorage.setItem(KEY, JSON.stringify({ name, tokens }));
  } catch {
    // The theme still applies to this page.
  }
}
