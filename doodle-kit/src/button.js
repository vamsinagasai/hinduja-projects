import { strings } from './lib/strings.js';

// Wraps a real <button>, in the light DOM. Submitting a form, fieldset disabling,
// Enter and Space all come from the browser, so the wrapper only adds "busy".
export class DoodleButton extends HTMLElement {
  static observedAttributes = ['busy'];

  constructor() {
    super();
    // Capturing here also stops the click a browser makes when Enter is pressed
    // in a text box, which is how a form usually gets sent twice.
    this.addEventListener('click', (event) => {
      if (!this.busy) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true });
  }

  connectedCallback() {
    if (!this.status) {
      this.status = document.createElement('span');
      this.status.className = 'dk-sr';
      this.status.setAttribute('role', 'status');
      this.append(this.status);
    }
    this.#update();
  }

  attributeChangedCallback() {
    if (this.status) this.#update();
  }

  get busy() { return this.hasAttribute('busy'); }
  set busy(on) { this.toggleAttribute('busy', on); }

  // aria-disabled, not disabled: a disabled button drops focus on the floor.
  #update() {
    const button = this.querySelector('button');
    if (this.busy) button.setAttribute('aria-disabled', 'true');
    else button.removeAttribute('aria-disabled');
    this.status.textContent = this.busy ? strings.working : '';
  }
}

customElements.define('doodle-button', DoodleButton);
