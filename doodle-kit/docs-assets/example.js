import { toast } from '../doodle-kit.js';

const byId = (id) => document.getElementById(id);
const form = byId('booking');
const helper = byId('helper');
const date = byId('date');

const isoIn = (days) => {
  const day = new Date();
  day.setDate(day.getDate() + days);
  return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
};
date.min = isoIn(1);
date.max = isoIn(60);
date.isDateDisabled = (iso) => [0, 6].includes(new Date(iso).getUTCDay());

function say(mood, words, options) {
  helper.react(mood, options);
  byId('says').textContent = words;
}

// The kit fields show their own errors. These two are native inputs.
function showNativeErrors() {
  const nameMissing = !form.who.value.trim();
  form.who.setCustomValidity(nameMissing ? 'Type your name.' : '');
  form.who.setAttribute('aria-invalid', nameMissing);
  byId('who-error').textContent = form.who.validationMessage;
  byId('time-error').textContent = form.time.value ? '' : 'Choose a time.';
}

const fullDate = (iso) => new Date(iso).toLocaleDateString('en-IN', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  showNativeErrors();
  const wrong = [...form.elements].filter((field) => field.localName !== 'fieldset' && field.willValidate && !field.checkValidity());
  if (wrong.length) {
    wrong[0].focus();
    say('sad', 'Something is missing. I put you at the first one.');
    return;
  }

  const answers = new FormData(form);
  const rows = {
    Name: answers.get('who').trim(),
    Role: answers.get('role'),
    Date: fullDate(answers.get('date')),
    Time: answers.get('time'),
    Reminder: answers.get('reminder') === 'yes' ? 'The day before' : 'None',
  };
  byId('summary').replaceChildren(...Object.entries(rows).flatMap(([term, value]) => {
    const name = document.createElement('dt');
    const detail = document.createElement('dd');
    name.textContent = term;
    detail.textContent = value;
    return [name, detail];
  }));
  byId('booked-text').textContent = `${rows.Name}, see you on ${rows.Date} at ${rows.Time}.`;
  say('think', 'Read it once more.', { time: 8000 });
  byId('confirm').showModal();
});

form.addEventListener('change', ({ target }) => {
  if (target === form.who && byId('who-error').textContent) showNativeErrors();
  if (target.name === 'time') byId('time-error').textContent = '';
  if (target.id === 'role' && target.value) say('wow', 'Nice choice.');
  if (target.id === 'date' && target.validity.valid && target.value) say('joy', 'That day works.');
  if (target.id === 'remind') say(target.checked ? 'happy' : 'sleep', target.checked ? 'I will remind you.' : 'Then set your own alarm.');
});

form.addEventListener('reset', () => {
  form.who.setCustomValidity('');
  form.who.removeAttribute('aria-invalid');
  byId('who-error').textContent = '';
  byId('time-error').textContent = '';
  say('boot', 'A clean page.');
});

// Stands in for a server, which would take a moment to answer.
byId('book').addEventListener('click', async ({ currentTarget: button }) => {
  button.busy = true;
  await new Promise((resolve) => { setTimeout(resolve, 1200); });
  button.busy = false;
  if (!byId('confirm').open) return;
  toast('Interview booked.', { tone: 'done' });
  byId('confirm').close();
  form.hidden = true;
  byId('booked').hidden = false;
  byId('booked-title').focus();
  helper.mood = 'love';
  say('love', 'Good luck. You will be great.', { jump: true });
});

byId('again').addEventListener('click', () => {
  helper.mood = 'happy';
  form.reset();
  byId('booked').hidden = true;
  form.hidden = false;
  form.who.focus();
});
