import { addNote, answerFrom } from './page.js';

const worker = new Worker(new URL('./placeshare-worker.js', import.meta.url), { type: 'module' });
addNote('This is the full app. Its PHP and database run inside your browser, so bookings stay on this device.', [
  ['Start again', () => {
    worker.addEventListener('message', ({ data }) => { if (data.cleared) location.reload(); });
    worker.postMessage({ clear: true });
  }],
]);
answerFrom(worker);
