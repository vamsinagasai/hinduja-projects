import { toast } from '../doodle-kit.js';
import { applyTheme, currentTheme, THEMES } from './themes.js';

// Theme and direction controls, on every page that has a place for them.
for (const place of document.querySelectorAll('[data-settings]')) {
  place.innerHTML = `
    <fieldset class="swatches"><legend>Theme</legend>
      ${Object.entries(THEMES).map(([name, tokens]) => `
        <label><input type="radio" name="theme" value="${name}">
          <span style="--a:${tokens['--dk-fill']};--b:${tokens['--dk-pop']}"></span>${name}</label>`).join('')}
    </fieldset>
    <div class="inline"><doodle-switch id="rtl"></doodle-switch><label for="rtl">Right to left</label></div>`;

  const { name } = currentTheme();
  for (const radio of place.querySelectorAll('input')) {
    radio.checked = radio.value === name;
    radio.addEventListener('change', () => {
      applyTheme(radio.value);
      document.dispatchEvent(new CustomEvent('themechange', { detail: radio.value }));
    });
  }
  place.querySelector('#rtl').addEventListener('change', (event) => {
    document.documentElement.dir = event.target.checked ? 'rtl' : 'ltr';
  });
}

for (const block of document.querySelectorAll('.code')) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy';
  button.textContent = 'Copy';
  button.setAttribute('aria-label', `Copy the code: ${block.dataset.name}`);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(block.querySelector('code').textContent);
      toast('Copied. Paste it anywhere.', { tone: 'done' });
    } catch {
      toast('Your browser blocked the copy. Select the code and copy it by hand.', { tone: 'problem' });
    }
  });
  block.append(button);
}
