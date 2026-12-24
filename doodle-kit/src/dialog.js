import { strings } from './lib/strings.js';

// Wraps a real <dialog>, in the light DOM. The browser already makes the page
// inert, handles Escape and returns focus. Light DOM matters here because
// <form method="dialog"> only closes a dialog that is its own ancestor.
export class DoodleDialog extends HTMLElement {
  connectedCallback() {
    if (this.dialog) return;
    this.dialog = this.querySelector('dialog');
    this.#name();
    this.#addCloseButton();
    if (!('closedBy' in HTMLDialogElement.prototype)) this.#closeFromOutside();
  }

  get open() { return this.dialog.open; }
  show() { this.dialog.showModal(); }
  close(result) { this.dialog.close(result); }

  #name() {
    if (this.dialog.hasAttribute('aria-labelledby') || this.dialog.hasAttribute('aria-label')) return;
    const heading = this.dialog.querySelector('h1, h2, h3');
    if (!heading) return;
    heading.id ||= `dk-title-${crypto.getRandomValues(new Uint32Array(1))[0]}`;
    this.dialog.setAttribute('aria-labelledby', heading.id);
  }

  // Last in the markup, so opening the dialog focuses its content first.
  #addCloseButton() {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dk-close';
    button.setAttribute('aria-label', strings.close);
    button.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    button.addEventListener('click', () => this.close());
    this.dialog.append(button);
  }

  // For browsers without <dialog closedby="any">.
  #closeFromOutside() {
    this.dialog.addEventListener('click', ({ target, clientX: x, clientY: y }) => {
      if (target !== this.dialog || this.dialog.getAttribute('closedby') !== 'any') return;
      const box = this.dialog.getBoundingClientRect();
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) this.close();
    });
  }
}

// For browsers without <button command="show-modal" commandfor="id">.
if (!('commandForElement' in HTMLButtonElement.prototype)) {
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[commandfor]');
    const dialog = button && document.getElementById(button.getAttribute('commandfor'));
    const command = button?.getAttribute('command');
    if (command === 'show-modal' && !dialog.open) dialog.showModal();
    if (command === 'close') dialog.close(button.value);
  });
}

customElements.define('doodle-dialog', DoodleDialog);
