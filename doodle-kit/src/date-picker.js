import { addDays, addMonths, dateLocale, isIso, monthGrid, startOfWeek, today } from './lib/dates.js';
import { Field } from './lib/field.js';
import { keepPlaced } from './lib/place.js';
import { strings } from './lib/strings.js';
import { sheet } from './lib/styles.js';

const CALENDAR = '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><rect x="4" y="6" width="20" height="18" rx="4" fill="var(--_pop)"/><path d="M9 3.500v5M19 3.500v5M10.500 14v1.500M17.500 14v1.500M11 19q3 2.500 6 0"/></svg>';
const arrow = (path) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${path}"/></svg>`;

const styles = sheet(`
  dialog {
    position: fixed; inset: auto; margin: 0; padding: 10px; width: min(350px, 100vw - 8px); max-width: none;
    max-height: calc(100dvh - 8px); overflow: auto; overscroll-behavior: contain; color: var(--_ink);
    background: var(--_paper); border: var(--_line); border-radius: 12px; box-shadow: 0 3px 0 var(--_ink);
  }
  dialog::backdrop { background: none; }
  .top { display: flex; align-items: center; }
  .top h2 { flex: 1; margin: 0; font-size: 1.06em; font-weight: 600; text-align: center; }
  .top button {
    width: 44px; height: 44px; padding: 0; border: 0; background: none;
    border-radius: var(--_radius); display: grid; place-items: center;
  }
  .top button:hover { background: var(--_fill); }
  .top svg:dir(rtl) { transform: scaleX(-1); }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { height: 32px; padding: 0; font-size: .88em; font-weight: 500; color: var(--_soft); }
  td { position: relative; height: 44px; padding: 0; text-align: center; border-radius: var(--_radius); font-variant-numeric: tabular-nums; }
  td[data-date] { cursor: pointer; }
  td[data-date]:not([aria-disabled]):hover { background: color-mix(in srgb, var(--_fill) 45%, var(--_paper)); }
  td:focus-visible { outline-offset: -2px; }
  td[aria-current] { font-weight: 600; text-decoration: underline; text-underline-offset: 4px; }
  td[aria-selected] { background: var(--_fill); font-weight: 600; box-shadow: inset 0 0 0 1.5px var(--_ink); }
  td[aria-selected] svg { position: absolute; inset: auto 0 3px; margin: auto; }
  td[aria-disabled] { color: var(--_soft); text-decoration: line-through; cursor: not-allowed; }
  .foot { display: flex; justify-content: flex-end; margin-top: 6px; }
  .foot button { min-height: 44px; padding: 8px 16px; background: var(--_paper); border: var(--_line); border-radius: var(--_radius); }
  .foot button:hover { background: var(--_fill); }
  @media (max-width: 360px) { dialog { padding-inline: 0; } .foot { padding-inline: 10px; } }
  @media (forced-colors: active) {
    td[aria-selected] { forced-color-adjust: none; background: Highlight; color: HighlightText; }
    td[aria-selected]:focus-visible { outline-color: HighlightText; outline-offset: -5px; }
    td[aria-disabled] { color: GrayText; }
  }
`);
const SMILE = '<svg viewBox="0 0 12 5" width="12" height="5" aria-hidden="true"><path d="M2 1q4 3.500 8 0" stroke-width="1.500"/></svg>';

// Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/
export class DoodleDatePicker extends Field {
  static observedAttributes = [...Field.observedAttributes, 'min', 'max'];

  #value = '';
  #reported = '';
  #focused = '';
  #blocked = () => false;
  #stopPlacing = null;

  constructor() {
    super(CALENDAR, styles);
    this.box.insertAdjacentHTML('afterend', `
      <dialog part="popup">
        <div class="top">
          <button type="button" data-months="-12">${arrow('M12 6l-6 6 6 6M19 6l-6 6 6 6')}</button>
          <button type="button" data-months="-1">${arrow('M15 6l-6 6 6 6')}</button>
          <h2 id="month" aria-live="polite"></h2>
          <button type="button" data-months="1">${arrow('M9 6l6 6-6 6')}</button>
          <button type="button" data-months="12">${arrow('M5 6l6 6-6 6M12 6l6 6-6 6')}</button>
        </div>
        <table role="grid" aria-labelledby="month"><thead><tr></tr></thead><tbody></tbody></table>
        <div class="foot"><button type="button" class="cancel"></button></div>
      </dialog>`);
    this.dialog = this.shadowRoot.querySelector('dialog');
    this.grid = this.shadowRoot.querySelector('table');

    this.input.addEventListener('input', () => this.#onType());
    this.input.addEventListener('blur', () => this.#onLeave());
    this.input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      this.#settle();
      this.submitForm();
    });
    this.button.addEventListener('click', () => this.show());
    this.dialog.addEventListener('close', () => this.#onClose());
    this.dialog.addEventListener('click', (event) => this.#onDialogClick(event));
    this.grid.addEventListener('keydown', (event) => this.#onGridKey(event));
  }

  disconnectedCallback() {
    this.#stopPlacing?.();
  }

  get value() { return this.#value; }
  set value(value) {
    const text = String(value ?? '');
    this.#setValue(isIso(text) ? text : '');
    this.input.value = this.#value ? this.#locale.write(this.#value) : '';
    this.#reported = this.#value;
    this.validate();
    this.update();
  }

  // Set a function to rule out single days: picker.isDateDisabled = (iso) => ...
  get isDateDisabled() { return this.#blocked; }
  set isDateDisabled(check) {
    this.#blocked = check;
    this.validate();
    this.update();
  }

  get min() { return this.getAttribute('min') ?? ''; }
  set min(iso) { this.setAttribute('min', iso); }
  get max() { return this.getAttribute('max') ?? ''; }
  set max(iso) { this.setAttribute('max', iso); }
  get open() { return this.dialog.open; }

  show() {
    if (this.open || this.isDisabled) return;
    this.#focused = this.#insideRange(this.#value || today());
    this.#renderMonth();
    // The dialog returns focus to whatever had it before, and does so at once.
    // Waiting for the close event could pull focus back from the next field.
    this.button.focus();
    this.dialog.showModal();
    this.#stopPlacing = keepPlaced(this.dialog, this.box, { gap: 8 });
    this.#focusDay();
    this.toggleAttribute('open', true);
  }

  close() {
    this.dialog.close();
  }

  update() {
    super.update();
    const { pattern, full } = this.#locale;
    if (!this.hasAttribute('placeholder')) this.input.placeholder = pattern;
    const name = this.#value ? strings.changeDate(full(this.#value)) : strings.chooseDate;
    this.button.setAttribute('aria-label', name);
    this.dialog.setAttribute('aria-label', strings.chooseDate);
  }

  findProblem() {
    const { pattern, full } = this.#locale;
    if (!this.#value) {
      if (this.input.value.trim()) return { flags: { badInput: true }, message: strings.dateUnknown(pattern) };
      if (this.required) return { flags: { valueMissing: true }, message: strings.dateMissing };
      return null;
    }
    if (this.min && this.#value < this.min) {
      return { flags: { rangeUnderflow: true }, message: strings.dateTooEarly(full(this.min)) };
    }
    if (this.max && this.#value > this.max) {
      return { flags: { rangeOverflow: true }, message: strings.dateTooLate(full(this.max)) };
    }
    if (this.#blocked(this.#value)) {
      return { flags: { customError: true }, message: strings.dateUnavailable };
    }
    return null;
  }

  get #locale() {
    return dateLocale(this.closest('[lang]')?.lang || navigator.language);
  }

  #setValue(iso) {
    this.#value = iso;
    this.internals.setFormValue(iso);
  }

  #insideRange(iso) {
    if (this.min && iso < this.min) return this.min;
    if (this.max && iso > this.max) return this.max;
    return iso;
  }

  #canChoose(iso) {
    return this.#insideRange(iso) === iso && !this.#blocked(iso);
  }

  #onType() {
    this.#setValue(this.#locale.read(this.input.value) ?? '');
    this.validate();
  }

  #settle() {
    this.#onType();
    if (this.#value) this.input.value = this.#locale.write(this.#value);
    if (this.#value === this.#reported) {
      this.update();
      return;
    }
    this.#reported = this.#value;
    this.announceChange();
  }

  #onLeave() {
    this.showsError = Boolean(this.input.value.trim()) || this.showsError;
    this.#settle();
  }

  #choose(iso) {
    if (!this.#canChoose(iso)) return;
    this.input.value = this.#locale.write(iso);
    this.#settle();
    this.close();
  }

  #onClose() {
    this.#stopPlacing();
    this.toggleAttribute('open', false);
    this.dispatchEvent(new Event('close'));
  }

  #onDialogClick(event) {
    const months = event.target.closest('[data-months]')?.dataset.months;
    const day = event.target.closest('[data-date]')?.dataset.date;
    if (months) {
      this.#goTo(addMonths(this.#focused, Number(months)));
    } else if (day) {
      this.#focused = day;
      this.#renderMonth();
      this.#focusDay();
      this.#choose(day);
    } else if (event.target.closest('.cancel') || event.target === this.dialog && this.#isOutside(event)) {
      this.close();
    }
  }

  // A click on the backdrop reports the dialog as its target.
  #isOutside({ clientX, clientY }) {
    const box = this.dialog.getBoundingClientRect();
    return clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom;
  }

  #onGridKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const day = this.#focused;
    const forward = this.matches(':dir(rtl)') ? -1 : 1;
    const weekStart = startOfWeek(day, this.#locale.firstDay);
    const months = event.shiftKey ? 12 : 1;
    const target = {
      ArrowRight: () => addDays(day, forward),
      ArrowLeft: () => addDays(day, -forward),
      ArrowDown: () => addDays(day, 7),
      ArrowUp: () => addDays(day, -7),
      Home: () => weekStart,
      End: () => addDays(weekStart, 6),
      PageDown: () => addMonths(day, months),
      PageUp: () => addMonths(day, -months),
    }[event.key];

    if (target) {
      this.#goTo(target());
      this.#focusDay();
    } else if (event.key === 'Enter' || event.key === ' ') {
      this.#choose(day);
    } else {
      return;
    }
    event.preventDefault();
  }

  #goTo(iso) {
    this.#focused = this.#insideRange(iso);
    this.#renderMonth();
  }

  #focusDay() {
    this.grid.querySelector('[tabindex="0"]').focus();
  }

  #renderMonth() {
    const { firstDay, month, dayName, dayShort } = this.#locale;
    const weeks = monthGrid(this.#focused, firstDay);
    this.shadowRoot.getElementById('month').textContent = month(this.#focused);

    const names = {
      '-12': strings.previousYear, '-1': strings.previousMonth, 1: strings.nextMonth, 12: strings.nextYear,
    };
    for (const button of this.shadowRoot.querySelectorAll('[data-months]')) {
      button.setAttribute('aria-label', names[button.dataset.months]);
    }
    this.shadowRoot.querySelector('.cancel').textContent = strings.cancel;

    const weekStart = startOfWeek(this.#focused, firstDay);
    this.grid.tHead.rows[0].replaceChildren(...Array.from({ length: 7 }, (_, index) => {
      const day = addDays(weekStart, index);
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.abbr = dayName(day);
      cell.textContent = dayShort(day);
      return cell;
    }));

    this.grid.tBodies[0].replaceChildren(...weeks.map((week) => {
      const row = document.createElement('tr');
      row.append(...week.map((iso) => this.#renderDay(iso)));
      return row;
    }));
  }

  #renderDay(iso) {
    const cell = document.createElement('td');
    if (!iso) return cell;
    cell.dataset.date = iso;
    cell.textContent = Number(iso.slice(8));
    cell.tabIndex = iso === this.#focused ? 0 : -1;
    if (iso === today()) cell.setAttribute('aria-current', 'date');
    if (!this.#canChoose(iso)) cell.setAttribute('aria-disabled', 'true');
    if (iso === this.#value) {
      cell.setAttribute('aria-selected', 'true');
      cell.insertAdjacentHTML('beforeend', SMILE);
    }
    return cell;
  }
}

customElements.define('doodle-date-picker', DoodleDatePicker);
