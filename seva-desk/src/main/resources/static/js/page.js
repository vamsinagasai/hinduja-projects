import { mountBrand, setMood } from '../brand/brand.js';

mountBrand();

// After a form is sent, say what happened: move focus to the message and let Lappy show it too.
const notice = document.querySelector('[data-notice]');
if (notice) {
  notice.focus();
  const lappy = document.querySelector('.intro .lap');
  if (lappy) setMood(lappy, notice.classList.contains('good') ? 'joy' : 'sad', { back: lappy.dataset.mood, after: 4000, jump: notice.classList.contains('good') });
}

document.querySelector('[data-print]')?.addEventListener('click', () => window.print());
