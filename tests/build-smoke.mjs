import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const root = resolve('dist'), prefix = '/Productos-Sxmy/';
const entry = await readFile(resolve(root, 'index.html'), 'utf8');
assert(!entry.includes('/src/main.tsx'), 'Pages must publish dist, not the TypeScript source entry.');
assert.match(entry, /src="\.\/assets\/[^"\s]+\.js"/, 'The published entry must load compiled JavaScript.');
await mkdir('test-results', { recursive: true });
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const missing = [];
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (!pathname.startsWith(prefix)) { res.writeHead(404); res.end(); return; }
    const file = resolve(root, pathname.slice(prefix.length) || 'index.html');
    if (!file.startsWith(root + '/') && !file.startsWith(root + '\\')) { res.writeHead(403); res.end(); return; }
    const data = await readFile(file); res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream'); res.end(data);
  } catch { missing.push(req.url); res.writeHead(404); res.end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://**', route => route.abort());
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  await page.goto(url + 'admin.html#historial');
  await page.getByRole('button', { name: 'Ingresar', exact: true }).waitFor();
  assert(page.url().endsWith('index.html#/historial'));
  await page.evaluate(async () => {
    const source = getComputedStyle(document.querySelector('.login-art')).backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
    if (source) { const image = new Image(); image.src = source; await image.decode(); }
  });
  await page.screenshot({ path: 'test-results/production-login.png' });
  await page.evaluate(async () => {
    await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_, reject) => setTimeout(() => reject(new Error('PWA registration timed out')), 15000))
    ]);
  });
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.start_url, './index.html');
  assert.deepEqual(errors, []); assert.deepEqual(missing, []);
  console.log('Production build: subdirectory routes, assets, login and PWA passed.');
} finally { await browser.close(); await new Promise(done => server.close(done)); }
