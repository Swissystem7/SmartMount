// Opens the app in Chrome at phone width and uses it the way a person would. Run by CI (job "phone").
// Every step asserts what the person should see; screenshots land in e2e-shots/.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
import steps from './steps.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;
const shots = path.join(ROOT, 'e2e-shots');
fs.mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const problems = [];
let n = 0;
async function phone(options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error' && !/favicon/.test(message.location().url || '')) problems.push(`console: ${message.text()}`); });
  page.shot = async (name, full = false) => {
    n += 1;
    await page.screenshot({ path: path.join(shots, `${String(n).padStart(2, '0')}-${name}.png`), fullPage: full });
    if (process.env.SHOW_SHOTS) {
      const small = await page.screenshot({ type: 'jpeg', quality: 45, scale: 'css', fullPage: full });
      console.log(`SHOT ${String(n).padStart(2, '0')}-${name} ${small.toString('base64')}`);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (wide > 0) problems.push(`${name}: the page is ${wide}px wider than the phone`);
  };
  return page;
}
let failed = false;
try {
  await steps({ base, phone, check(ok, what) { console.log(ok ? 'ok  ' : 'FAIL', what); if (!ok) problems.push(what); } });
} catch (error) {
  failed = true;
  console.error(error);
}
await browser.close();
server.close();
problems.forEach((p) => console.error('PROBLEM', p));
process.exit(failed || problems.length ? 1 : 0);
