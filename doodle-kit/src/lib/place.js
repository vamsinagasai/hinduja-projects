const EDGE = 4;

// Puts a fixed popup next to its anchor, on the side with room, inside the window.
// CSS anchor positioning would replace this, but Firefox does not have it yet.
export function place(popup, anchor, { gap = 6, prefer = 'below', center = false } = {}) {
  const to = anchor.getBoundingClientRect();
  const box = popup.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;

  const roomBelow = height - to.bottom - gap;
  const roomAbove = to.top - gap;
  const below = prefer === 'below'
    ? box.height <= roomBelow || roomBelow >= roomAbove
    : box.height > roomAbove && roomBelow > roomAbove;
  const top = below ? to.bottom + gap : to.top - gap - box.height;

  const rtl = getComputedStyle(anchor).direction === 'rtl';
  let left = rtl ? to.right - box.width : to.left;
  if (center) left = to.left + (to.width - box.width) / 2;

  popup.style.top = `${clamp(top, EDGE, height - box.height - EDGE)}px`;
  popup.style.left = `${clamp(left, EDGE, width - box.width - EDGE)}px`;
}

// Keeps the popup in place while the page moves. Returns a function that stops it.
export function keepPlaced(popup, anchor, options) {
  const update = () => place(popup, anchor, options);
  update();
  addEventListener('scroll', update, { capture: true, passive: true });
  addEventListener('resize', update);
  return () => {
    removeEventListener('scroll', update, { capture: true });
    removeEventListener('resize', update);
  };
}

function clamp(value, low, high) {
  return Math.max(low, Math.min(value, high));
}
