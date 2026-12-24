import { askToSignIn, currentUser, forgetUser } from './account.js';
import { request } from './api.js';
import { $, h } from './dom.js';
import { createLappy } from './lappy.js';
import { ticketCard } from './ticket.js';
import { longDay, rangeLabel } from './time.js';

const root = $('#bookings');
const lappy = createLappy($('#bookings-lappy'));
let latest = 0;

const bookLink = () => h('a', { class: 'btn dark', href: '#/' }, 'Find a desk');

/** Loads and shows the list. `news` replaces what Lappy would normally say. */
export async function showBookings(news) {
  const turn = ++latest;
  if (!currentUser()) {
    lappy.say('Sign in and I will show you your desks.', 'think');
    root.replaceChildren(h('button', { type: 'button', class: 'btn dark', onclick: () => askToSignIn('Then you can see and cancel your bookings.') }, 'Sign in'));
    return;
  }

  root.setAttribute('aria-busy', 'true');
  if (!news) lappy.say('Looking for your tickets.', 'boot');
  try {
    const { upcoming, earlier } = await request('GET', '/bookings');
    if (turn !== latest) return;
    render(upcoming, earlier);
    if (news) lappy.say(news.text, news.mood);
    else if (upcoming.length) lappy.say(upcoming.length === 1 ? 'You have one desk booked.' : `You have ${upcoming.length} desks booked.`, 'happy');
    else lappy.say('Nothing booked, so I am taking a nap.', 'sleep');
  } catch (error) {
    if (turn !== latest) return;
    if (error.status === 401) {
      forgetUser();
      return;
    }
    lappy.say(error.message, 'sad');
    root.replaceChildren(h('button', { type: 'button', class: 'btn', onclick: () => showBookings() }, 'Try again'));
  } finally {
    if (turn === latest) root.removeAttribute('aria-busy');
  }
}

function render(upcoming, earlier) {
  root.replaceChildren(
    upcoming.length
      ? h('div', { class: 'tickets' }, upcoming.map((booking) => ticketCard(booking,
        booking.can_cancel
          ? h('button', { type: 'button', class: 'link', 'aria-label': `Cancel desk ${booking.desk}, ${longDay(booking.day)}`, onclick: () => confirmCancel(booking) }, 'Cancel booking')
          : h('p', { class: 'soft' }, 'Started, enjoy your desk'))))
      : bookLink(),
  );
  if (earlier.length) {
    root.append(
      h('h2', {}, 'Earlier and cancelled'),
      h('ul', { class: 'earlier' }, earlier.map((booking) => h('li', {},
        h('strong', {}, `Desk ${booking.desk}, ${booking.space}`),
        h('span', {}, `${longDay(booking.day)}, ${rangeLabel(booking.start_hour, booking.end_hour)}`),
        h('span', { class: `tag${booking.cancelled ? ' cancelled' : ''}` }, booking.cancelled ? 'Cancelled' : 'Over')))),
    );
  }
}

function confirmCancel(booking) {
  const dialog = $('#cancel-dialog');
  const problem = h('p', { class: 'form-error', role: 'alert' });
  const confirm = h('button', { type: 'button', class: 'btn dark', onclick: cancel }, 'Cancel booking');

  async function cancel() {
    confirm.disabled = true;
    try {
      await request('DELETE', `/bookings/${booking.id}`);
      dialog.close();
      await showBookings({ text: `Cancelled. Desk ${booking.desk} is free for somebody else now.`, mood: 'sad' });
      // The button that opened the dialog is gone, so put the keyboard back at the top.
      $('h1', $('#bookings-lappy').parentElement).focus();
    } catch (error) {
      if (error.status === 401) {
        dialog.close();
        forgetUser();
        return;
      }
      problem.textContent = error.message;
      confirm.disabled = false;
    }
  }

  dialog.replaceChildren(
    h('h2', { id: 'cancel-title' }, `Cancel desk ${booking.desk}?`),
    h('p', {}, `${booking.space}, ${longDay(booking.day)}, ${rangeLabel(booking.start_hour, booking.end_hour)}. Somebody else can book it right away.`),
    problem,
    h('div', { class: 'actions' }, confirm, h('button', { type: 'button', class: 'btn', autofocus: true, onclick: () => dialog.close() }, 'Keep it')),
  );
  dialog.showModal();
}
