import { toast } from '../doodle-kit.js';

const byId = (id) => document.getElementById(id);

byId('busy-demo').addEventListener('click', ({ currentTarget: button }) => {
  button.busy = true;
  setTimeout(() => { button.busy = false; }, 2000);
});

byId('rename').addEventListener('close', ({ target: dialog }) => {
  const name = byId('new-name').value.trim();
  if (dialog.returnValue === 'save' && name) byId('rename-result').textContent = `The project is called ${name}.`;
  dialog.returnValue = '';
});

byId('start').isDateDisabled = (date) => [0, 6].includes(new Date(date).getUTCDay());

const messages = {
  done: 'Saved. Everything is where it should be.',
  info: 'There is a new version of this page.',
  problem: 'Could not save. Check your connection and try again.',
};
document.addEventListener('click', ({ target }) => {
  const tone = target.dataset?.toast;
  if (tone) toast(messages[tone], { tone });
});

byId('lappy-mood').addEventListener('change', ({ target }) => {
  if (target.value) byId('lappy-demo').mood = target.value;
});

// These forms only show validation. Enter would otherwise reload the page.
for (const form of document.querySelectorAll('.demo > form')) {
  form.addEventListener('submit', (event) => event.preventDefault());
}

// Marks the section being read in the side list.
const links = new Map([...document.querySelectorAll('.toc a')].map((link) => [link.hash.slice(1), link]));
const watcher = new IntersectionObserver((entries) => {
  const visible = entries.find((entry) => entry.isIntersecting);
  if (!visible) return;
  links.forEach((link, id) => {
    if (id === visible.target.id) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
}, { rootMargin: '-25% 0px -65% 0px' });
document.querySelectorAll('.component').forEach((section) => watcher.observe(section));
