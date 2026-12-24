import { mountBrand, setMood } from '../brand.js';
import { h } from './dom.js';

/** Lappy with a speech bubble. The bubble is a live region, so screen readers hear it too. */
export function createLappy(root) {
  const bubble = h('p', { class: 'bubble', role: 'status' });
  root.append(h('div', { class: 'mascot', 'data-mascot': 'happy' }), bubble);
  mountBrand(root);
  const mascot = root.querySelector('.lap');

  return {
    say(text, mood, options) {
      setMood(mascot, mood, options);
      if (bubble.textContent !== text) bubble.textContent = text;
    },
  };
}
