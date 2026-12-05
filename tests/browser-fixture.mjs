import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';
import { fixture, listen } from './fixture.mjs';

const root = new URL('../', import.meta.url);
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp4':'video/mp4' };
const appAsset = /^\/(?:[\w-]+\.(?:html|js|css)|(?:assets|vendor)\/(?:[\w-]+\/)*[\w.-]+\.(?:js|wasm|webp|png|svg|mp4))$/;
const appApi = 'http://127.0.0.1:8791';

async function serveApp(request, response) {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  const file = pathname === '/' ? '/index.html' : pathname;
  if (request.method === 'GET' && appAsset.test(file)) {
    try {
      const content = await readFile(new URL(file.slice(1), root));
      response.writeHead(200, { 'Content-Type': types[extname(file)] });
      return response.end(content);
    } catch (error) {
      if (error.code !== 'ENOENT') {
        response.writeHead(500);
        return response.end();
      }
    }
  }
  response.writeHead(404);
  response.end();
}

export async function browserFixture(t, options) {
  const executablePath = process.env.QA_BROWSER_EXECUTABLE;
  const browser = await chromium.launch(executablePath ? { executablePath } :
    process.platform === 'win32' && !existsSync(chromium.executablePath()) ? { channel: 'msedge' } : {});
  t.after(() => browser.close());
  const origin = await listen(t, serveApp);
  const api = await fixture(t, { ...options, origin });

  async function visit(path = '/', { token, width = 1450, height = 920, print = false, clock = false, touch = false } = {}) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch:touch });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === appApi && url.pathname === '/api/shared') {
        return route.continue({ url: `${api.url}${url.pathname}${url.search}` });
      }
      return url.origin === origin ? route.continue() : route.abort();
    });
    await context.addInitScript(({ token, print }) => {
      if (token && location.pathname !== '/customer.html') sessionStorage.setItem('cafe-staff-session-v5', token);
      if (print) {
        window.testPrintCount = 0;
        window.print = () => {
          window.testPrintCount += 1;
          window.testPrintedPages = [...document.querySelector('#posPrintDocument').children].map(page => page.textContent);
          window.dispatchEvent(new Event('afterprint'));
        };
      }
    }, { token, print });
    const page = await context.newPage();
    if (clock) await page.clock.install();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
    if (token) await page.waitForFunction(() => window.CafeCloud?.isActive());
    return { page, errors };
  }
  return { ...api, visit };
}

export async function addItem(page, { product = 'MN-01', note } = {}) {
  await page.locator(`[data-product-id=${product}] .product-select`).click();
  if (note) await page.locator('#itemEditor textarea[name=note]').fill(note);
  await page.locator('#itemEditorSubmit').click();
  await page.evaluate(() => FnBSQL.flush());
}

export async function tab(page, role, name) {
  await page.locator(`[data-${role}-tab=${name}]`).click();
  await page.locator(`#${role}-panel-${name}.active`).waitFor();
}
