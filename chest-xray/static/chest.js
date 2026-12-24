import { confusionTable, make, percent, startXray } from './xray.js';

const NAMES = { clear: 'Clear', patches: 'Hazy patches' };
const LUNGS = '<svg viewBox="0 0 84 72" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M42 4v16M42 20q-3 5-9 7M42 20q3 5 9 7"/><path class="lung" d="M34 14C20 12 8 32 8 54c0 12 5 16 12 14 8-3 17-3 18-13 0-15 2-40-4-41z"/><path class="lung" d="M50 14c14-2 26 18 26 40 0 12-5 16-12 14-8-3-17-3-18-13 0-15-2-40 4-41z"/>';
const HAZE = '<g class="haze"><circle cx="17" cy="56" r="6"/><circle cx="68" cy="50" r="6"/><circle cx="62" cy="60" r="4"/></g>';
const FACE = '<g class="face"><path d="M20 38v4M30 38v4M54 38v4M64 38v4M22 48q3 3 6 0M56 48q3 3 6 0"/></g></svg>';
const at = (name) => document.querySelector(`[data-${name}]`);

function showSides({ result, chances }) {
  at('sides').replaceChildren(...Object.entries(NAMES).map(([key, name]) => {
    const item = make('li', '', key);
    if (key === result) item.setAttribute('aria-current', 'true');
    item.innerHTML = LUNGS + (key === 'patches' ? HAZE : '') + FACE;
    item.append(make('strong', name), make('span', percent(chances[key], 1)));
    return item;
  }));
}

function sureness(chance) {
  if (chance >= 0.95) return 'The network is very sure.';
  if (chance >= 0.75) return 'The network is fairly sure.';
  return 'This was a close call for the network.';
}

/** Say in words where the heatmap is warmest, for people who cannot see it. */
function hottestPlace(heatmap) {
  let best = { value: -1 };
  heatmap.forEach((row, y) => row.forEach((value, x) => {
    if (value > best.value) best = { value, x, y };
  }));
  const middle = heatmap.length / 2;
  return `${best.y < middle ? 'upper' : 'lower'} ${best.x < middle ? 'left' : 'right'}`;
}

function showResult(reading, drawnAs) {
  const { result, chances, heatmap } = reading;
  showSides(reading);
  const words = [];
  if (result === 'patches') {
    words.push(`The strongest sign was in the ${hottestPlace(heatmap)} part of the picture.`);
    words.push('Hazy patches are often described in COVID-19 pneumonia, but other infections and fluid can look the same. A picture alone cannot say which.');
  } else {
    words.push('It found no soft white haze over the dark lung areas, so the heatmap stays faint or empty. The ribs and the branching vessels are meant to be there.');
  }
  const right = result === drawnAs;
  if (drawnAs !== undefined) {
    words.push(`This chest was drawn ${drawnAs === 'clear' ? 'clear' : 'with patches'}, so the answer is ${right ? 'right' : 'wrong'}.`);
  }
  let mood = reading.familiar ? 'happy' : 'wow';
  if (drawnAs !== undefined) mood = right ? 'joy' : 'wow';
  return { title: NAMES[result], line: sureness(chances[result]), mood, words };
}

function showScores({ trained_on: source, pictures, test }) {
  const drawn = source === 'drawings';
  const text = make('div');
  text.append(
    make('p', `We kept ${pictures.test.toLocaleString('en')} ${drawn ? 'drawings' : 'pictures'} away from training and sorted them once at the end. The network got ${percent(test.accuracy, 1)} right. It found ${percent(test.patches_found, 1)} of those with patches and left ${percent(test.clear_left_alone, 1)} of the clear ones alone.`),
  );
  if (drawn) {
    text.append(make('p', 'Some patches are drawn very faint on purpose, so it misses a few. These scores are for drawings only and say nothing about real patients.'));
  }
  const table = make('div', '', 'scroll');
  table.append(confusionTable(test.confusion_matrix, Object.values(NAMES), `Down: ${drawn ? 'drawn as' : 'labelled'}. Across: the answer.`));
  at('scores').className = 'score';
  at('scores').replaceChildren(text, table);
}

startXray({ showResult, showScores, opensWith: (drawing) => drawing.drawn_as === 'patches' });
