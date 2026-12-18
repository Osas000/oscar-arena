// Visual check of the new big screen: welcome, number wall (40 and 400), spin, winner pop-up, podium.
// Usage: node test/qa-stage-v2.mjs [baseUrl]  (server on a temp DB with ADMIN_PIN=000000, DRAW_SPIN_MS=4000, built client)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8095';
const out = path.resolve('test/qa-artifacts/stage-v2');
fs.mkdirSync(out, { recursive: true });
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const api = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${m} ${u} ${r.status} ${JSON.stringify(j)}`); return j; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

const reg = async (from, to) => {
  for (let i = from; i < to; i++) {
    const r = await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `Guest Number${i}`, token: 'qa' + String(i).padStart(5, '0') + 'x'.repeat(14), hp: '' }) });
    if (!r.ok) throw new Error('register ' + r.status);
  }
};

await api('POST', '/api/raffle', { title: 'Stage v2 check', rangeMin: 100, rangeMax: 999 });
const id = (await api('GET', '/api/raffle/active')).state.id;
await reg(0, 40);
await page.goto(`${base}/#/draw/stage`, { waitUntil: 'load' });
await sleep(2500);
await page.screenshot({ path: path.join(out, '1-welcome.png') });
const speakerBtn = await page.locator('button[aria-label="Play the welcome voice again"]').count();
console.log('speaker button at top:', speakerBtn);
await page.getByText('Next').click();
await sleep(1500);
await page.screenshot({ path: path.join(out, '2-wall-40.png') });
await reg(40, 400);
await sleep(2500);
await page.screenshot({ path: path.join(out, '3-wall-400.png') });
const tiles = await page.locator('div.font-hud').count();
console.log('number tiles on wall (400 registered):', tiles);

await api('POST', `/api/raffle/${id}/status`, { status: 'closed' });
await api('POST', `/api/raffle/${id}/spin`);
await sleep(2200);
await page.screenshot({ path: path.join(out, '4-spinning.png') });
await sleep(3500);
await page.screenshot({ path: path.join(out, '5-reveal-3rd.png') });
const revealText = await page.locator('body').innerText();
console.log('reveal shows position + name:', /3rd position/i.test(revealText), /Guest Number/i.test(revealText));
await sleep(2500); // lock after reveal
await api('POST', `/api/raffle/${id}/spin`);
await sleep(5500);
await api('GET', '/api/raffle/active');
await sleep(2500);
await api('POST', `/api/raffle/${id}/spin`);
await sleep(5500);
await page.screenshot({ path: path.join(out, '6-reveal-1st.png') });
await page.reload({ waitUntil: 'load' });
await sleep(2500);
await page.screenshot({ path: path.join(out, '7-podium.png') });
console.log('page errors:', errors.length, errors.slice(0, 3));
await browser.close();
