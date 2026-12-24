import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import { openKit } from './helpers.mjs';

let kit;
let page;
before(async () => {
  kit = await openKit();
  page = kit.page;
});
after(() => kit.close());
beforeEach(() => { kit.problems.length = 0; });

const get = (selector, property) => page.$eval(selector, (element, name) => element[name], property);
const inside = (selector, inner, attribute) => page.$eval(selector, (host, [query, name]) => (
  host.shadowRoot.querySelector(query)?.getAttribute(name)), [inner, attribute]);
const wait = (time) => new Promise((resolve) => { setTimeout(resolve, time); });

describe('button', () => {
  test('a busy button keeps focus and stops every way of sending the form', async () => {
    await kit.mount('<form><input id="text"><doodle-button id="b"><button id="send">Send</button></doodle-button></form>');
    await page.evaluate(() => {
      window.sent = 0;
      document.querySelector('form').addEventListener('submit', (event) => {
        event.preventDefault();
        window.sent += 1;
      });
    });
    await page.focus('#send');
    await kit.press('Enter');
    assert.equal(await page.evaluate('sent'), 1);

    await page.$eval('#b', (button) => { button.busy = true; });
    await kit.press('Enter', 'Space');
    await page.click('#send');
    assert.equal(await kit.focused(), 'send');
    await page.focus('#text');
    await kit.press('Enter');
    assert.equal(await page.evaluate('sent'), 1);
    assert.equal((await kit.node('button')).disabled, true);
    assert.equal(await page.$eval('#b [role=status]', (status) => status.textContent), 'Working');

    await page.$eval('#b', (button) => { button.busy = false; });
    await page.click('#send');
    assert.equal(await page.evaluate('sent'), 2);
  });
});

describe('dialog', () => {
  const markup = `<doodle-button><button id="opener" type="button" command="show-modal" commandfor="d">Open</button></doodle-button>
    <button id="behind">Behind</button>
    <doodle-dialog><dialog id="d"><h2>Rename it</h2>
      <form method="dialog"><input id="name"><button id="save" value="save">Save</button></form>
    </dialog></doodle-dialog>`;

  test('opens on its content, is named by its heading, and Escape gives focus back', async () => {
    await kit.mount(markup);
    await page.focus('#opener');
    await kit.press('Enter');
    assert.equal(await kit.focused(), 'name');
    const dialog = await kit.node('dialog');
    assert.equal(dialog.name, 'Rename it');
    assert.equal(dialog.modal, true);
    await kit.press('Escape');
    assert.equal(await get('#d', 'open'), false);
    assert.equal(await kit.focused(), 'opener');
  });

  test('Tab never reaches the page behind it', async () => {
    await kit.mount(markup);
    await page.click('#opener');
    const seen = new Set();
    for (let index = 0; index < 8; index += 1) {
      await kit.press('Tab');
      seen.add(await kit.focused());
    }
    assert.ok(seen.has('save'));
    assert.ok(!seen.has('behind') && !seen.has('opener'));
  });

  test('a form with method dialog closes it and leaves a result', async () => {
    await kit.mount(markup);
    await page.click('#opener');
    await page.click('#save');
    assert.equal(await get('#d', 'returnValue'), 'save');
    await page.click('#opener');
    await page.click('#d .dk-close');
    assert.equal(await get('#d', 'open'), false);
  });

  test('a click outside closes it only when asked for', async () => {
    await kit.mount(markup);
    await page.click('#opener');
    await page.mouse.click(5, 5);
    assert.equal(await get('#d', 'open'), true);
    await page.$eval('#d', (dialog) => { dialog.close(); dialog.setAttribute('closedby', 'any'); });
    await page.click('#opener');
    await page.mouse.click(5, 5);
    assert.equal(await get('#d', 'open'), false);
  });
});

describe('tabs', () => {
  const markup = (attributes = '') => `<doodle-tabs id="t" label="Rounds" ${attributes}>
    <section data-tab="One" id="one"><p>First</p></section>
    <section data-tab="Two" id="two"><button id="inner">Go</button></section>
    <section data-tab="Three" id="three"><p>Third</p></section></doodle-tabs>`;
  const visible = () => page.$$eval('[role=tabpanel]:not([hidden])', (panels) => panels.map((panel) => panel.id).join());

  test('arrows go round, Home and End jump, and the panel follows', async () => {
    await kit.mount(markup());
    await kit.press('Tab', 'ArrowRight');
    assert.equal(await visible(), 'two');
    await kit.press('ArrowRight', 'ArrowRight');
    assert.equal(await visible(), 'one');
    await kit.press('ArrowLeft');
    assert.equal(await visible(), 'three');
    await kit.press('Home');
    assert.equal(await visible(), 'one');
    await kit.press('End');
    assert.equal(await visible(), 'three');
    assert.deepEqual(await page.$$eval('[role=tab]', (tabs) => tabs.map((tab) => `${tab.ariaSelected} ${tab.tabIndex}`)),
      ['false -1', 'false -1', 'true 0']);
  });

  test('Tab leaves the row for the panel, or for the control it starts with', async () => {
    await kit.mount(markup());
    await kit.press('Tab', 'Tab');
    assert.equal(await kit.focused(), 'one');
    await kit.press('Shift+Tab', 'ArrowRight', 'Tab');
    assert.equal(await kit.focused(), 'inner');
    assert.equal(await page.$eval('#two', (panel) => document.getElementById(panel.getAttribute('aria-labelledby')).textContent), 'Two');
  });

  test('arrows swap in right-to-left text', async () => {
    await kit.mount(`<div dir="rtl">${markup()}</div>`);
    await kit.press('Tab', 'ArrowLeft');
    assert.equal(await visible(), 'two');
  });

  test('manual tabs open on Enter or Space only', async () => {
    await kit.mount(markup('manual'));
    await kit.press('Tab', 'ArrowRight');
    assert.equal(await visible(), 'one');
    await kit.press('Enter');
    assert.equal(await visible(), 'two');
    await kit.press('ArrowRight', 'Space');
    assert.equal(await visible(), 'three');
  });
});

describe('combobox', () => {
  const markup = `<form><label for="c">Language</label>
    <doodle-combobox id="c" name="language" required>
      <option value="css">CSS</option><option value="java">Java</option>
      <option value="js">JavaScript</option><option value="ts" disabled>TypeScript</option>
    </doodle-combobox><button id="send">Send</button></form>`;
  const active = () => page.$eval('#c', ({ shadowRoot }) => {
    const id = shadowRoot.querySelector('input').getAttribute('aria-activedescendant');
    return id && shadowRoot.getElementById(id).textContent;
  });
  const shown = () => page.$eval('#c', ({ shadowRoot }) => [...shadowRoot.querySelectorAll('li')].map((item) => item.textContent));

  test('typing filters, arrows go round, Enter picks and the form gets the value', async () => {
    await kit.mount(markup);
    await page.evaluate(() => {
      window.changes = [];
      document.querySelector('#c').addEventListener('change', (event) => window.changes.push(event.target.value));
    });
    await kit.press('Tab');
    await page.keyboard.type('ja');
    assert.deepEqual(await shown(), ['Java', 'JavaScript']);
    assert.equal(await active(), null);
    await kit.press('ArrowDown', 'ArrowDown');
    assert.equal(await active(), 'JavaScript');
    await kit.press('ArrowDown');
    assert.equal(await active(), 'Java');
    await kit.press('ArrowUp', 'Enter');
    assert.equal(await get('#c', 'open'), false);
    assert.equal(await kit.focused(), 'c input');
    assert.deepEqual(await kit.formData(), { language: 'js' });
    assert.deepEqual(await page.evaluate('changes'), ['js']);
  });

  test('tells assistive technology its name, state and result count', async () => {
    await kit.mount(markup);
    let box = await kit.node('combobox');
    assert.equal(box.name, 'Language');
    assert.equal(box.required, true);
    assert.ok(!box.expanded);
    await page.focus('#c');
    await page.keyboard.type('java');
    box = await kit.node('combobox');
    assert.equal(box.expanded, true);
    assert.equal(await page.$eval('#c', ({ shadowRoot }) => shadowRoot.querySelector('[role=status]').textContent), '2 options');
    await page.keyboard.type('x');
    assert.equal(await inside('#c', 'input', 'aria-expanded'), 'false');
    assert.match(await page.$eval('#c', ({ shadowRoot }) => shadowRoot.querySelector('[role=status]').textContent), /No match/);
  });

  test('Escape closes the list first and clears the box second', async () => {
    await kit.mount(markup);
    await kit.press('Tab');
    await page.keyboard.type('css');
    await kit.press('Escape');
    assert.equal(await get('#c', 'open'), false);
    assert.equal(await page.$eval('#c', ({ shadowRoot }) => shadowRoot.querySelector('input').value), 'css');
    await kit.press('Escape');
    assert.equal(await page.$eval('#c', ({ shadowRoot }) => shadowRoot.querySelector('input').value), '');
  });

  test('Escape closes the list and leaves the dialog around it open', async () => {
    await kit.mount(`<doodle-dialog><dialog id="d" aria-label="Test">${markup}</dialog></doodle-dialog>`);
    await page.$eval('#d', (dialog) => dialog.showModal());
    await page.focus('#c');
    await kit.press('ArrowDown', 'Escape');
    assert.equal(await get('#c', 'open'), false);
    assert.equal(await get('#d', 'open'), true);
  });

  test('Alt+Down opens without moving in, and Left hands the keys back to the text', async () => {
    await kit.mount(markup);
    await kit.press('Tab', 'Alt+ArrowDown');
    assert.equal(await get('#c', 'open'), true);
    assert.equal(await active(), null);
    await kit.press('ArrowDown');
    assert.equal(await active(), 'CSS');
    await kit.press('ArrowLeft');
    assert.equal(await active(), null);
  });

  test('text that is not an option is an error, and a full name typed by hand is not', async () => {
    await kit.mount(markup);
    await kit.press('Tab');
    await page.keyboard.type('cobol');
    await kit.press('Tab');
    assert.deepEqual(await kit.formData(), { language: '' });
    assert.equal(await page.$eval('#c', (box) => box.validity.badInput), true);
    assert.equal((await kit.node('combobox')).invalid, 'true');
    await page.click('#c', { count: 3 });
    await page.keyboard.type('javascript');
    await kit.press('Tab');
    assert.deepEqual(await kit.formData(), { language: 'js' });
    assert.equal(await page.$eval('#c', (box) => box.validity.valid), true);
  });

  test('a disabled option cannot be chosen by mouse or by name', async () => {
    await kit.mount(markup);
    await page.focus('#c');
    await kit.press('ArrowUp', 'Enter');
    assert.equal(await active(), 'TypeScript');
    assert.equal(await get('#c', 'value'), '');
    await kit.press('Escape');
    await page.keyboard.type('typescript');
    await kit.press('Tab');
    assert.equal(await get('#c', 'value'), '');
  });

  test('options that arrive later are picked up', async () => {
    await kit.mount('<doodle-combobox id="c" value="2" aria-label="Late"></doodle-combobox>');
    assert.equal(await get('#c', 'value'), '');
    await page.$eval('#c', (box) => { box.innerHTML = '<option value="1">One</option><option value="2">Two</option>'; });
    assert.equal(await get('#c', 'value'), '2');
  });
});

describe('date picker', () => {
  const markup = (attributes = '') => `<form><label for="p">Start</label>
    <doodle-date-picker id="p" name="start" ${attributes}></doodle-date-picker><button id="send">Send</button></form>`;
  const open = async (attributes) => {
    await kit.mount(markup(attributes));
    await kit.press('Tab', 'Tab', 'Enter');
  };

  test('opens on the chosen day and every grid key moves as the pattern says', async () => {
    await open('value="2026-12-24"');
    assert.equal(await kit.focused(), 'p 2026-12-24');
    const steps = [
      ['ArrowRight', '2026-12-25'], ['ArrowLeft', '2026-12-24'], ['ArrowDown', '2026-12-31'],
      ['ArrowRight', '2027-01-01'], ['ArrowUp', '2026-12-25'], ['Home', '2026-12-20'], ['End', '2026-12-26'],
      ['PageDown', '2027-01-26'], ['PageUp', '2026-12-26'], ['Shift+PageDown', '2027-12-26'], ['Shift+PageUp', '2026-12-26'],
    ];
    for (const [key, day] of steps) {
      await kit.press(key);
      assert.equal(await kit.focused(), `p ${day}`, key);
    }
    assert.equal(await page.$eval('#p', ({ shadowRoot }) => shadowRoot.querySelectorAll('td[tabindex="0"]').length), 1);
  });

  test('Enter chooses, sends the date and returns to the button, which names it', async () => {
    await open('value="2026-12-24"');
    await kit.press('ArrowRight', 'Enter');
    assert.equal(await get('#p', 'open'), false);
    assert.equal(await kit.focused(), 'p button');
    assert.deepEqual(await kit.formData(), { start: '2026-12-25' });
    assert.match(await inside('#p', '.box button', 'aria-label'), /^Change date, Friday,? 25 December,? 2026$/);
  });

  test('closing never takes focus back from the next field', async () => {
    await kit.mount(markup('value="2026-12-24"'));
    const focused = await page.evaluate(async () => {
      const picker = document.querySelector('doodle-date-picker');
      const next = document.body.appendChild(document.createElement('input'));
      next.id = 'next';
      picker.show();
      const closed = new Promise((resolve) => { picker.addEventListener('close', resolve, { once: true }); });
      picker.close();
      const returned = picker.shadowRoot.activeElement === picker.button;
      next.focus();
      await closed;
      const kept = document.activeElement === next;
      next.remove();
      return [returned, kept];
    });
    assert.deepEqual(focused, [true, true]);
  });

  test('Escape changes nothing and returns to the button', async () => {
    await open('value="2026-12-24"');
    await kit.press('ArrowRight', 'Escape');
    assert.equal(await get('#p', 'value'), '2026-12-24');
    assert.equal(await kit.focused(), 'p button');
  });

  test('left and right swap in right-to-left text', async () => {
    await open('value="2026-12-24"');
    await kit.press('Escape');
    await page.evaluate(() => { document.documentElement.dir = 'rtl'; });
    await kit.press('Enter', 'ArrowLeft');
    assert.equal(await kit.focused(), 'p 2026-12-25');
  });

  test('stops at min and max, and will not choose a day that is ruled out', async () => {
    await kit.mount(markup('value="2026-12-24" min="2026-12-20" max="2026-12-28"'));
    await page.$eval('#p', (picker) => { picker.isDateDisabled = (day) => day === '2026-12-25'; });
    await kit.press('Tab', 'Tab', 'Enter', 'ArrowRight', 'Enter');
    assert.equal(await get('#p', 'open'), true);
    assert.equal(await get('#p', 'value'), '2026-12-24');
    await kit.press('PageDown');
    assert.equal(await kit.focused(), 'p 2026-12-28');
    await kit.press('PageUp');
    assert.equal(await kit.focused(), 'p 2026-12-20');
  });

  test('a typed date is read, and a wrong or late one is explained', async () => {
    await kit.mount(markup('required max="2027-01-31"'));
    const type = async (text) => {
      await page.click('#p', { count: 3, offset: { x: 30, y: 20 } });
      await page.keyboard.type(text);
      await kit.press('Tab');
      return page.$eval('#p', ({ shadowRoot }) => shadowRoot.getElementById('error').textContent);
    };
    assert.equal(await type('31/2/2027'), 'Type the date as dd/mm/yyyy.');
    assert.match(await type('1/2/2027'), /or earlier/);
    assert.equal(await type('5/1/2027'), '');
    assert.deepEqual(await kit.formData(), { start: '2027-01-05' });
  });
});

describe('switch', () => {
  test('Space, Enter, a click and its label all flip it', async () => {
    await kit.mount('<form><doodle-switch id="s" name="alerts"></doodle-switch><label id="l" for="s">Alerts</label></form>');
    assert.deepEqual(await kit.formData(), {});
    await kit.press('Tab', 'Space');
    assert.deepEqual(await kit.formData(), { alerts: 'on' });
    const node = await kit.node('switch');
    assert.equal(node.name, 'Alerts');
    assert.equal(node.checked, true);
    await kit.press('Enter');
    assert.equal(await get('#s', 'checked'), false);
    await page.click('#s');
    await page.click('#l');
    await page.click('#l');
    assert.equal(await get('#s', 'checked'), true);
  });

  test('a required switch holds the form back until it is on', async () => {
    await kit.mount('<form><doodle-switch id="s" required></doodle-switch></form>');
    assert.equal(await page.$eval('form', (form) => form.checkValidity()), false);
    await page.click('#s');
    assert.equal(await page.$eval('form', (form) => form.checkValidity()), true);
  });
});

describe('every form field', () => {
  const markup = `<form><fieldset>
    <doodle-switch id="s" name="s" checked aria-label="S"></doodle-switch>
    <doodle-combobox id="c" name="c" value="a" aria-label="C"><option value="a">A</option><option value="b">B</option></doodle-combobox>
    <doodle-date-picker id="p" name="p" value="2026-12-24" aria-label="P"></doodle-date-picker>
  </fieldset></form>`;

  test('goes back to its first value on reset', async () => {
    await kit.mount(markup);
    await page.evaluate(() => {
      document.querySelector('#s').checked = false;
      document.querySelector('#c').value = 'b';
      document.querySelector('#p').value = '2027-01-01';
    });
    assert.deepEqual(await kit.formData(), { c: 'b', p: '2027-01-01' });
    await page.$eval('form', (form) => form.reset());
    assert.deepEqual(await kit.formData(), { s: 'on', c: 'a', p: '2026-12-24' });
  });

  test('follows a disabled fieldset, and comes back after it', async () => {
    await kit.mount(markup);
    await page.$eval('fieldset', (fieldset) => { fieldset.disabled = true; });
    assert.deepEqual(await kit.formData(), {});
    await page.click('#s');
    await kit.press('Tab');
    assert.ok(!(await kit.focused()));
    await page.$eval('fieldset', (fieldset) => { fieldset.disabled = false; });
    assert.deepEqual(await kit.formData(), { s: 'on', c: 'a', p: '2026-12-24' });
  });

  test('keeps a value that was set before the kit loaded', async () => {
    await page.goto(`${kit.origin}/tests/blank.html`);
    const value = await page.evaluate(async () => {
      const frame = document.createElement('iframe');
      document.body.append(frame);
      const inner = frame.contentDocument;
      inner.body.innerHTML = '<doodle-date-picker></doodle-date-picker>';
      const picker = inner.querySelector('doodle-date-picker');
      picker.value = '2026-12-24';
      const script = inner.createElement('script');
      script.type = 'module';
      script.src = `${location.origin}/doodle-kit.js`;
      inner.body.append(script);
      await frame.contentWindow.customElements.whenDefined('doodle-date-picker');
      return new Promise((resolve) => { setTimeout(() => resolve(picker.value), 50); });
    });
    assert.equal(value, '2026-12-24');
  });
});

describe('tooltip', () => {
  const markup = '<div style="padding: 100px"><button id="b" aria-describedby="other">Undo</button><p id="other">Other</p><doodle-tooltip id="tip" for="b">Takes it back</doodle-tooltip></div>';

  test('shows on focus, describes the button, and Escape hides it without moving focus', async () => {
    await kit.mount(markup);
    await kit.press('Tab');
    assert.equal(await get('#tip', 'open'), true);
    assert.equal((await kit.node('button')).description, 'Other Takes it back');
    await kit.press('Escape');
    assert.equal(await get('#tip', 'open'), false);
    assert.equal(await kit.focused(), 'b');
  });

  test('stays while the pointer is on the tooltip itself', async () => {
    await kit.mount(markup);
    await page.hover('#b');
    await page.waitForFunction(() => document.querySelector('#tip').open);
    await page.hover('#tip');
    await wait(300);
    assert.equal(await get('#tip', 'open'), true);
    await page.mouse.move(900, 700);
    await page.waitForFunction(() => !document.querySelector('#tip').open);
  });
});

describe('toast', () => {
  const show = (message, options) => page.evaluate(async ([text, extra]) => {
    const { toast } = await import('/doodle-kit.js');
    toast(text, extra);
  }, [message, options]);
  const count = () => page.evaluate(() => document.querySelector('doodle-toaster')?.shadowRoot.querySelectorAll('li').length ?? 0);

  test('is read out, never takes focus, and dismissing returns focus', async () => {
    await kit.mount('<button id="b">Save</button>');
    await page.focus('#b');
    await show('Saved <b>once</b>', { tone: 'done' });
    assert.equal(await kit.focused(), 'b');
    await page.waitForFunction(() => document.querySelector('doodle-toaster').shadowRoot.querySelector('[role=status]').textContent === 'Saved <b>once</b>');
    await kit.press('Tab', 'Enter');
    assert.equal(await count(), 0);
    assert.equal(await kit.focused(), 'b');
  });

  test('goes away by itself, but waits while it has focus', async () => {
    await kit.mount('<button id="b">Save</button>');
    await page.focus('#b');
    await show('Short', { duration: 300 });
    await kit.press('Tab');
    await wait(700);
    assert.equal(await count(), 1);
    await kit.press('Shift+Tab');
    await page.waitForFunction(() => !document.querySelector('doodle-toaster').shadowRoot.querySelector('li'));
  });

  test('a problem stays, and a toast behind a dialog waits for it to close', async () => {
    await kit.mount('<doodle-dialog><dialog id="d" aria-label="D"><p>Hi</p></dialog></doodle-dialog>');
    await page.$eval('#d', (dialog) => dialog.showModal());
    await show('Broken', { tone: 'problem' });
    assert.equal(await count(), 0);
    await kit.press('Escape');
    await page.waitForFunction(() => document.querySelector('doodle-toaster').shadowRoot.querySelector('li'));
  });
});

describe('lappy', () => {
  test('is hidden from screen readers until it has a label', async () => {
    await kit.mount('<doodle-lappy id="l" mood="nonsense"></doodle-lappy>');
    assert.equal(await get('#l', 'mood'), 'happy');
    assert.equal(await kit.node('image'), undefined);
    await page.$eval('#l', (lappy) => lappy.setAttribute('label', 'Lappy looks happy'));
    assert.equal((await kit.node('image')).name, 'Lappy looks happy');
  });

  test('a reaction goes back to the mood that was set', async () => {
    await kit.mount('<doodle-lappy id="l" mood="think"></doodle-lappy>');
    const face = () => page.$eval('#l', ({ shadowRoot }) => shadowRoot.querySelector('svg').className.baseVal);
    await page.$eval('#l', (lappy) => lappy.react('joy', { time: 50 }));
    assert.equal(await face(), 'joy');
    await wait(120);
    assert.equal(await face(), 'think');
  });
});
