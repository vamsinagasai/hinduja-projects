import { strings } from './lib/strings.js';
import { base, sheet } from './lib/styles.js';

const FACES = {
  done: { fill: 'var(--_mint)', path: 'M11 13v2M21 13v2M11 20q5 4.500 10 0' },
  info: { fill: 'var(--_fill)', path: 'M11 13v2M21 13v2M13 21h6' },
  problem: { fill: 'var(--_pink)', path: 'M11 13v2M21 13v2M11 22q5-4.500 10 0' },
};

const styles = sheet(`
  :host { --_mint: #cdf3e6; --_pink: #ffdcef; }
  section {
    position: fixed; inset: auto; inset-block-end: 16px; inset-inline-end: 16px; margin: 0; padding: 0 0 3px;
    width: min(380px, 100vw - 32px); max-height: calc(100dvh - 32px); overflow: auto;
    background: none; border: 0; color: var(--_ink); font-size: 1rem; line-height: 1.4;
  }
  ol { display: grid; gap: 10px; margin: 0; padding: 0; list-style: none; }
  li {
    display: flex; align-items: center; gap: 12px; padding: 6px 6px 6px 12px;
    background: var(--_paper); border: var(--_line); border-radius: 12px; box-shadow: 0 3px 0 var(--_ink);
  }
  li:dir(rtl) { padding: 6px 12px 6px 6px; }
  p { flex: 1; min-width: 0; margin: 0; overflow-wrap: anywhere; }
  li > svg { flex: none; }
  button { flex: none; width: 44px; height: 44px; padding: 0; border: 0; background: none; border-radius: var(--_radius); display: grid; place-items: center; }
  button:hover { background: var(--_fill); }
  button:focus-visible { outline-offset: -3px; }
  @media (prefers-reduced-motion: no-preference) {
    li { animation: arrive .22s ease-out; }
    @keyframes arrive { from { transform: translateY(16px); } }
  }
  @media (forced-colors: active) { :host { --_mint: Canvas; --_pink: Canvas; } }
`);

class DoodleToaster extends HTMLElement {
  #waiting = [];
  #cameFrom = null;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [base, styles];
    root.innerHTML = `
      <div class="sr" role="status"></div>
      <div class="sr" role="alert"></div>
      <section role="region" popover="manual"><ol role="list"></ol></section>`;
    this.region = root.querySelector('section');
    this.list = root.querySelector('ol');
    this.region.setAttribute('aria-label', strings.notifications);
    this.region.addEventListener('focusin', (event) => { this.#cameFrom ??= event.relatedTarget; });
    this.region.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !root.contains(event.relatedTarget)) this.#cameFrom = null;
    });
    // Behind a modal dialog a toast is inert and never read out, so it waits.
    document.addEventListener('close', () => this.#flush(), { capture: true });
  }

  add(toast) {
    this.#waiting.push(toast);
    this.#flush();
  }

  #flush() {
    if (document.querySelector('dialog:modal, doodle-date-picker[open]')) return;
    this.#waiting.splice(0).forEach((toast) => this.#show(toast));
  }

  #show({ message, tone, duration }) {
    const item = document.createElement('li');
    const { fill, path } = FACES[tone] ?? FACES.info;
    item.innerHTML = `
      <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="${fill}"/><path d="${path}"/></svg>
      <p></p>
      <button type="button"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    item.querySelector('p').textContent = message;
    const button = item.querySelector('button');
    button.setAttribute('aria-label', `${strings.dismiss}: ${message}`);
    button.addEventListener('click', () => this.#remove(item));
    this.list.append(item);
    // Showing it again moves it above anything that opened since.
    if (this.region.matches(':popover-open')) this.region.hidePopover();
    this.region.showPopover();
    this.#announce(message, tone);
    if (duration) this.#startTimer(item, duration);
  }

  // A live region must exist before its text changes, or it is not read out.
  #announce(message, tone) {
    const line = document.createElement('p');
    line.textContent = message;
    const live = this.shadowRoot.querySelector(tone === 'problem' ? '[role=alert]' : '[role=status]');
    setTimeout(() => live.append(line), 100);
    setTimeout(() => line.remove(), 2000);
  }

  // The clock stops while someone is reading: pointer or focus on the toast.
  #startTimer(item, duration) {
    let left = duration;
    const tick = 100;
    const timer = setInterval(() => {
      if (!item.isConnected) clearInterval(timer);
      if (document.hidden || item.matches(':hover, :focus-within')) return;
      left -= tick;
      if (left <= 0) this.#remove(item);
    }, tick);
  }

  #remove(item) {
    const hadFocus = item.matches(':focus-within');
    const next = item.nextElementSibling ?? item.previousElementSibling;
    const cameFrom = this.#cameFrom;
    item.remove();
    if (!this.list.children.length) this.region.hidePopover();
    if (!hadFocus) return;
    if (next) next.querySelector('button').focus();
    else cameFrom?.focus();
  }
}

customElements.define('doodle-toaster', DoodleToaster);

// tone: 'info', 'done' or 'problem'. A problem stays until it is dismissed.
// Pass duration in milliseconds, or 0 to keep any toast on screen.
export function toast(message, { tone = 'info', duration = tone === 'problem' ? 0 : 6000 } = {}) {
  let toaster = document.querySelector('doodle-toaster');
  if (!toaster) {
    toaster = document.createElement('doodle-toaster');
    document.body.append(toaster);
  }
  toaster.add({ message, tone, duration });
}
