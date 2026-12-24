const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex], doodle-switch, doodle-combobox, doodle-date-picker, doodle-button';
let count = 0;

// Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
// The panels stay in the light DOM. Before the script runs, or without it, they
// are simply sections one after the other.
export class DoodleTabs extends HTMLElement {
  #tabs = [];
  #panels = [];
  #selected = 0;

  connectedCallback() {
    if (this.#tabs.length) return;
    this.#panels = [...this.querySelectorAll(':scope > [data-tab]')];
    const list = document.createElement('div');
    list.className = 'dk-tablist';
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', this.getAttribute('label') ?? '');
    this.#tabs = this.#panels.map((panel) => this.#buildTab(panel));
    list.append(...this.#tabs);
    list.addEventListener('keydown', (event) => this.#onKey(event));
    this.prepend(list);
    this.#show(Math.max(0, this.#panels.findIndex((panel) => panel.hasAttribute('data-selected'))));
  }

  get selected() { return this.#selected; }
  set selected(index) {
    if (this.#tabs[index]) this.#show(index);
  }

  #buildTab(panel) {
    count += 1;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = `dk-tab-${count}`;
    tab.textContent = panel.dataset.tab;
    tab.setAttribute('role', 'tab');
    panel.id ||= `dk-panel-${count}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    tab.setAttribute('aria-controls', panel.id);
    // A panel that starts with a control is reached through that control.
    if (!panel.firstElementChild?.matches(FOCUSABLE)) panel.tabIndex = 0;
    tab.addEventListener('click', () => this.#choose(tab));
    return tab;
  }

  #show(index) {
    this.#selected = index;
    this.#tabs.forEach((tab, position) => {
      tab.setAttribute('aria-selected', position === index);
      tab.tabIndex = position === index ? 0 : -1;
      this.#panels[position].hidden = position !== index;
    });
  }

  #choose(tab) {
    const index = this.#tabs.indexOf(tab);
    if (index === this.#selected) return;
    this.#show(index);
    this.dispatchEvent(new CustomEvent('tabchange', { bubbles: true, detail: { index, name: tab.textContent } }));
  }

  #onKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const last = this.#tabs.length - 1;
    const current = this.#tabs.indexOf(event.target);
    const next = current === last ? 0 : current + 1;
    const previous = current === 0 ? last : current - 1;
    const target = {
      ArrowRight: rtl ? previous : next,
      ArrowLeft: rtl ? next : previous,
      Home: 0,
      End: last,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.#tabs[target].focus();
    if (!this.hasAttribute('manual')) this.#choose(this.#tabs[target]);
  }
}

customElements.define('doodle-tabs', DoodleTabs);
