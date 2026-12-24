// Plays the web server: runs PlaceShare's own PHP files on PHP compiled to WebAssembly.
import { PHP, loadPHPRuntime } from '@php-wasm/universal';
import * as php84 from '@php-wasm/web-8-4/asyncify';
import { download } from './download.js';
import { clear, load, save } from './store.js';

const APP = '/app';
const VAR = `${APP}/var`;
let cookie = '';
const starting = start();
starting.then(() => postMessage({ ready: true }), (error) => {
  console.error(error);
  postMessage({ broken: 'PHP could not start in this browser.' });
});

// PHP handles one request at a time, so they wait in line.
let line = starting.catch(() => {});
self.addEventListener('message', ({ data }) => {
  line = line.then(() => (data.clear ? forget() : answer(data))).catch((error) => {
    console.error(error);
    const body = JSON.stringify({ error: { code: 'broken', message: 'Something broke. Please try again.' } });
    postMessage({ id: data.id, status: 500, headers: { 'content-type': 'application/json' }, body });
  });
});

let php;

async function start() {
  const [wasm, files, saved] = await Promise.all([
    download(new URL(`./php.wasm.gz?${VERSION}`, import.meta.url), (progress) => postMessage({ progress })),
    fetch(new URL('./app.json', import.meta.url)).then((response) => response.json()),
    load().catch(() => null), // private windows may refuse storage; the app still works
  ]);
  php = new PHP(await loadPHPRuntime(php84, {
    instantiateWasm(imports, done) {
      WebAssembly.instantiate(wasm, imports).then(({ instance, module }) => done(instance, module));
      return {};
    },
  }));
  for (const [path, content] of Object.entries(files)) write(`${APP}/${path}`, content);
  if (saved) {
    cookie = saved.cookie;
    for (const [path, content] of Object.entries(saved.files)) write(path, content);
  }
}

async function answer({ id, method, path, headers, body }) {
  const response = await php.run({
    scriptPath: `${APP}/public/api/index.php`,
    relativeUri: path,
    method,
    headers: { ...headers, host: location.host, ...(cookie && { cookie }) },
    body: body ?? '',
    $_SERVER: { REMOTE_ADDR: '127.0.0.1', DOCUMENT_ROOT: `${APP}/public`, SCRIPT_NAME: '/api/index.php' },
  });
  // A page cannot see a real HttpOnly cookie either. It stays in here.
  const given = [response.headers['set-cookie'] ?? []].flat().map((line) => line.split(';')[0]);
  const before = cookie;
  cookie = given.findLast((pair) => pair.startsWith('placeshare=')) ?? cookie;
  postMessage({ id, status: response.httpStatusCode, headers: { 'content-type': 'application/json' }, body: response.bytes });
  if (method !== 'GET' || cookie !== before) await save({ cookie, files: read(VAR) }).catch(() => {});
}

async function forget() {
  await clear().catch(() => {});
  postMessage({ cleared: true });
}

function write(path, content) {
  php.mkdir(path.slice(0, path.lastIndexOf('/')));
  php.writeFile(path, content);
}

function read(folder, found = {}) {
  for (const path of php.listFiles(folder, { prependPath: true })) {
    if (php.isDir(path)) read(path, found);
    else found[path] = php.readFileAsBuffer(path);
  }
  return found;
}
