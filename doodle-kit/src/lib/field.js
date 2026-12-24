import { FormControl } from './form-control.js';
import { base, sheet } from './styles.js';

const styles = sheet(`
  :host { display: block; }
  .box {
    display: flex; min-height: 46px;
    background: var(--_paper); border: var(--_line); border-radius: var(--_radius);
  }
  .box:has(input:focus-visible) { outline: 3px solid var(--_focus); outline-offset: 2px; }
  .box.wrong { border-color: var(--_danger); box-shadow: inset 0 0 0 1px var(--_danger); }
  .box.off { opacity: .5; }
  .box.off * { cursor: not-allowed; }
  input {
    flex: 1; min-width: 0; padding: 9px 12px; border: 0; background: none;
    font: inherit; color: inherit; border-radius: inherit;
  }
  input:focus-visible { outline: 0; }
  input::placeholder { color: var(--_soft); opacity: 1; }
  .box button {
    flex: none; width: 44px; padding: 0; border: 0; background: none;
    border-radius: calc(var(--_radius) - 2px); display: grid; place-items: center;
  }
  .box button:not(:disabled):hover { background: var(--_fill); }
  .note { margin: 6px 0 0; font-size: .94em; color: var(--_soft); }
  .error { color: var(--_danger); font-weight: 500; }
  .note:empty { margin: 0; }
`);

// A text box with a button at its end, a hint and an error message. The hint and
// error sit in the same shadow root as the input, so aria-describedby reaches them.
export class Field extends FormControl {
  static observedAttributes = [...FormControl.observedAttributes, 'hint', 'placeholder'];

  constructor(buttonIcon, extraStyles) {
    super();
    const root = this.attachShadow({ mode: 'open', delegatesFocus: true });
    root.adoptedStyleSheets = [base, styles, extraStyles];
    root.innerHTML = `
      <div class="box" part="box">
        <input part="input" type="text" autocomplete="off" spellcheck="false">
        <button type="button">${buttonIcon}</button>
      </div>
      <p class="note" id="hint" part="hint" hidden></p>
      <p class="note error" id="error" part="error" aria-live="polite"></p>`;
    this.box = root.querySelector('.box');
    this.input = root.querySelector('input');
    this.button = root.querySelector('button');
    this.anchor = this.input;
    // The label may arrive or change after this element does.
    root.addEventListener('focusin', () => this.#updateName());
    // The host sends its own input event, once there is a real value to report.
    this.input.addEventListener('input', (event) => event.stopPropagation());
  }

  update() {
    const hint = this.shadowRoot.getElementById('hint');
    const error = this.shadowRoot.getElementById('error');
    const message = this.showsError ? this.validationMessage : '';
    hint.textContent = this.getAttribute('hint') ?? '';
    hint.hidden = !hint.textContent;
    error.textContent = message;
    this.box.classList.toggle('wrong', Boolean(message));
    this.box.classList.toggle('off', this.isDisabled);
    this.input.disabled = this.isDisabled;
    this.button.disabled = this.isDisabled;
    this.input.placeholder = this.getAttribute('placeholder') ?? '';
    this.input.setAttribute('aria-invalid', Boolean(message));
    this.input.setAttribute('aria-required', this.required);
    this.input.setAttribute('aria-describedby', message ? 'error hint' : 'hint');
    this.#updateName();
  }

  // Enter in a native text box submits its form. A shadow input has no form.
  submitForm() {
    this.form?.requestSubmit();
  }

  #updateName() {
    this.input.setAttribute('aria-label', this.labelText);
  }
}
