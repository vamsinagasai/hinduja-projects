import { checkTheme } from './contrast.js';
import { applyTheme, currentTheme, THEMES } from './themes.js';

const byId = (id) => document.getElementById(id);
const pickers = document.querySelectorAll('[data-token]');
const ratios = byId('ratios');
let lastPreset = currentTheme().name in THEMES ? currentTheme().name : 'Lavender';

function render() {
  const { tokens } = currentTheme();
  for (const picker of pickers) {
    picker.value = tokens[picker.dataset.token];
    picker.parentElement.querySelector('output').textContent = picker.value;
  }

  const results = checkTheme(tokens);
  ratios.replaceChildren(...results.map((pair) => {
    const row = document.createElement('li');
    row.classList.toggle('fails', !pair.passes);
    row.innerHTML = `<span class="sample" aria-hidden="true">${pair.need === 3 ? '<i></i>' : 'Aa'}</span><span></span><strong></strong><span class="verdict"></span>`;
    const [sample, label, ratio, verdict] = row.children;
    sample.style.color = tokens[pair.front];
    sample.style.background = tokens[pair.back];
    label.textContent = pair.label;
    ratio.textContent = `${pair.ratio.toFixed(2)} to 1`;
    verdict.textContent = pair.passes ? 'Pass' : `Needs ${pair.need}`;
    return row;
  }));

  const failed = results.filter((pair) => !pair.passes).length;
  byId('judge').mood = failed ? 'sad' : 'happy';
  byId('verdict').textContent = failed
    ? `${failed} of ${results.length} pairs are too hard to read.`
    : `All ${results.length} pairs are easy to read.`;

  const lines = Object.entries(tokens).map(([token, value]) => `  ${token}: ${value};`);
  document.querySelector('.code code').textContent = `:root {\n${lines.join('\n')}\n}`;
}

for (const picker of pickers) {
  picker.addEventListener('input', () => {
    applyTheme('Custom', { ...currentTheme().tokens, [picker.dataset.token]: picker.value });
    document.querySelectorAll('[name=theme]').forEach((radio) => { radio.checked = false; });
    render();
  });
}
document.addEventListener('themechange', ({ detail }) => {
  lastPreset = detail;
  render();
});
byId('reset').addEventListener('click', () => {
  applyTheme(lastPreset);
  document.querySelector(`[name=theme][value=${lastPreset}]`).checked = true;
  render();
});
byId('check').addEventListener('click', () => byId('sample-list').checkValidity());

render();
