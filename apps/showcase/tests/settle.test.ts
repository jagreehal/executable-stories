import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, beforeAll, expect, it as test } from 'vitest';
import { watch } from '../../../packages/executable-stories-showcase-cli/src/settle.ts';

const PAGES: Record<string, string> = {
  '/fetch': `<button onclick="fetch('/slow-data').then(r => r.text()).then(t => document.body.append(t))">Load</button>`,
  '/spinner': `<style>@keyframes spin{to{transform:rotate(1turn)}} .Spinner_x1{animation:spin 1s infinite;width:20px;height:20px}</style>
    <button onclick="
      const s = document.createElement('div'); s.className = 'Spinner_x1'; s.textContent = '...';
      document.body.append(s); setTimeout(() => { s.remove(); document.body.append('Done') }, 1200)">Save</button>`,
  '/transition': `<style>#panel{width:100px;height:100px;background:red;transition:transform 800ms}
      .open{transform:translateX(300px)}</style>
      <div id="panel"></div><button onclick="panel.classList.add('open')">Open</button>`,
  '/endless': `<style>@keyframes pulse{to{opacity:.2}} i{animation:pulse 1s infinite}</style>
      <i>live</i><button onclick="document.body.append('Clicked')">Press</button>`,
  '/hidden-spinner': `<style>@keyframes spin{to{transform:rotate(1turn)}} svg{animation:spin 1s infinite}</style>
      <div class="Spinner" style="opacity:0"><svg width="20" height="20"></svg></div>
      <div class="spinner-box" style="visibility:hidden">...</div>
      <div class="SpinnerVisible" style="height:40px">Labels<svg width="20" height="20" style="display:none"></svg></div>
      <button onclick="document.body.append('Done')">Go</button>`,
  '/stuck': `<button onclick="
      const s = document.createElement('div'); s.setAttribute('aria-busy', 'true'); s.textContent = 'Loading';
      document.body.append(s)">Start</button>`,
  '/load-fetch': `<script>fetch('/slow-data').then(r => r.text()).then(t => document.body.append(t))</script>`,
  '/slow-app': `<script src="/slow-app.js"></script>`,
};

// Each case opens a new page, which a single-process Chromium (ES_CHROMIUM_SINGLE_PROCESS, for agent
// sandboxes) doesn't survive past the first. CI runs a normal Chromium, so they run there.
const sandboxed = Boolean(process.env.ES_CHROMIUM_SINGLE_PROCESS);
const it = sandboxed ? test.skip : test;

let server: Server;
let base: string;
let browser: Browser;

beforeAll(async () => {
  server = createServer((request, response) => {
    setTimeout(
      () => {
        if (request.url === '/slow-app.js') {
          response.writeHead(200, { 'content-type': 'text/javascript' });
          response.end("addEventListener('load', () => fetch('/slow-data').then(r => r.text()).then(t => document.body.append(t)))");
          return;
        }
        response.writeHead(200, { 'content-type': 'text/html' });
        response.end(request.url === '/slow-data' ? 'Data loaded' : (PAGES[request.url ?? ''] ?? ''));
      },
      { '/slow-data': 900, '/slow-app.js': 1500 }[request.url ?? ''] ?? 0,
    );
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  if (!sandboxed) browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  server?.close();
});

async function pressAndSettle(path: string, cap?: number) {
  const page = await browser.newPage();
  const settler = watch(page);
  await page.goto(base + path);
  await settler.settled();
  await page.waitForTimeout(500);
  await settler.mark();
  await page.getByRole('button').click();
  const result = await settler.settled(cap ? { cap } : {});

  return { page, result };
}

it('waits for a page load and the data it fetches, as shoot does', async () => {
  const page = await browser.newPage();
  const settler = watch(page);
  await settler.mark();
  await page.goto(base + '/load-fetch');
  const result = await settler.settled();

  expect(result.settled).toBe(true);
  expect(await page.textContent('body')).toContain('Data loaded');
});

it('waits for the data a slow bundle fetches once the page loads', async () => {
  const page = await browser.newPage();
  const settler = watch(page);
  await settler.mark();
  await page.goto(base + '/slow-app');
  const result = await settler.settled();

  expect(result.settled).toBe(true);
  expect(await page.textContent('body')).toContain('Data loaded');
});

it('waits for a slow request and what it draws', async () => {
  const { page, result } = await pressAndSettle('/fetch');

  expect(result.settled).toBe(true);
  expect(await page.textContent('body')).toContain('Data loaded');
});

it('waits for a spinner to go', async () => {
  const { page, result } = await pressAndSettle('/spinner');

  expect(result.settled).toBe(true);
  expect(await page.textContent('body')).toContain('Done');
});

it('waits for a transition to finish', async () => {
  const { page, result } = await pressAndSettle('/transition');

  expect(result.settled).toBe(true);
  expect(await page.locator('#panel').evaluate((el) => getComputedStyle(el).transform)).toContain('300');
});

it('is not held up by an animation that never ends', async () => {
  const start = performance.now();
  const { result } = await pressAndSettle('/endless');

  expect(result.settled).toBe(true);
  expect(performance.now() - start).toBeLessThan(3000);
});

it('is not held up by a spinner kept in the page out of sight', async () => {
  const { result } = await pressAndSettle('/hidden-spinner');

  expect(result.settled).toBe(true);
});

it('gives up on something busy forever, and says what', async () => {
  const { result } = await pressAndSettle('/stuck', 1500);

  expect(result.settled).toBe(false);
  expect(result.waitingOn.join()).toContain('something on screen saying it is busy');
});
