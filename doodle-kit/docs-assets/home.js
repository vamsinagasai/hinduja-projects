import { toast } from '../doodle-kit.js';

const lappies = document.querySelectorAll('doodle-lappy');
const bubbles = document.querySelectorAll('[data-says]');
const byId = (id) => document.getElementById(id);

function react(mood, words, options) {
  lappies.forEach((lappy) => lappy.react(mood, options));
  bubbles.forEach((bubble) => { bubble.textContent = words; });
}

byId('awake').addEventListener('change', ({ target }) => {
  lappies.forEach((lappy) => { lappy.mood = target.checked ? 'happy' : 'sleep'; });
  react(target.checked ? 'boot' : 'sleep', target.checked ? 'Good morning.' : 'Good night.');
});

byId('mood').addEventListener('change', ({ target }) => {
  if (!target.value) return;
  react(target.value, 'If you say so.', { time: 6000 });
});

byId('day').addEventListener('change', ({ target }) => {
  if (!target.value) return;
  const weekday = new Date(target.value).toLocaleDateString('en', { weekday: 'long', timeZone: 'UTC' });
  react('think', `That is a ${weekday}.`);
});

byId('hello').addEventListener('close', () => react('wink', 'Welcome back. Your focus is where you left it.'));
document.querySelector('.parts doodle-tabs').addEventListener('tabchange', ({ detail }) => {
  const moods = { Morning: 'boot', Noon: 'code', Night: 'sleep' };
  react(moods[detail.name], `${detail.name} it is.`);
});

byId('save').addEventListener('click', () => {
  const button = byId('save');
  button.busy = true;
  react('code', 'Saving. Press it again, nothing will happen.', { time: 1800 });
  setTimeout(() => {
    button.busy = false;
    react('joy', 'Saved, once.', { jump: true });
  }, 1800);
});

byId('flower').addEventListener('click', () => react('love', 'Thank you.'));
byId('pat').addEventListener('click', () => react('love', 'Again, please.', { jump: true }));
byId('good').addEventListener('click', () => {
  toast('The tests passed.', { tone: 'done' });
  react('joy', 'Best sound in the world.', { jump: true });
});
byId('bad').addEventListener('click', () => {
  toast('The tests failed. This one stays until you dismiss it.', { tone: 'problem' });
  react('sad', 'We will fix it.');
});

// The keyboard list. Each check runs on keyup, after the component has acted.
let dialogClosedBy = '';
byId('hello').addEventListener('keydown', (event) => { dialogClosedBy = event.key; });
byId('hello').addEventListener('pointerdown', () => { dialogClosedBy = ''; });
byId('hello').addEventListener('close', () => { if (dialogClosedBy === 'Escape') finish('escape'); });

document.addEventListener('keydown', (event) => {
  const { id } = event.target;
  if (id === 'awake' && event.key === ' ') finish('space');
  if (id === 'mood' && event.key === 'Enter' && event.target.value) finish('combo');
  if (id === 'day' && event.target.open && ['PageDown', 'PageUp'].includes(event.key)) finish('month');
  if (event.key === 'End' && event.target.closest('.parts [role=tablist]')) finish('end');
});
document.addEventListener('keyup', (event) => {
  if (event.key === 'Tab' && event.target.id === 'flower') finish('tip');
});

function finish(name) {
  const task = document.querySelector(`[data-task=${name}]`);
  if (task.classList.contains('done')) return;
  task.classList.add('done');
  task.querySelector('[data-state]').textContent = ', done';
  const total = document.querySelectorAll('[data-task]').length;
  const done = document.querySelectorAll('[data-task].done').length;
  byId('count').textContent = done === total ? 'All done. No mouse needed.' : `${done} of ${total} done`;
  if (done === total) react('love', 'You did all of it!', { jump: true, time: 5000 });
}
