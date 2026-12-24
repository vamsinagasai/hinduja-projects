// Builds out/site: PlaceShare and the X-ray apps as plain files that any web host can serve.
// Run export_xray.py first. The apps' own pages, styles, PHP and scripts are copied unchanged.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const here = import.meta.dirname;
const root = dirname(here);
const site = join(here, 'out/site');
const modules = join(here, 'node_modules');
const pack = async (from, to) => {
  const small = gzipSync(await readFile(from), { level: 9 });
  await writeFile(to, small);
  return createHash('sha256').update(small).digest('hex').slice(0, 10);
};

// The version changes with the big files, so browsers can keep them for good (see _headers).
const bundle = (names, folder, version) => build({
  define: { VERSION: JSON.stringify(version) },
  entryPoints: names.map((name) => join(here, 'src', `${name}.js`)),
  outdir: folder,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  minify: true,
  legalComments: 'eof',
  logLevel: 'error',
  external: ['worker_threads', 'events'], // only reached when PHP runs in Node
  // PHP's loader names its .wasm file, which is downloaded separately with a progress count.
  alias: { '@php-wasm/web-8-4/asyncify': join(modules, '@php-wasm/web-8-4/asyncify/php_8_4.js') },
});

/** Adds the browser script ahead of the app's own, so it is ready before the first request. */
async function page(folder, name) {
  const file = join(folder, 'index.html');
  const html = await readFile(file, 'utf8');
  const script = html.match(/<script type="module"/);
  if (!script) throw new Error(`${file} has no module script`);
  await cp(join(here, 'src/page.css'), join(folder, 'browser/page.css'));
  await writeFile(file, html
    .replace(/<html /, `<html data-project="${name}" `)
    .replace(script[0], `<link rel="stylesheet" href="browser/page.css">\n<script type="module" src="browser/${name.endsWith('xray') ? 'xray' : name}.js"></script>\n${script[0]}`));
}

async function placeshare() {
  const from = join(root, 'placeshare');
  const to = join(site, 'placeshare');
  await cp(join(from, 'public'), to, { recursive: true, filter: (path) => !path.endsWith('/api') });
  await mkdir(join(to, 'browser'), { recursive: true });
  const version = await pack(join(modules, '@php-wasm/web-8-4/asyncify/8_4_28/php_8_4.wasm'), join(to, 'browser/php.wasm.gz'));
  await bundle(['placeshare', 'placeshare-worker'], join(to, 'browser'), version);
  const files = {};
  for (const folder of ['src', 'database', 'public/api']) {
    for (const name of await readdir(join(from, folder))) {
      files[`${folder}/${name}`] = await readFile(join(from, folder, name), 'utf8');
    }
  }
  await writeFile(join(to, 'browser/app.json'), JSON.stringify(files));
  await page(to, 'placeshare');
}

async function xray(name) {
  const made = join(here, 'out/xray', name);
  const to = join(site, name);
  await cp(join(root, name, 'static'), to, { recursive: true });
  await mkdir(join(to, 'browser'), { recursive: true });
  const versions = await Promise.all([
    pack(join(made, 'model.onnx'), join(to, 'browser/model.onnx.gz')),
    pack(join(modules, 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'), join(to, 'browser/ort.wasm.gz')),
  ]);
  await bundle(['xray', 'xray-worker'], join(to, 'browser'), versions.join('-'));
  await cp(join(made, 'drawings'), join(to, 'api/drawings'), { recursive: true });
  for (const file of ['about.json', 'familiar.bin']) await cp(join(made, file), join(to, 'browser', file));
  await cp(join(root, name, 'models/metrics.json'), join(to, 'browser/metrics.json'));
  await page(to, name);
}

await rm(site, { recursive: true, force: true });
await mkdir(site, { recursive: true });
await Promise.all([placeshare(), xray('knee-xray'), xray('chest-xray')]);
await writeFile(join(site, '_headers'), ['placeshare', 'knee-xray', 'chest-xray'].map((name) => (
  `/${name}/browser/*.gz\n  Cache-Control: public, max-age=31536000, immutable\n`
)).join(''));
