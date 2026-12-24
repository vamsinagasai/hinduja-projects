export const $ = (selector, root = document) => root.querySelector(selector);

/**
 * Builds an element. Children are added as text or nodes, never as HTML, so
 * anything that came from a person is safe to show.
 */
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (name === 'class') element.className = value;
    else if (typeof value === 'boolean') element.toggleAttribute(name, value);
    else element.setAttribute(name, value);
  }
  element.append(...children.flat());
  return element;
}

/** Only for the drawings in this folder. Never pass data from the server. */
export function drawing(svg) {
  const template = document.createElement('template');
  template.innerHTML = svg;
  return template.content.firstElementChild;
}

/** A row of choices where one is picked, as real radio buttons. */
export function radioCard({ group, value, checked, className, label, onpick }, ...content) {
  const input = h('input', { type: 'radio', name: group, value, checked, 'aria-label': label, onchange: onpick });
  return h('label', { class: className }, input, h('span', { class: 'face' }, ...content));
}
