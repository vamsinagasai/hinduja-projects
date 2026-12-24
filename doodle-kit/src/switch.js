import { FormControl } from './lib/form-control.js';
import { strings } from './lib/strings.js';
import { base, sheet } from './lib/styles.js';

const styles = sheet(`
  :host {
    display: inline-flex; align-items: center; min-height: 44px; min-width: 60px;
    vertical-align: middle; cursor: pointer; border-radius: 22px; -webkit-tap-highlight-color: transparent;
  }
  :host(:focus-visible) { outline: 3px solid var(--_focus); outline-offset: 0; }
  :host(:disabled) { opacity: .5; cursor: not-allowed; }
  .track {
    position: relative; width: 60px; height: 34px;
    background: var(--_paper); border: var(--_line); border-radius: 17px;
  }
  :host(:state(on)) .track { background: var(--_fill); box-shadow: inset 0 0 0 1.5px var(--_ink); }
  .face {
    position: absolute; inset-block-start: 2px; inset-inline-start: 2px; width: 27px; height: 27px;
    background: var(--_paper); border: var(--_line); border-radius: 50%;
  }
  :host(:state(on)) .face { inset-inline-start: 28px; background: var(--_pop); }
  .face svg { position: absolute; inset: 0; width: 100%; height: 100%; }
  .awake, :host(:state(on)) .asleep { display: none; }
  :host(:state(on)) .awake { display: block; }
  @media (prefers-reduced-motion: no-preference) {
    .face { transition: inset-inline-start .18s ease-out; }
  }
  @media (forced-colors: active) {
    :host(:state(on)) .track { forced-color-adjust: none; background: Highlight; }
  }
`);

// Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/switch/
// The element itself is the control. ElementInternals gives it the role and the
// checked state, so a plain <label for> names it and nothing has to be copied.
export class DoodleSwitch extends FormControl {
  static observedAttributes = [...FormControl.observedAttributes, 'checked'];
  #checked = false;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.adoptedStyleSheets = [base, styles];
    root.innerHTML = `
      <span class="track" part="track"><span class="face" part="thumb">
        <svg class="asleep" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 11q2 2 4 0M14 11q2 2 4 0M11 16h2"/></svg>
        <svg class="awake" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.500 9v2M15.500 9v2M8 15q4 3.500 8 0"/></svg>
      </span></span>`;
    this.internals.role = 'switch';
    this.addEventListener('click', () => this.#toggle());
    this.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) this.#toggle();
    });
  }

  attributeChangedCallback(name) {
    if (name === 'checked') this.#checked = this.hasAttribute('checked');
    this.validate();
    this.update();
  }

  get checked() { return this.#checked; }
  set checked(on) {
    this.#checked = Boolean(on);
    this.validate();
    this.update();
  }

  // Like a checkbox: the value is what gets sent when the switch is on.
  get value() { return this.getAttribute('value') ?? 'on'; }
  set value(value) { this.setAttribute('value', value); }

  validate() {
    this.internals.setFormValue(this.#checked ? this.value : null, this.#checked ? 'on' : 'off');
    super.validate();
  }

  update() {
    this.internals.ariaChecked = String(this.#checked);
    this.internals.ariaRequired = String(this.required);
    this.internals.ariaDisabled = String(this.isDisabled);
    if (this.#checked) this.internals.states.add('on');
    else this.internals.states.delete('on');
    if (this.isDisabled) this.removeAttribute('tabindex');
    else this.tabIndex = 0;
  }

  findProblem() {
    if (this.#checked || !this.required) return null;
    return { flags: { valueMissing: true }, message: strings.switchMissing };
  }

  formResetCallback() {
    this.checked = this.hasAttribute('checked');
  }

  formStateRestoreCallback(state) {
    this.checked = state === 'on';
  }

  #toggle() {
    if (this.isDisabled) return;
    this.checked = !this.#checked;
    this.announceChange();
  }
}

customElements.define('doodle-switch', DoodleSwitch);
