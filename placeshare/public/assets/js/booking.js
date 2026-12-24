import { askToSignIn, currentUser, forgetUser } from './account.js';
import { request } from './api.js';
import { $, drawing, h, radioCard } from './dom.js';
import { createLappy } from './lappy.js';
import { buildingDrawing, deskDrawing, roomDrawing } from './rooms.js';
import { showTicket } from './ticket.js';
import { dayNumber, hourLabel, hoursLabel, longDay, month, rangeLabel, rangesLabel, weekday } from './time.js';

const PLAN = { width: 720, height: 520 };
const STATE_TEXT = { free: 'free', taken: 'taken', yours: 'yours' };

const plan = $('#plan');
const choice = $('#choice');
const [startSelect, endSelect] = [$('#start'), $('#end')];
const lappy = createLappy($('#panel-lappy'));

const state = {
  days: [],
  spaces: [],
  space: null,
  day: '',
  start: 10,
  end: 12,
  firstHour: 0,
  held: new Map(), // desk id -> Map of hour -> 'yours' or 'taken'
  loaded: false, // false while the plan on screen has no fresh desks yet
  desk: null,
  saving: false,
};
let latest = 0;

// What the plan says

const openHours = () => Array.from({ length: state.space.closes - state.space.opens }, (_, i) => state.space.opens + i);
const startHours = () => openHours().filter((hour) => hour >= state.firstHour);
const isOver = () => state.loaded && startHours().length === 0;
const heldBy = (desk, hour) => state.held.get(desk.id)?.get(hour);

function deskState(desk) {
  const found = openHours().filter((hour) => hour >= state.start && hour < state.end).map((hour) => heldBy(desk, hour));
  if (found.includes('yours')) return 'yours';
  return found.includes('taken') ? 'taken' : 'free';
}

// Loading

export async function startBooking() {
  $('#legend').replaceChildren(...['free', 'taken', 'yours'].map((name) =>
    h('li', {}, drawing(deskDrawing(name)), STATE_TEXT[name][0].toUpperCase() + STATE_TEXT[name].slice(1))));
  await loadSpaces();
}

async function loadSpaces() {
  lappy.say('Opening the doors.', 'boot');
  plan.replaceChildren(h('p', { class: 'plan-note' }, 'Loading the floor plan'));
  try {
    const { days, spaces } = await request('GET', '/spaces');
    Object.assign(state, { days, spaces, space: spaces[0], day: days[0] });
  } catch (error) {
    showPlanError(error, async () => {
      await loadSpaces();
      await refreshBooking();
    });
    return;
  }
  drawSpaces();
  drawDays();
  await loadPlan();
  // Late in the evening there is nothing left today, so start with tomorrow.
  if (isOver()) {
    state.day = state.days[1];
    drawDays();
    await loadPlan();
  }
}

/** Gets the newest plan for the chosen space and day, and keeps the chosen desk. */
export async function refreshBooking() {
  if (state.space) await loadPlan();
}

async function loadPlan() {
  const turn = ++latest;
  if (plan.dataset.space !== state.space.slug || !plan.querySelector('.desk')) drawRoom();
  plan.setAttribute('aria-busy', 'true');
  try {
    const { first_hour: firstHour, held } = await request('GET', `/spaces/${state.space.slug}/plan?day=${state.day}`);
    if (turn !== latest) return; // A newer choice is already on its way.
    state.firstHour = firstHour;
    state.held = new Map();
    for (const { desk_id: id, hour, yours } of held) {
      if (!state.held.has(id)) state.held.set(id, new Map());
      state.held.get(id).set(hour, yours ? 'yours' : 'taken');
    }
    state.loaded = true;
    drawTimes();
    update();
  } catch (error) {
    if (turn !== latest) return;
    // The page stayed open past midnight and this day is gone: get the new list.
    if (error.status === 422) await loadSpaces();
    else showPlanError(error, loadPlan);
  } finally {
    if (turn === latest) plan.removeAttribute('aria-busy');
  }
}

function showPlanError(error, retry) {
  state.loaded = false;
  plan.replaceChildren(h('div', { class: 'plan-note' },
    h('p', {}, 'The floor plan did not load.'),
    h('button', { type: 'button', class: 'btn', onclick: retry }, 'Try again')));
  choice.replaceChildren();
  lappy.say(error.message, 'sad');
}

// Drawing the choices

function drawSpaces() {
  $('#spaces').replaceChildren(...state.spaces.map((space) => radioCard(
    {
      group: 'space', value: space.slug, checked: space === state.space, className: 'space',
      label: `${space.name}, ${space.about.toLowerCase()}, open ${rangeLabel(space.opens, space.closes)}`,
      onpick: () => pick({ space, desk: null }),
    },
    drawing(buildingDrawing(space.slug)),
    h('span', {}, h('strong', {}, space.name), h('span', {}, space.about), h('span', {}, rangeLabel(space.opens, space.closes))),
  )));
}

function drawDays() {
  $('#days').replaceChildren(...state.days.map((day) => radioCard(
    { group: 'day', value: day, checked: day === state.day, className: 'day', label: longDay(day), onpick: () => pick({ day }) },
    h('span', {}, weekday(day)), h('strong', {}, dayNumber(day)), h('span', {}, month(day)),
  )));
}

function drawTimes() {
  const starts = startHours();
  for (const select of [startSelect, endSelect]) select.disabled = isOver();
  if (isOver()) {
    startSelect.replaceChildren();
    endSelect.replaceChildren();
    return;
  }
  const length = Math.max(1, state.end - state.start);
  if (!starts.includes(state.start)) state.start = state.start < starts[0] ? starts[0] : starts.at(-1);
  if (state.end <= state.start || state.end > state.space.closes) state.end = Math.min(state.start + length, state.space.closes);
  const option = (hour, picked) => h('option', { value: String(hour), selected: hour === picked }, hourLabel(hour));
  startSelect.replaceChildren(...starts.map((hour) => option(hour, state.start)));
  endSelect.replaceChildren(...starts.filter((hour) => hour >= state.start).map((hour) => option(hour + 1, state.end)));
}

function pick(change) {
  Object.assign(state, change, { loaded: false });
  loadPlan();
}

function pickTime() {
  const length = state.end - state.start;
  const start = Number(startSelect.value);
  // Moving the start keeps the length; the end list then shows what fits.
  const end = start === state.start ? Number(endSelect.value) : Math.min(start + length, state.space.closes);
  Object.assign(state, { start, end });
  drawTimes();
  update();
}
startSelect.addEventListener('change', pickTime);
endSelect.addEventListener('change', pickTime);

// Drawing the plan

function drawRoom() {
  plan.dataset.space = state.space.slug;
  plan.replaceChildren(
    drawing(roomDrawing(state.space.slug)),
    h('div', { role: 'group', 'aria-label': `Desks at ${state.space.name}` }, state.space.desks.map((desk) => {
      const button = h('button', { type: 'button', class: 'desk', 'data-id': String(desk.id), 'aria-label': `Desk ${desk.label}`, disabled: true, onclick: () => pickDesk(desk) });
      button.style.left = `${(desk.x / PLAN.width) * 100}%`;
      button.style.top = `${(desk.y / PLAN.height) * 100}%`;
      return button;
    })),
  );
}

function paintDesks() {
  for (const desk of state.space.desks) {
    const button = $(`[data-id="${desk.id}"]`, plan);
    const now = deskState(desk);
    if (button.dataset.state !== now) {
      button.dataset.state = now;
      button.replaceChildren(drawing(deskDrawing(now, desk.id)), h('span', {}, desk.label));
    }
    button.disabled = isOver();
    button.setAttribute('aria-pressed', String(desk === state.desk));
    button.setAttribute('aria-label', `Desk ${desk.label}, ${desk.perk}, ${STATE_TEXT[now]}`);
  }
}

function pickDesk(desk) {
  state.desk = desk;
  update();
  if (matchMedia('(max-width: 900px)').matches) {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('.panel').scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }
}

// The panel next to the plan

/** Repaints the desks and the panel. `news` replaces what Lappy would normally say. */
function update(news) {
  paintDesks();
  const [text, mood] = news ?? comment();
  lappy.say(text, mood);
  if (isOver()) choice.replaceChildren();
  else if (state.desk) choice.replaceChildren(...deskDetails(state.desk));
  else choice.replaceChildren(...overview());
}

function comment() {
  if (isOver()) return [`${state.space.name} is closed for today. Pick another day.`, 'sleep'];
  const { desk } = state;
  if (!desk) return ['Hi, I am Lappy. Choose a free desk on the plan.', 'happy'];
  const now = deskState(desk);
  if (now === 'free') return [`Desk ${desk.label} is free. Nice pick.`, 'wink'];
  const hours = openHours().filter((hour) => heldBy(desk, hour) === now);
  if (now === 'yours') return [`Desk ${desk.label} is yours from ${rangesLabel(hours)}.`, 'joy'];
  return [`Somebody has desk ${desk.label} from ${rangesLabel(hours)}.`, 'wow'];
}

function overview() {
  const free = state.space.desks.filter((desk) => deskState(desk) === 'free');
  const when = `${longDay(state.day)}, ${rangeLabel(state.start, state.end)}`;
  if (!free.length) {
    return [h('h2', {}, 'No desk is free'), h('p', {}, `${when}. Try a shorter time or another space.`)];
  }
  return [
    h('h2', {}, `${free.length} of ${state.space.desks.length} desks are free`),
    h('p', {}, when),
    h('button', { type: 'button', class: 'btn', onclick: () => pickDesk(free[Math.floor(Math.random() * free.length)]) }, 'Pick one for me'),
  ];
}

function deskDetails(desk) {
  const now = deskState(desk);
  const details = [
    h('h2', {}, `Desk ${desk.label}`),
    h('p', {}, `${desk.perk[0].toUpperCase()}${desk.perk.slice(1)}, ${state.space.name}`),
    hourStrip(desk),
    h('p', { class: 'when' }, h('strong', {}, longDay(state.day)), h('br'), `${rangeLabel(state.start, state.end)}, ${hoursLabel(state.end - state.start)}`),
  ];
  if (now === 'free') {
    details.push(h('button', { type: 'button', class: 'btn dark', id: 'book', disabled: state.saving, onclick: book }, state.saving ? 'Booking' : `Book desk ${desk.label}`));
  } else if (now === 'yours') {
    details.push(h('a', { class: 'btn', href: '#/bookings' }, 'See my bookings'));
  } else {
    const freeHours = startHours().filter((hour) => !heldBy(desk, hour));
    details.push(h('p', {}, freeHours.length ? `Still free ${rangesLabel(freeHours)}.` : 'It has no free hours left on this day.'));
  }
  return details;
}

/** One cell per opening hour, so the whole day of a desk is visible at once. */
function hourStrip(desk) {
  const hours = openHours();
  const taken = hours.filter((hour) => heldBy(desk, hour));
  const label = taken.length ? `Booked ${rangesLabel(taken)}` : 'No bookings on this day';
  return h('div', { class: 'strip', role: 'img', 'aria-label': label },
    h('div', { class: 'cells' }, hours.map((hour) => {
      const picked = hour >= state.start && hour < state.end;
      const past = hour < state.firstHour;
      return h('span', { class: `${heldBy(desk, hour) ?? (past ? 'past' : 'free')}${picked ? ' picked' : ''}` });
    })),
    h('div', { class: 'ends' }, h('span', {}, hourLabel(state.space.opens)), h('span', {}, hourLabel(state.space.closes))));
}

// Booking

async function book() {
  const { desk, space, day, start, end } = state;
  if (!currentUser()) {
    const reason = `To book desk ${desk.label} at ${space.name}, ${longDay(day)}, ${rangeLabel(start, end)}.`;
    if (!await askToSignIn(reason, 'up')) return;
  }

  state.saving = true;
  update([`Asking for desk ${desk.label}.`, 'code']);
  try {
    const { booking } = await request('POST', '/bookings', { desk_id: desk.id, day, start_hour: start, end_hour: end });
    state.saving = false;
    state.desk = null;
    showTicket(booking);
    await loadPlan();
  } catch (error) {
    state.saving = false;
    if (error.status === 401) {
      // The session ended on the server. Sign in again and carry on.
      forgetUser();
      update();
      await book();
      return;
    }
    // Show what changed on the plan first, then say why.
    if (error.status === 409 || error.status === 422) await loadPlan();
    if (state.loaded) update([error.message, 'sad']);
  }
}
