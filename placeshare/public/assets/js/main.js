import { mountBrand } from '../brand.js';
import { askToSignIn, currentUser, signOut, startAccount } from './account.js';
import { showBookings } from './bookings.js';
import { refreshBooking, startBooking } from './booking.js';
import { $ } from './dom.js';

const currentView = () => (location.hash === '#/bookings' ? 'bookings' : 'book');

function showView() {
  const view = currentView();
  document.querySelectorAll('[data-view]').forEach((part) => { part.hidden = part.dataset.view !== view; });
  $('.bar a[href="#/bookings"]').setAttribute('aria-current', view === 'bookings' ? 'page' : 'false');
  document.title = view === 'bookings' ? 'Your bookings, PlaceShare' : 'PlaceShare: book a desk in a shared space';
}

const loadView = () => (currentView() === 'bookings' ? showBookings() : refreshBooking());

mountBrand($('.bar'));
$('#account-button').addEventListener('click', async () => {
  if (!currentUser()) {
    await askToSignIn('Use the account you made here, or create one.');
    return;
  }
  try {
    await signOut();
  } catch (error) {
    alert(error.message);
  }
});

// An unreachable server shows its message in the booking screen, with a retry button.
showView();
await startAccount(loadView).catch(() => {});
await startBooking();
if (currentView() === 'bookings') showBookings();

addEventListener('hashchange', () => {
  showView();
  scrollTo(0, 0);
  $(`[data-view=${currentView()}] h1`).focus({ preventScroll: true });
  loadView();
});
// The hash holds the current view, so the skip link must not change it.
$('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  $('#content').focus();
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && currentView() === 'book') refreshBooking();
});
