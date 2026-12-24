// Plays the Python server for both X-ray apps: same addresses, same answers, same messages.
import * as ort from 'onnxruntime-web/wasm';
import { download } from './download.js';
import { BadImage, familiar, readImage, toSquare } from './pictures.js';

const here = (name) => new URL(`../${name}`, import.meta.url);
const getJson = (name) => fetch(here(name)).then((response) => response.json());
const about = getJson('browser/about.json');
const loading = start();
loading.then(() => postMessage({ ready: true }), (error) => {
  console.error(error);
  postMessage({ broken: 'The networks could not start in this browser.' });
});

async function start() {
  const parts = [0, 0];
  const track = (index, share) => (part) => {
    parts[index] = part * share;
    postMessage({ progress: parts[0] + parts[1] });
  };
  const [runtime, model, numbers] = await Promise.all([
    download(here(`browser/ort.wasm.gz?${VERSION}`), track(0, 0.3)),
    download(here(`browser/model.onnx.gz?${VERSION}`), track(1, 0.7)),
    fetch(here('browser/familiar.bin')).then((response) => response.arrayBuffer()),
  ]);
  ort.env.wasm.wasmBinary = runtime;
  ort.env.wasm.numThreads = 1; // more would need headers that also block Google's fonts
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  return { session, patterns: new Float32Array(numbers) };
}

let line = Promise.resolve();
self.addEventListener('message', ({ data }) => {
  line = line.then(async () => {
    const { status = 200, reply } = await answer(data).catch((error) => {
      if (error instanceof BadImage) return { status: error.status, reply: { detail: error.message } };
      console.error(error);
      return { status: 500, reply: { detail: 'Something broke. Please try again.' } };
    });
    postMessage({ id: data.id, status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(reply) });
  });
});

async function answer({ path, body }) {
  const url = new URL(path, 'http://app');
  if (url.pathname === '/api/metrics') return { reply: await getJson('browser/metrics.json') };
  if (url.pathname === '/api/drawings') {
    // The Python app draws any number on request. Here a fixed set is ready, so big numbers wrap around.
    const { drawnAs } = await about;
    const start = Number(url.searchParams.get('start') ?? 0);
    const count = Number(url.searchParams.get('count') ?? 10);
    const numbers = Array.from({ length: count }, (_, index) => (start + index) % drawnAs.length);
    return { reply: numbers.map((number) => ({ number, drawn_as: drawnAs[number] })) };
  }
  if (url.pathname === '/api/read') return { reply: await read(body) };
  return { status: 404, reply: { detail: 'Not Found' } };
}

async function read(blob) {
  const { size, limit, drawnAs } = await about;
  const picture = toSquare(await readImage(blob), size);
  const { session, patterns } = await loading;
  const input = new ort.Tensor('float32', Float32Array.from(picture), [1, 1, size, size]);
  const { chances, heat } = await session.run({ picture: input });
  const shared = { familiar: familiar(picture, size, patterns) <= limit };
  return typeof drawnAs[0] === 'number'
    ? { ...knee(chances.data, heat.data), ...shared }
    : { ...chest(chances.data, heat.data), ...shared };
}

const GRADES = 5;
const SIDE = 48;
const round = (value, places) => Number(value.toFixed(places));
const highest = (values) => values.indexOf(Math.max(...values));
const grid = (values) => Array.from({ length: SIDE }, (_, row) => (
  Array.from(values.subarray(row * SIDE, (row + 1) * SIDE), (value) => round(value, 3))
));

function knee(chances, heat) {
  const models = ['EfficientNet-B0', 'DenseNet-121'].map((name, index) => {
    const own = Array.from(chances.subarray(index * GRADES, (index + 1) * GRADES));
    return { name, grade: highest(own), chances: own };
  });
  const average = models[0].chances.map((chance, grade) => (chance + models[1].chances[grade]) / 2);
  const grade = highest(average);
  const tidy = (values) => values.map((value) => round(value, 4));
  return {
    grade,
    chances: tidy(average),
    models: models.map((model) => ({ ...model, chances: tidy(model.chances) })),
    heatmap: grid(heat.subarray(grade * SIDE * SIDE, (grade + 1) * SIDE * SIDE)),
  };
}

function chest([patches], heat) {
  return {
    result: patches >= 0.5 ? 'patches' : 'clear',
    chances: { clear: round(1 - patches, 4), patches: round(patches, 4) },
    heatmap: grid(heat.map((value) => value * patches)), // a surely clear lung stays unlit
  };
}
