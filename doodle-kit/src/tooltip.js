import { keepPlaced } from './lib/place.js';

const SHOW_AFTER = 150;
const HIDE_AFTER = 120;
const LONG_PRESS = 500;
let count = 0;

// Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/
// The tooltip is a light DOM element because aria-describedby cannot point into
// a shadow root. It stays open while the pointer is on it, closes with Escape and
// never takes focus.
export class DoodleTooltip extends HTMLElement {
  #trigger = null;
  #timer = 0;
  #stopPlacing = null;
  #listeners = null;

  connectedCallback() {
    this.id ||= `dk-tooltip-${count += 1}`;
    this.setAttribute('role', 'tooltip');
    this.setAttribute('popover', 'manual');
    this.#trigger = this.getRootNode().getElementById(this.getAttribute('for'));
    if (!this.#trigger) {
      console.warn(`doodle-tooltip: no element has the id "${this.getAttribute('for')}".`);
      return;
    }
    const others = this.#trigger.getAttribute('aria-describedby')?.split(' ') ?? [];
    this.#trigger.setAttribute('aria-describedby', [...new Set([...others, this.id])].join(' '));

    this.#listeners = new AbortController();
    const { signal } = this.#listeners;
    const on = (target, type, run, options) => target.addEventListener(type, run, { ...options, signal });
    for (const target of [this.#trigger, this]) {
      on(target, 'pointerenter', (event) => { if (event.pointerType !== 'touch') this.#after(SHOW_AFTER, 'show'); });
      on(target, 'pointerleave', (event) => { if (event.pointerType !== 'touch') this.#after(HIDE_AFTER, 'hide'); });
    }
    on(this.#trigger, 'focusin', () => { if (this.#trigger.matches(':focus-visible, :has(:focus-visible)')) this.show(); });
    on(this.#trigger, 'focusout', () => this.hide());
    // Touch has no hover, so holding a finger down shows it until the next touch.
    on(this.#trigger, 'pointerdown', (event) => { if (event.pointerType === 'touch') this.#after(LONG_PRESS, 'show'); });
    on(this.#trigger, 'pointerup', () => { if (!this.open) clearTimeout(this.#timer); });
    on(document, 'pointerdown', (event) => { if (event.pointerType === 'touch') this.hide(); }, { capture: true });
    on(document, 'keydown', (event) => {
      if (event.key !== 'Escape' || !this.open) return;
      // Otherwise the same key press would also close a dialog around it.
      event.preventDefault();
      this.hide();
    }, { capture: true });
  }

  disconnectedCallback() {
    this.#listeners?.abort();
    this.#stopPlacing?.();
    clearTimeout(this.#timer);
  }

  get open() { return this.matches(':popover-open'); }

  show() {
    clearTimeout(this.#timer);
    if (this.open || !this.#trigger) return;
    this.showPopover();
    this.#stopPlacing = keepPlaced(this, this.#trigger, { gap: 8, prefer: 'above', center: true });
  }

  hide() {
    clearTimeout(this.#timer);
    if (!this.open) return;
    this.hidePopover();
    this.#stopPlacing();
  }

  #after(delay, action) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this[action](), delay);
  }
}

customElements.define('doodle-tooltip', DoodleTooltip);
