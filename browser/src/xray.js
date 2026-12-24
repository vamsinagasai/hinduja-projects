import { addNote, answerFrom } from './page.js';

addNote('This is the full app. The networks run on your own device, and your pictures never leave it.');
answerFrom(new Worker(new URL('./xray-worker.js', import.meta.url), { type: 'module' }));
