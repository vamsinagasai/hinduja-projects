import { mountBrand } from '../brand.js';
import { $, h } from './dom.js';
import { dayNumber, longDay, month, rangeLabel, weekday } from './time.js';

/** The ticket, used in the confirmation and in the list of bookings. */
export function ticketCard(booking, ...actions) {
  return h('article', { class: 'ticket', 'aria-label': `Desk ${booking.desk}, ${longDay(booking.day)}` },
    h('div', { class: 'stub', 'aria-hidden': 'true' },
      h('span', {}, weekday(booking.day)),
      h('strong', {}, dayNumber(booking.day)),
      h('span', {}, month(booking.day))),
    h('div', { class: 'ticket-body' },
      h('h3', {}, `Desk ${booking.desk}, ${booking.space}`),
      h('p', {}, longDay(booking.day), h('br'), rangeLabel(booking.start_hour, booking.end_hour)),
      h('p', { class: 'code' }, h('span', { class: 'soft' }, 'Code '), h('strong', {}, booking.code)),
      ...actions));
}

export function showTicket(booking) {
  const dialog = $('#ticket-dialog');
  dialog.replaceChildren(
    h('div', { class: 'mascot', 'data-mascot': 'love' }),
    h('h2', { id: 'ticket-title', tabindex: '-1', autofocus: true }, `Desk ${booking.desk} is yours`),
    h('p', {}, 'Say the code at the door when you arrive.'),
    ticketCard(booking),
    h('div', { class: 'actions' },
      h('a', { class: 'btn dark', href: '#/bookings', onclick: () => dialog.close() }, 'See my bookings'),
      h('button', { type: 'button', class: 'btn', onclick: () => dialog.close() }, 'Done')),
  );
  mountBrand(dialog);
  dialog.showModal();
}
