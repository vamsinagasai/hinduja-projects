import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = join(import.meta.dirname, '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
};
const CHROMES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

// Starts Chrome and a small file server. Returns helpers for one test file.
export async function openKit() {
  const executablePath = CHROMES.find((path) => path && existsSync(path));
  if (!executablePath) throw new Error('Chrome was not found. Set CHROME_PATH to its location.');

  const server = createServer(async (request, response) => {
    const path = normalize(join(ROOT, new URL(request.url, 'http://localhost').pathname));
    try {
      if (!path.startsWith(ROOT)) throw new Error('Outside the project');
      const body = await readFile(path);
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const origin = `http://127.0.0.1:${server.address().port}`;

  // GitHub's runners do not allow Chrome's sandbox. The pages are only our own.
  const args = process.env.CI ? ['--no-sandbox'] : [];
  const browser = await puppeteer.launch({ executablePath, args });
  const page = await browser.newPage();
  await page.setViewport({ width: 1000, height: 800 });

  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });

  // The docs ask Google for a font. Tests should not depend on the network.
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (request.url().startsWith(origin) || request.url().startsWith('data:')) request.continue();
    else request.respond({ status: 200, contentType: 'text/css', headers: { 'access-control-allow-origin': '*' }, body: '' });
  });

  return {
    page,
    origin,
    problems,
    press: async (...keys) => { for (const key of keys) await pressOne(page, key); },
    // Puts markup on an empty page that has the kit loaded.
    mount: async (markup) => {
      await page.goto(`${origin}/tests/blank.html`);
      await page.waitForFunction(() => customElements.get('doodle-tooltip'));
      await page.evaluate((html) => { document.body.innerHTML = html; }, markup);
    },
    // What has focus, looking into shadow roots. An id, or the host's id and the tag.
    focused: () => page.evaluate(() => {
      const outer = document.activeElement;
      const inner = outer?.shadowRoot?.activeElement;
      return inner ? `${outer.id} ${inner.dataset.date ?? inner.localName}` : outer?.id;
    }),
    formData: () => page.evaluate(() => Object.fromEntries(new FormData(document.querySelector('form')))),
    // The first node with this role, as assistive technology sees it.
    node: async (role) => {
      const find = (node) => (node.role === role ? node : node.children?.map(find).find(Boolean));
      return find(await page.accessibility.snapshot({ interestingOnly: false }));
    },
    close: async () => {
      await browser.close();
      await new Promise((resolve) => { server.close(resolve); });
    },
  };
}

// "Shift+PageUp" holds Shift while PageUp goes down and up.
async function pressOne(page, combination) {
  const keys = combination.split('+');
  const last = keys.pop();
  for (const key of keys) await page.keyboard.down(key);
  await page.keyboard.press(last);
  for (const key of keys.reverse()) await page.keyboard.up(key);
}
