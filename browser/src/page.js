// What every browser version shares: a worker that plays the server, and a note at the top of the page.

/** Sends the app's own api/... requests to the worker. Everything else goes to the network as usual. */
export function answerFrom(worker) {
  const waiting = new Map();
  let last = 0;
  let broken = '';
  const network = window.fetch.bind(window);

  worker.addEventListener('message', ({ data }) => {
    if (data.progress !== undefined) return showProgress(data.progress);
    if (data.ready) return showReady();
    if (data.broken) return fail(data.broken);
    if (!waiting.has(data.id)) return;
    const { resolve } = waiting.get(data.id);
    waiting.delete(data.id);
    resolve(new Response(data.body, { status: data.status, headers: data.headers }));
  });
  worker.addEventListener('error', () => fail('This browser could not start the app.'));

  function fail(reason) {
    broken = reason;
    note(`${reason} Try a newer browser, or look at the screenshots on the projects page.`);
    for (const { reject } of waiting.values()) reject(new TypeError(reason));
    waiting.clear();
  }

  window.fetch = async (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, document.baseURI);
    const base = new URL('api/', document.baseURI);
    // Pictures under api/ are ready-made files.
    if (!url.href.startsWith(base.href) || url.pathname.endsWith('.png')) return network(input, init);
    if (broken) throw new TypeError(broken);
    const { method = 'GET', headers = {}, body = null } = init;
    return new Promise((resolve, reject) => {
      waiting.set(++last, { resolve, reject });
      const path = `/api/${url.href.slice(base.href.length)}`;
      worker.postMessage({ id: last, method, path, headers: Object.fromEntries(new Headers(headers)), body });
    });
  };
}

let text;
let words = '';

/** A strip above the page that says what this is. `buttons` are [label, action] pairs. */
export function addNote(ready, buttons = []) {
  words = ready;
  const strip = document.createElement('aside');
  strip.className = 'runs-here';
  strip.setAttribute('aria-label', 'About this version');
  strip.innerHTML = '<div class="wrap"><p role="status"></p><span></span></div>';
  text = strip.querySelector('p');
  const actions = strip.querySelector('span');
  for (const [label, action] of buttons) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', action);
    actions.append(button);
  }
  const back = document.createElement('a');
  back.href = `/projects/#${document.documentElement.dataset.project}`;
  back.textContent = 'About this project';
  actions.append(back);
  const skip = document.querySelector('.skip');
  if (skip) skip.after(strip);
  else document.body.prepend(strip);
  note('Starting the app.');
}

const note = (message) => { text.textContent = message; };
const showReady = () => note(words);

let shown = -1;
function showProgress(part) {
  const percent = Math.floor(part * 10) * 10; // every tenth, so a screen reader is not flooded
  if (percent !== shown) note(`Starting the app. ${shown = percent}% downloaded.`);
}
