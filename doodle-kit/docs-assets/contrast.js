// Contrast as WCAG 2 defines it: https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio
function luminance(hex) {
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(first, second) {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

// Text needs 4.5 to 1. Outlines, icons and focus rings need 3 to 1.
export const PAIRS = [
  { label: 'Text on the page', front: '--dk-ink', back: '--dk-paper', need: 4.5 },
  { label: 'Text on a fill', front: '--dk-ink', back: '--dk-fill', need: 4.5 },
  { label: 'Quiet text on the page', front: '--dk-soft', back: '--dk-paper', need: 4.5 },
  { label: 'Error text on the page', front: '--dk-danger', back: '--dk-paper', need: 4.5 },
  { label: 'Icon lines on the accent', front: '--dk-ink', back: '--dk-pop', need: 3 },
  { label: 'Focus ring on the page', front: '--dk-focus', back: '--dk-paper', need: 3 },
  { label: 'Focus ring on a fill', front: '--dk-focus', back: '--dk-fill', need: 3 },
];

export function checkTheme(tokens) {
  return PAIRS.map((pair) => {
    const ratio = contrast(tokens[pair.front], tokens[pair.back]);
    // Rounding down, so 4.49 is never shown as a passing 4.5.
    return { ...pair, ratio: Math.floor(ratio * 100) / 100, passes: ratio >= pair.need };
  });
}
