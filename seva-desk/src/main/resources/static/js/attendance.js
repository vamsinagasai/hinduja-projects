import { setMood } from '../brand/brand.js';

const REFRESH_MS = 4000;
const page = document.getElementById('attendance');
const lists = document.getElementById('lists');
const count = document.getElementById('count');
const trouble = document.getElementById('trouble');
const form = document.getElementById('check-in');
const closeButton = document.getElementById('close');
const csrf = document.querySelector('meta[name=csrf]').content;
let shown = '';
// Every answer gets a number, so a slow refresh can never put an older list back on the screen.
let asked = 0;
let latest = 0;

class Problem extends Error {}

async function call(path, options = {}) {
  const response = await fetch(page.dataset.url + path, {
    ...options,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
  });
  const body = await response.json();
  if (!response.ok) throw new Problem(body.detail || 'That did not work. Please try again.');
  return body;
}

function messageOf(error) {
  return error instanceof Problem ? error.message : 'We cannot reach the desk. Check your connection.';
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function personRow(person, done) {
  const row = element('li', person.arrived ? 'here' : '');
  row.append(element('b', '', person.name));
  if (person.line) row.append(element('span', 'soft', `Number ${person.line} in line`));
  else if (!person.arrived) row.append(element('span', 'soft', done ? 'Did not come' : 'Not here yet'));
  else {
    row.append(element('span', '', `Came at ${person.arrived}`));
    if (!done) {
      const undo = element('button', 'quiet', 'Undo');
      undo.type = 'button';
      undo.dataset.undo = person.signupId;
      undo.setAttribute('aria-label', `Undo check-in for ${person.name}`);
      row.append(undo);
    }
  }
  return row;
}

function shiftBlock(shift, done) {
  const block = element('section', 'card group');
  const head = element('div', 'group-head');
  head.append(element('h3', '', shift.task), element('p', 'soft', shift.when));
  const people = element('ul');
  people.append(...shift.people.map((person) => personRow(person, done)));
  block.append(head, shift.people.length ? people : element('p', 'nobody soft', 'Nobody has joined this shift yet.'));
  return block;
}

function show(list, number) {
  if (number < latest) return;
  latest = number;
  trouble.hidden = true;
  const next = JSON.stringify(list);
  if (next === shown) return;
  shown = next;

  const focused = document.activeElement?.dataset.undo;
  lists.replaceChildren(...list.shifts.map((shift) => shiftBlock(shift, list.done)));
  if (focused) (lists.querySelector(`[data-undo="${focused}"]`) ?? document.getElementById('code'))?.focus();
  count.hidden = false;
  count.textContent = `${list.checkedIn} of ${list.expected} checked in`;
  if (closeButton) {
    closeButton.disabled = !list.canClose;
    document.getElementById('close-wait').hidden = list.canClose;
  }
}

async function refresh() {
  if (document.hidden) return;
  const number = ++asked;
  try {
    show(await call('/attendance'), number);
  } catch (error) {
    if (!shown) lists.replaceChildren();
    trouble.textContent = `${messageOf(error)} Trying again.`;
    trouble.hidden = false;
  }
}

form?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = document.getElementById('code');
  const answer = document.getElementById('answer');
  const lappy = form.querySelector('.lap');
  const button = form.querySelector('button');
  const number = ++asked;
  button.disabled = true;
  try {
    const { name, list } = await call('/check-ins', { method: 'POST', body: JSON.stringify({ code: input.value }) });
    show(list, number);
    answer.textContent = `${name} is checked in.`;
    answer.className = 'good';
    input.value = '';
    setMood(lappy, 'joy', { back: 'happy', jump: true });
  } catch (error) {
    answer.textContent = messageOf(error);
    answer.className = 'bad';
    input.select();
    setMood(lappy, 'sad', { back: 'happy' });
  } finally {
    button.disabled = false;
    input.focus();
  }
});

lists.addEventListener('click', async (event) => {
  const id = event.target.closest('[data-undo]')?.dataset.undo;
  if (!id) return;
  const number = ++asked;
  try {
    show(await call(`/check-ins/${id}`, { method: 'DELETE' }), number);
  } catch (error) {
    trouble.textContent = messageOf(error);
    trouble.hidden = false;
  }
});

document.addEventListener('visibilitychange', refresh);
setInterval(refresh, REFRESH_MS);
refresh();
