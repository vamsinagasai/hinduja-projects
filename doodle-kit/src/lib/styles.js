export function sheet(css) {
  const result = new CSSStyleSheet();
  result.replaceSync(css);
  return result;
}

// The --dk-* tokens are the public theme. The --_* copies hold the defaults, so
// an element still looks right when the page does not load doodle-kit.css.
export const base = sheet(`
  :host {
    --_ink: var(--dk-ink, #17171c);
    --_soft: var(--dk-soft, #55555f);
    --_paper: var(--dk-paper, #fff);
    --_fill: var(--dk-fill, #e3e1ff);
    --_pop: var(--dk-pop, #ffe08a);
    --_focus: var(--dk-focus, #5b4be0);
    --_danger: var(--dk-danger, #b3261e);
    --_radius: var(--dk-radius, 8px);
    --_line: 1.5px solid var(--_ink);
    font-family: var(--dk-font, inherit);
    color: var(--_ink);
  }
  @media (forced-colors: active) {
    :host {
      --_ink: CanvasText;
      --_soft: CanvasText;
      --_paper: Canvas;
      --_fill: Canvas;
      --_pop: Canvas;
      --_focus: Highlight;
      --_danger: CanvasText;
    }
  }
  :host([hidden]), [hidden] { display: none !important; }
  *, *::before, *::after { box-sizing: border-box; }
  :focus-visible { outline: 3px solid var(--_focus); outline-offset: 2px; }
  button { font: inherit; color: inherit; cursor: pointer; }
  svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`);
