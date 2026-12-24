// Shared by knee-xray and chest-xray: choosing a picture, asking the server and showing the heatmap.
// Each project passes in the two things that differ: how to show a result and how to show the scores.
// Edit in brand/, then run: python3 scripts/sync_brand.py
import { mountBrand, setMood } from './brand.js';

const MAX_BYTES = 8 * 1024 * 1024;
const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const RAMP = [[91, 75, 224], [255, 127, 181], [255, 224, 138]];
const find = (name) => document.querySelector(`[data-${name}]`);

/**
 * showResult(result, drawnAs) fills in the project's own part and returns { title, line, mood, words }.
 * showScores(report) fills in the test results.
 * opensWith(drawing) picks which drawing is read when the page opens.
 */
export function startXray({ showResult, showScores, opensWith = () => true }) {
  mountBrand();
  const lappy = find('mascot').firstElementChild;
  const panel = find('result');
  const picture = find('picture');
  const heat = find('heat');
  const strength = find('strength');
  let latest = 0;
  let objectUrl = '';

  async function read({ url, blob, drawnAs, name }) {
    const turn = ++latest;
    const stale = () => turn !== latest;
    picture.src = url;
    picture.alt = name;
    picture.hidden = false;
    find('empty').hidden = true;
    clearHeat();
    find('problem').hidden = true;
    panel.setAttribute('aria-busy', 'true');
    say('Looking at it', 'This takes a moment.');
    setMood(lappy, 'think');
    try {
      const body = blob ?? await fetchOk(url).then((response) => response.blob());
      const result = await fetchOk('api/read', { method: 'POST', body }).then((response) => response.json());
      if (stale()) return;
      const { title, line, mood, words } = showResult(result, drawnAs);
      say(title, line);
      find('words').replaceChildren(...words.map((text) => make('p', text)));
      find('strange').hidden = result.familiar;
      find('own').hidden = drawnAs !== undefined;
      find('answer').hidden = false;
      paint(heat, result.heatmap);
      setMood(lappy, mood);
    } catch (error) {
      if (!stale()) fail(error.message);
    } finally {
      if (!stale()) panel.removeAttribute('aria-busy');
    }
  }

  function say(title, line) {
    find('title').textContent = title;
    find('line').textContent = line;
  }

  function clearHeat() {
    heat.getContext('2d').clearRect(0, 0, heat.width, heat.height);
  }

  function fail(message) {
    clearHeat();
    picture.hidden = true;
    find('empty').hidden = false;
    say('That did not work', 'Nothing was read.');
    find('problem').textContent = message;
    find('problem').hidden = false;
    find('answer').hidden = true;
    setMood(lappy, 'sad');
  }

  function choose(button) {
    find('tray').querySelectorAll('button').forEach((other) => other.setAttribute('aria-pressed', other === button));
  }

  function readDrawing({ number, drawn_as: drawnAs }, button) {
    choose(button);
    return read({ url: `api/drawings/${number}.png`, drawnAs, name: 'A drawn X-ray' });
  }

  function readFile(file) {
    if (!file) return;
    choose(null);
    if (!TYPES.includes(file.type) || file.size > MAX_BYTES) {
      latest += 1; // drop the answer to anything still being read
      panel.removeAttribute('aria-busy');
      fail(file.size > MAX_BYTES ? 'That file is over 8 MB. Try a smaller copy.' : 'Please choose a PNG, JPEG or WebP picture.');
      return;
    }
    URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    read({ url: objectUrl, blob: file, name: 'Your picture' });
  }

  async function fillTray() {
    const drawings = await fetchOk('api/drawings?count=10').then((response) => response.json());
    const buttons = drawings.map((drawing, index) => {
      const button = make('button');
      const image = make('img');
      image.src = `api/drawings/${drawing.number}.png`;
      image.alt = `Drawn X-ray ${index + 1}`;
      button.type = 'button';
      button.setAttribute('aria-pressed', 'false');
      button.append(image);
      button.addEventListener('click', () => readDrawing(drawing, button));
      return button;
    });
    find('tray').replaceChildren(...buttons.map((button) => {
      const item = make('li');
      item.append(button);
      return item;
    }));
    const first = Math.max(0, drawings.findIndex(opensWith));
    return readDrawing(drawings[first], buttons[first]);
  }

  find('new').addEventListener('click', async () => {
    try {
      const number = 1000 + Math.floor(Math.random() * 900000);
      const [drawing] = await fetchOk(`api/drawings?start=${number}&count=1`).then((response) => response.json());
      await readDrawing(drawing, null);
    } catch (error) {
      fail(error.message);
    }
  });

  find('file').addEventListener('change', (event) => {
    readFile(event.target.files[0]);
    event.target.value = ''; // so choosing the same file again still counts as a change
  });

  const stage = find('stage');
  // Dropping a file anywhere else would make the browser leave the page to open it.
  ['dragover', 'drop'].forEach((type) => window.addEventListener(type, (event) => event.preventDefault()));
  stage.addEventListener('dragover', () => stage.classList.add('over'));
  stage.addEventListener('dragleave', () => stage.classList.remove('over'));
  stage.addEventListener('drop', (event) => {
    stage.classList.remove('over');
    readFile(event.dataTransfer.files[0]);
  });

  strength.addEventListener('input', fade);
  function fade() {
    heat.style.opacity = strength.value / 100;
    find('percent').textContent = `${strength.value}%`;
  }

  fade();
  fillTray().catch((error) => fail(error.message));
  fetchOk('api/metrics').then((response) => response.json()).then((report) => {
    // Someone who retrains on their own X-rays must not be told the model only knows drawings.
    document.querySelectorAll('[data-if-trained-on]').forEach((element) => {
      element.hidden = element.dataset.ifTrainedOn !== report.trained_on;
    });
    showScores(report);
  }).catch(() => { find('scores').textContent = 'The test results could not be loaded.'; });
}

async function fetchOk(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error('The server did not answer. Is it still running?');
  }
  if (response.ok) return response;
  const reply = await response.json().catch(() => ({}));
  throw new Error(typeof reply.detail === 'string' ? reply.detail : 'The server could not do that.');
}

/** Colour a grid of values from 0 to 1. Low values stay see-through so the X-ray shows. */
function paint(canvas, grid) {
  canvas.width = grid[0].length;
  canvas.height = grid.length;
  const context = canvas.getContext('2d');
  const image = context.createImageData(canvas.width, canvas.height);
  grid.flat().forEach((value, index) => {
    const place = value * (RAMP.length - 1);
    const from = RAMP[Math.floor(place)];
    const to = RAMP[Math.ceil(place)];
    from.forEach((part, channel) => {
      image.data[index * 4 + channel] = part + (to[channel] - part) * (place % 1);
    });
    image.data[index * 4 + 3] = 255 * Math.min(1, Math.max(0, (value - 0.12) / 0.4));
  });
  context.putImageData(image, 0, 0);
}

export function make(tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  return element;
}

export const percent = (value, digits = 0) => `${(value * 100).toFixed(digits)}%`;

/** A cell that gets darker lavender as its share grows from 0 to 1. */
export function shadedCell(text, share) {
  const cell = make('td', text);
  const mix = (from, to) => Math.round(from + (to - from) * share);
  cell.style.background = `rgb(${mix(255, 167)} ${mix(255, 159)} ${mix(255, 245)})`;
  return cell;
}

/** Rows are how each picture was labelled, columns are the guess. */
export function confusionTable(matrix, labels, caption) {
  const table = make('table', '', 'grid');
  const head = table.createTHead().insertRow();
  head.append(make('td'), ...labels.map((label) => header(label, 'col')));
  head.cells[0].className = 'corner';
  matrix.forEach((counts, row) => {
    const line = (table.tBodies[0] ?? table.createTBody()).insertRow();
    const total = counts.reduce((sum, count) => sum + count, 0);
    line.append(header(labels[row], 'row'), ...counts.map((count) => shadedCell(count, count / total)));
  });
  table.prepend(make('caption', caption));
  return table;
}

export function header(text, scope) {
  const cell = make('th', text);
  cell.scope = scope;
  return cell;
}
