// Measures every file a page needs, as it is on disk and gzipped one by one,
// which is how a server sends them.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = join(import.meta.dirname, '..');
const sources = readdirSync(join(root, 'src'), { recursive: true }).filter((file) => file.endsWith('.js'));
const files = ['doodle-kit.js', 'doodle-kit.css', ...sources.map((file) => join('src', file)).sort()];

let raw = 0;
let zipped = 0;
for (const file of files) {
  const bytes = readFileSync(join(root, file));
  const small = gzipSync(bytes, { level: 9 }).length;
  raw += bytes.length;
  zipped += small;
  console.log(`${file.padEnd(28)}${String(bytes.length).padStart(7)}${String(small).padStart(7)}`);
}
console.log(`${'Total bytes (raw, gzip)'.padEnd(28)}${String(raw).padStart(7)}${String(zipped).padStart(7)}`);
console.log(`${files.length} files, ${(raw / 1000).toFixed(1)} KB raw, ${(zipped / 1000).toFixed(1)} KB gzipped`);
