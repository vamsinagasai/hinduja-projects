import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { THEMES } from '../docs-assets/themes.js';
import { openKit } from './helpers.mjs';

const PAGES = ['index.html', 'components.html', 'themes.html', 'example.html'];
const axe = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

let kit;
let page;
before(async () => {
  kit = await openKit();
  page = kit.page;
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
});
after(() => kit.close());

async function scan(what) {
  const problems = await page.evaluate(async () => {
    const { violations } = await window.axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
    });
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`);
  });
  assert.deepEqual(problems, [], what);
}

for (const [name, tokens] of Object.entries(THEMES)) {
  test(`axe finds nothing on any page in the ${name} theme`, async () => {
    for (const file of PAGES) {
      await page.goto(`${kit.origin}/${file}`);
      await page.evaluate((theme) => localStorage.setItem('doodle-kit-theme', JSON.stringify(theme)), { name, tokens });
      await page.reload();
      assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dk-fill')), tokens['--dk-fill']);
      await page.evaluate(axe);
      await scan(file);

      // Panels, popups and errors are hidden until used, so open them too.
      const panels = await page.$$eval('doodle-tabs', (tabs) => Math.max(0, ...tabs.map((tab) => tab.children.length - 1)));
      for (let index = 1; index < panels; index += 1) {
        await page.$$eval('doodle-tabs', (tabs, position) => tabs.forEach((tab) => { tab.selected = position; }), index);
        await scan(`${file}, tab ${index}`);
      }
    }
    await page.click('#booking [type=submit]');
    await scan('form errors');
    await page.focus('#role');
    await kit.press('ArrowDown');
    await scan('open combobox');
    await kit.press('Enter');
    await page.$eval('#date', (picker) => picker.show());
    await scan('open calendar');
    await kit.press('Escape');
  });
}

test('no page scrolls sideways, from 320 pixels up or at 200% text', async () => {
  for (const file of PAGES) {
    await page.goto(`${kit.origin}/${file}`);
    for (const [width, size] of [[320, 100], [375, 100], [768, 100], [1360, 100], [1920, 100], [400, 200], [640, 200], [1280, 200]]) {
      await page.setViewport({ width, height: 800 });
      await page.evaluate((percent) => { document.documentElement.style.fontSize = `${percent}%`; }, size);
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(extra <= 0, `${file} at ${width} wide and ${size}% text is ${extra} too wide`);
    }
  }
  await page.setViewport({ width: 1000, height: 800 });
});

test('controls are at least 44 pixels in both directions', async () => {
  await page.goto(`${kit.origin}/example.html`);
  await page.setViewport({ width: 360, height: 800 });
  await page.$eval('#date', (picker) => picker.show());
  const small = await page.evaluate(() => {
    const found = [];
    const look = (root) => root.querySelectorAll('*').forEach((element) => {
      if (element.shadowRoot) look(element.shadowRoot);
      if (!element.matches('button, input:not([type=radio]), doodle-switch, td[data-date]')) return;
      const { width, height } = element.getBoundingClientRect();
      // The question mark is drawn small, with a larger area around it to press.
      if (width && !element.matches('.hint') && (width < 43.9 || height < 43.4)) found.push(`${element.localName} ${width}x${height}`);
    });
    look(document);
    return found;
  });
  assert.deepEqual(small, []);
  await page.setViewport({ width: 1000, height: 800 });
});

test('the keyboard list on the home page can be finished without a mouse', async () => {
  await page.goto(`${kit.origin}/index.html`);
  await page.focus('#awake');
  await kit.press('Space');
  await page.focus('#mood');
  await kit.press('ArrowDown', 'Enter');
  await page.focus('#day');
  await kit.press('Tab', 'Enter', 'PageDown', 'Escape');
  await page.focus('[commandfor=hello]');
  await kit.press('Enter', 'Escape', 'Tab', 'Tab', 'End');
  await page.focus('#save button');
  await kit.press('Tab', 'Tab');
  // The browser reports a closed dialog a moment later, so wait for the last tick.
  await page.waitForFunction(() => !document.querySelector('[data-task]:not(.done)'), { timeout: 5000 });
  assert.equal(await page.$eval('#count', (count) => count.textContent), 'All done. No mouse needed.');
});

test('the booking form can be filled, checked and booked with the keyboard', async () => {
  await page.goto(`${kit.origin}/example.html`);
  await page.focus('#who');
  await kit.press('Enter');
  assert.equal(await kit.focused(), 'who');
  assert.equal(await page.$eval('#who-error', (error) => error.textContent), 'Type your name.');

  await page.keyboard.type('Asha');
  await kit.press('Tab');
  await page.keyboard.type('front');
  await kit.press('ArrowDown', 'Enter', 'Tab', 'Tab', 'Enter');
  // The next open weekday is never more than three days on.
  for (let tries = 0; tries < 4 && await page.$eval('#date', (picker) => picker.open); tries += 1) {
    await kit.press('Enter');
    if (await page.$eval('#date', (picker) => picker.open)) await kit.press('ArrowRight');
  }
  await kit.press('Tab', 'Space');
  await page.focus('#booking [type=submit]');
  await kit.press('Enter');

  const summary = await page.$eval('#summary', (list) => list.innerText);
  assert.match(summary, /Asha/);
  assert.match(summary, /Front end developer/);
  assert.match(summary, /10:00/);
  await kit.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#booked').hidden);
  assert.equal(await kit.focused(), 'booked-title');
  assert.deepEqual(kit.problems, []);
});

test('the theme page catches a colour that is hard to read', async () => {
  await page.goto(`${kit.origin}/themes.html`);
  await page.$eval('[data-token="--dk-soft"]', (picker) => {
    picker.value = '#bbbbbb';
    picker.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.match(await page.$eval('#verdict', (verdict) => verdict.textContent), /^1 of 7/);
  assert.equal(await page.$eval('#judge', (lappy) => lappy.mood), 'sad');
  await page.click('#reset');
  assert.match(await page.$eval('#verdict', (verdict) => verdict.textContent), /^All 7/);
});
