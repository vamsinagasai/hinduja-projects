import { confusionTable, header, make, percent, shadedCell, startXray } from './xray.js';

const GRADES = [
  { name: 'No wear', signs: 'The gap between the bones is wide and the edges are smooth.' },
  { name: 'Maybe some wear', signs: 'The gap may be a little narrower, with a hint of a bone spur at the edge.' },
  { name: 'Mild wear', signs: 'There are clear bone spurs and the gap may be narrower.' },
  { name: 'Moderate wear', signs: 'The gap is clearly narrower, with several spurs and brighter bone under it.' },
  { name: 'Severe wear', signs: 'The gap is almost gone, the spurs are large and the bone under it is bright.' },
];
const FACE = '<svg viewBox="0 0 44 24" fill="none" stroke="#17171c" stroke-width="2.200" stroke-linecap="round" aria-hidden="true"><path d="M14 7v4M30 7v4M17 16q5 5 10 0"/></svg>';
const at = (name) => document.querySelector(`[data-${name}]`);

function showLevels({ grade, chances }) {
  at('levels').replaceChildren(...GRADES.map(({ name }, level) => {
    const item = make('li');
    const chosen = level === grade;
    if (chosen) item.setAttribute('aria-current', 'true');
    const face = make('span');
    if (chosen) face.innerHTML = FACE;
    item.append(make('strong', level), make('span', name), face, make('span', percent(chances[level]), 'chance'));
    return item;
  }).reverse());
}

function showOpinions({ grade, chances, models }) {
  const table = make('table', '', 'grid');
  table.append(make('caption', 'Chance given to each grade, in %'));
  table.createTHead().insertRow().append(make('td', '', 'corner'), ...GRADES.map((_, level) => header(level, 'col')));
  const body = table.createTBody();
  [...models, { name: 'Average', grade, chances }].forEach((row) => {
    body.insertRow().append(header(row.name, 'row'), ...row.chances.map((chance, level) => {
      const cell = shadedCell(Math.round(chance * 100), chance);
      if (level === row.grade) cell.className = 'top';
      return cell;
    }));
  });
  at('opinions').replaceChildren(table);
}

function agreement({ grade, models }) {
  const [first, second] = models;
  if (first.grade === second.grade) return `Both networks say grade ${grade}.`;
  return `The networks disagree: ${first.name} says ${first.grade} and ${second.name} says ${second.grade}. The average settles on ${grade}.`;
}

function compare(grade, drawnAs) {
  const gap = Math.abs(grade - drawnAs);
  if (gap === 0) return `This knee was drawn as grade ${drawnAs}, so the answer is right.`;
  return `This knee was drawn as grade ${drawnAs}, so the answer is ${gap === 1 ? 'one grade' : `${gap} grades`} off.`;
}

function showResult(result, drawnAs) {
  const { grade } = result;
  showLevels(result);
  showOpinions(result);
  const words = [`Grade ${grade} usually means: ${GRADES[grade].signs.toLowerCase()}`, agreement(result)];
  if (drawnAs !== undefined) words.push(compare(grade, drawnAs));
  let mood = result.familiar ? 'happy' : 'wow';
  if (drawnAs !== undefined) mood = grade === drawnAs ? 'joy' : 'wow';
  return { title: `Grade ${grade} of 4`, line: GRADES[grade].name, mood, words };
}

function showScores({ trained_on: source, pictures, average, models }) {
  const kind = source === 'drawings' ? 'drawings' : 'pictures';
  const text = make('div');
  text.append(
    make('p', `We kept ${pictures.test.toLocaleString('en')} ${kind} away from training and graded them once at the end. The average got ${percent(average.accuracy, 1)} exactly right and ${percent(average.within_one_grade, 1)} right or one grade off.`),
    make('p', `On their own, ${Object.entries(models).map(([name, score]) => `${name} got ${percent(score.accuracy, 1)}`).join(' and ')}.`),
  );
  if (source === 'drawings') {
    text.append(make('p', 'Neighbouring grades overlap in the drawings on purpose, so some mistakes are expected. These scores are for drawings only and say nothing about real patients.'));
  }
  const table = make('div', '', 'scroll');
  table.append(confusionTable(average.confusion_matrix, GRADES.map((_, level) => `Grade ${level}`), `Down: ${source === 'drawings' ? 'drawn as' : 'labelled'}. Across: what the average said.`));
  at('scores').className = 'score';
  at('scores').replaceChildren(text, table);
}

startXray({ showResult, showScores });
