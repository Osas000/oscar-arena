// Screenshots the older quiz screens + raffle remote at phone and tablet sizes.
// Usage: node test/qa-screens.mjs [baseUrl]   (server with ADMIN_PIN=000000 and a temp DB)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8094';
const out = path.resolve('test/qa-artifacts/screens');
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });

for (const [tag, w, h] of [['390', 390, 844], ['768', 768, 1024]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const shot = async (name) => { await sleep(900); await page.screenshot({ path: path.join(out, `${tag}-${name}.png`), fullPage: true }); };

  await page.goto(`${base}/`, { waitUntil: 'networkidle' });
  await shot('1-landing');
  await page.goto(`${base}/#/player`, { waitUntil: 'networkidle' });
  await shot('2-player-join');
  await page.goto(`${base}/#/host`, { waitUntil: 'networkidle' });
  await shot('3-host-login');
  await page.fill('input[type=password]', '000000');
  await page.click('button[type=submit]');
  await page.waitForSelector('text=Quiz Library', { timeout: 10000 });
  await shot('4-host-dashboard');
  await page.click('text=Edit >> nth=0');
  await sleep(800);
  await shot('5-quiz-builder');
  await page.goto(`${base}/#/host/raffle`, { waitUntil: 'networkidle' });
  await shot('6-host-raffle');
  console.log(tag, 'page errors:', errors.length, errors.slice(0, 3));
  await ctx.close();
}
await browser.close();
console.log('done ->', out);
