import { Field } from './lib/field.js';
import { filterOptions, fold } from './lib/filter.js';
import { keepPlaced, place } from './lib/place.js';
import { strings } from './lib/strings.js';
import { sheet } from './lib/styles.js';

const ARROW = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 10l6 6 6-6"/></svg>';
const SLEEPY = '<svg viewBox="0 0 48 34" width="48" height="34" aria-hidden="true"><rect x="4" y="3" width="40" height="28" rx="8" fill="var(--_fill)"/><path d="M14 16q3 3 6 0M28 16q3 3 6 0"/><path d="M22 23h4"/></svg>';

const styles = sheet(`
  .popup {
    position: fixed; inset: auto; margin: 0; padding: 6px; overflow: auto; overscroll-behavior: contain;
    max-height: min(292px, 45vh); color: var(--_ink);
    background: var(--_paper); border: var(--_line); border-radius: var(--_radius);
    box-shadow: 0 3px 0 var(--_ink);
  }
  ul { margin: 0; padding: 0; list-style: none; }
  li {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    min-height: 44px; padding: 8px 10px; border-radius: calc(var(--_radius) - 2px); cursor: pointer;
  }
  li:hover { background: color-mix(in srgb, var(--_fill) 45%, var(--_paper)); }
  li[aria-selected=true] { background: var(--_fill); outline: 2px solid var(--_ink); outline-offset: -2px; }
  li[aria-disabled=true] { opacity: .5; cursor: not-allowed; }
  li svg { flex: none; }
  .none { display: flex; align-items: center; gap: 12px; margin: 0; padding: 8px 10px; }
  .none svg { flex: none; }
  @media (forced-colors: active) {
    li[aria-selected=true] { forced-color-adjust: none; background: Highlight; color: HighlightText; }
  }
`);
const TICK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 13l4 4L19 7"/></svg>';

// Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/combobox/examples/combobox-autocomplete-list/
export class DoodleCombobox extends Field {
  #options = [];
  #shown = [];
  #active = -1;
  #chosen = null;
  #reported = '';
  #watcher = new MutationObserver(() => this.#readOptions());
  #stopPlacing = null;

  constructor() {
    super(ARROW, styles);
    this.box.insertAdjacentHTML('afterend', `
      <div class="popup" part="popup" popover="manual">
        <ul id="list" role="listbox"></ul>
        <p class="none" hidden>${SLEEPY}<span></span></p>
      </div>
      <span class="sr" role="status"></span>`);
    this.popup = this.shadowRoot.querySelector('.popup');
    this.list = this.shadowRoot.querySelector('ul');
    this.status = this.shadowRoot.querySelector('[role=status]');

    this.input.setAttribute('role', 'combobox');
    this.input.setAttribute('aria-autocomplete', 'list');
    this.input.setAttribute('aria-expanded', 'false');
    this.input.setAttribute('aria-controls', 'list');
    this.button.tabIndex = -1;

    this.input.addEventListener('input', () => this.#onType());
    this.input.addEventListener('keydown', (event) => this.#onKey(event));
    this.input.addEventListener('blur', () => this.#onLeave());
    // Pressing the button or the list must not take focus from the text box.
    for (const part of [this.button, this.popup]) {
      part.addEventListener('mousedown', (event) => event.preventDefault());
    }
    this.button.addEventListener('click', () => this.#onButton());
    this.list.addEventListener('click', (event) => {
      const item = event.target.closest('li');
      if (item) this.#pick(this.#shown[Number(item.dataset.index)]);
    });
  }

  connectedCallback() {
    this.#readOptions();
    this.#watcher.observe(this, { childList: true, subtree: true, characterData: true });
    super.connectedCallback();
  }

  disconnectedCallback() {
    this.#watcher.disconnect();
    this.#stopPlacing?.();
  }

  get value() { return this.#chosen?.value ?? ''; }
  set value(value) {
    this.#setChosen(this.#options.find((option) => option.value === String(value ?? '')) ?? null);
    this.input.value = this.#chosen?.label ?? '';
    this.#reported = this.value;
    this.validate();
    this.update();
  }

  get open() { return this.popup.matches(':popover-open'); }

  close() {
    if (!this.open) return;
    this.popup.hidePopover();
    this.#stopPlacing();
    this.#setActive(-1);
    this.input.setAttribute('aria-expanded', 'false');
  }

  update() {
    super.update();
    this.button.setAttribute('aria-label', strings.showOptions);
    this.list.setAttribute('aria-label', this.labelText);
  }

  findProblem() {
    if (!this.value && this.input.value.trim()) {
      return { flags: { badInput: true }, message: strings.optionUnknown };
    }
    if (!this.value && this.required) {
      return { flags: { valueMissing: true }, message: strings.optionMissing };
    }
    return null;
  }

  #readOptions() {
    this.#options = [...this.querySelectorAll('option')].map((option) => ({
      value: option.value, label: option.label.trim(), disabled: option.disabled,
    }));
    const typing = this.input.value && !this.#chosen;
    if (!typing) this.value = this.changedByUser ? this.value : this.defaultValue;
    else if (this.open) this.#show(filterOptions(this.#options, this.input.value));
  }

  #setChosen(option) {
    this.#chosen = option;
    this.internals.setFormValue(this.value);
  }

  #show(options) {
    this.#shown = options;
    this.list.replaceChildren(...options.map((option, index) => {
      const item = document.createElement('li');
      item.id = `option-${index}`;
      item.dataset.index = index;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', 'false');
      item.setAttribute('aria-disabled', option.disabled);
      item.append(option.label);
      if (option === this.#chosen) item.insertAdjacentHTML('beforeend', TICK);
      return item;
    }));
    const none = this.shadowRoot.querySelector('.none');
    none.hidden = options.length > 0;
    none.lastElementChild.textContent = strings.noMatch;
    this.list.hidden = options.length === 0;
    this.status.textContent = options.length ? strings.optionCount(options.length) : strings.noMatch;

    const placing = { gap: 8 };
    this.popup.style.width = `${this.box.offsetWidth}px`;
    if (this.open) {
      place(this.popup, this.box, placing);
    } else {
      this.popup.showPopover();
      this.#stopPlacing = keepPlaced(this.popup, this.box, placing);
    }
    this.#setActive(-1);
    // With no options there is no listbox on screen, so nothing is expanded.
    this.input.setAttribute('aria-expanded', options.length > 0);
  }

  #setActive(index) {
    this.list.children[this.#active]?.setAttribute('aria-selected', 'false');
    this.#active = index;
    const item = this.list.children[index];
    if (!item) {
      this.input.removeAttribute('aria-activedescendant');
      return;
    }
    item.setAttribute('aria-selected', 'true');
    item.scrollIntoView({ block: 'nearest' });
    this.input.setAttribute('aria-activedescendant', item.id);
  }

  #move(step) {
    if (!this.open) this.#show(this.#options);
    const count = this.#shown.length;
    if (!count) return;
    const start = this.#shown.indexOf(this.#chosen);
    if (this.#active >= 0) this.#setActive((this.#active + step + count) % count);
    else if (start >= 0) this.#setActive(start);
    else this.#setActive(step > 0 ? 0 : count - 1);
  }

  #pick(option) {
    if (option.disabled) return;
    this.#setChosen(option);
    this.input.value = option.label;
    this.close();
    this.#report();
  }

  // Matches what was typed to an option, so typing a full name is enough.
  #settle() {
    const typed = fold(this.input.value);
    if (fold(this.#chosen?.label ?? '') !== typed) {
      this.#setChosen(this.#options.find((option) => !option.disabled && fold(option.label) === typed) ?? null);
    }
    if (this.#chosen) this.input.value = this.#chosen.label;
    this.#report();
  }

  #report() {
    if (this.value !== this.#reported) {
      this.#reported = this.value;
      this.announceChange();
    } else {
      this.validate();
      this.update();
    }
  }

  #onType() {
    if (fold(this.input.value) !== fold(this.#chosen?.label ?? '')) this.#setChosen(null);
    this.validate();
    if (this.input.value) this.#show(filterOptions(this.#options, this.input.value));
    else this.close();
  }

  #onButton() {
    this.input.focus();
    if (this.open) this.close();
    else this.#show(this.#options);
  }

  #onLeave() {
    this.close();
    this.showsError = Boolean(this.input.value.trim()) || this.showsError;
    this.#settle();
  }

  #onKey(event) {
    const { key, altKey, ctrlKey, metaKey } = event;
    if (ctrlKey || metaKey || event.isComposing) return;
    const active = this.#shown[this.#active];

    if (key === 'ArrowDown') {
      if (!altKey) this.#move(1);
      else if (!this.open) this.#show(this.#options);
    } else if (key === 'ArrowUp') {
      if (altKey) this.close();
      else this.#move(-1);
    } else if (key === 'Enter') {
      if (this.open && active) {
        this.#pick(active);
      } else {
        const wasOpen = this.open;
        this.close();
        this.#settle();
        if (!wasOpen) this.submitForm();
      }
    } else if (key === 'Escape') {
      if (this.open) this.close();
      else if (this.input.value) this.#clear();
      else return;
    } else {
      // Every other key belongs to the text box, so the list lets go.
      if (this.open) this.#setActive(-1);
      return;
    }
    event.preventDefault();
  }

  #clear() {
    this.input.value = '';
    this.#settle();
  }
}

customElements.define('doodle-combobox', DoodleCombobox);
