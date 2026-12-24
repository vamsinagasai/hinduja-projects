// What a native form control does for free: a submitted value, validation, reset,
// disabling by a fieldset, and coming back after the browser restores the page.
export class FormControl extends HTMLElement {
  static formAssociated = true;
  static observedAttributes = ['value', 'required', 'disabled'];

  internals = this.attachInternals();
  isDisabled = false;
  showsError = false;
  changedByUser = false;
  #customError = '';

  constructor() {
    super();
    this.addEventListener('invalid', () => {
      this.showsError = true;
      this.update();
    });
  }

  connectedCallback() {
    this.#keepEarlyProperties();
    this.validate();
    this.update();
  }

  attributeChangedCallback(name) {
    if (name === 'value' && !this.changedByUser) this.value = this.defaultValue;
    if (!this.isConnected) return;
    this.validate();
    this.update();
  }

  // Subclasses provide `value`, `findProblem()` and `update()`.
  validate() {
    const problem = this.#customError
      ? { flags: { customError: true }, message: this.#customError }
      : this.findProblem();
    if (problem) this.internals.setValidity(problem.flags, problem.message, this.anchor);
    else this.internals.setValidity({});
  }

  // Tells the page about a change the person made.
  announceChange() {
    this.changedByUser = true;
    this.validate();
    this.update();
    this.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true }));
  }

  setCustomValidity(message) {
    this.#customError = message;
    this.showsError = Boolean(message);
    this.validate();
    this.update();
  }

  // Labels live outside the shadow root, where aria-labelledby cannot point.
  get labelText() {
    return this.getAttribute('aria-label')
      ?? [...this.internals.labels].map((label) => label.textContent.trim()).join(' ');
  }

  formResetCallback() {
    this.changedByUser = false;
    this.showsError = false;
    this.value = this.defaultValue;
  }

  formDisabledCallback(disabled) {
    this.isDisabled = disabled;
    this.update();
  }

  formStateRestoreCallback(state) {
    this.changedByUser = true;
    this.value = state;
  }

  get defaultValue() { return this.getAttribute('value') ?? ''; }
  get name() { return this.getAttribute('name') ?? ''; }
  set name(name) { this.setAttribute('name', name); }
  get required() { return this.hasAttribute('required'); }
  set required(on) { this.toggleAttribute('required', on); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(on) { this.toggleAttribute('disabled', on); }

  get form() { return this.internals.form; }
  get labels() { return this.internals.labels; }
  get validity() { return this.internals.validity; }
  get validationMessage() { return this.internals.validationMessage; }
  get willValidate() { return this.internals.willValidate; }
  checkValidity() { return this.internals.checkValidity(); }
  reportValidity() { return this.internals.reportValidity(); }

  // A framework may set element.value before this file has loaded. That creates
  // a plain property which hides the setter, so hand it over once.
  #keepEarlyProperties() {
    for (const name of ['value', 'checked', 'isDateDisabled']) {
      if (!Object.hasOwn(this, name) || !(name in Object.getPrototypeOf(this))) continue;
      const value = this[name];
      delete this[name];
      this[name] = value;
    }
  }
}
