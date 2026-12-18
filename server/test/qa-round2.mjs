// Round-2 visual check: host remote (laptop + phone), TV window, 6 prizes, podium with extras.
// Usage: node test/qa-round2.mjs [baseUrl]  (temp server, ADMIN_PIN=000000, DRAW_SPIN_MS=4000, built client)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8096';
const out = path.resolve('test/qa-artifacts/round2');
fs.mkdirSync(out, { recursive: true });
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const api = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${m} ${u} ${r.status} ${JSON.stringify(j)}`); return j; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const errors = [];
const watch = (p) => { p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts/.test(m.text())) errors.push(m.text()); }); };

const reg = async (from, to) => {
  for (let i = from; i < to; i++) {
    const r = await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `Guest Number${i}`, token: 'qb' + String(i).padStart(5, '0') + 'x'.repeat(14), hp: '' }) });
    if (!r.ok) throw new Error('register ' + r.status);
  }
};

const prizes = ['Grand Prize', 'Second Prize', 'Third Prize', 'Fourth Prize', 'Fifth Prize', 'Sixth Prize'].map((label, i) => ({ position: i + 1, label }));
await api('POST', '/api/raffle', { title: 'Round 2 check', rangeMin: 100, rangeMax: 999, prizes, drawOrder: [6, 5, 4, 3, 2, 1] });
const id = (await api('GET', '/api/raffle/active')).state.id;
await reg(0, 60);

// --- host remote, laptop size
const host = await ctx.newPage(); watch(host);
await host.goto(`${base}/#/host`, { waitUntil: 'load' });
await sleep(800);
const pin = host.locator('input').first();
await pin.fill('000000');
await pin.press('Enter');
await sleep(1500);
await host.goto(`${base}/#/host/raffle`, { waitUntil: 'load' });
await sleep(2500);
await host.screenshot({ path: path.join(out, '1-host-laptop.png') });
const colsOk = await host.evaluate(() => { const g = document.querySelector('.lg\\:grid-cols-2'); return g ? getComputedStyle(g).gridTemplateColumns : 'none'; });
console.log('host grid columns at 1920:', colsOk);
console.log('Project to TV button:', await host.getByText('Project to TV').count());

// --- host remote, phone size
const phone = await ctx.newPage(); watch(phone);
await phone.setViewportSize({ width: 390, height: 844 });
await phone.goto(`${base}/#/host/raffle`, { waitUntil: 'load' });
await sleep(2500);
await phone.screenshot({ path: path.join(out, '2-host-phone.png'), fullPage: false });
const overflow = await phone.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
console.log('host phone horizontal overflow:', overflow);

// --- TV window
const tv = await ctx.newPage(); watch(tv);
await tv.goto(`${base}/#/draw/stage/tv`, { waitUntil: 'load' });
await sleep(1500);
await tv.screenshot({ path: path.join(out, '3-tv-welcome.png') });
console.log('tv banner:', await tv.getByText('Click once anywhere to fill the whole screen').count());
await tv.getByText('Next').click();
await sleep(1500);
await tv.screenshot({ path: path.join(out, '4-tv-wall.png') });

// --- draw all six, host spins, TV shows
await api('POST', `/api/raffle/${id}/status`, { status: 'closed' });
for (let k = 0; k < 6; k++) {
  await api('POST', `/api/raffle/${id}/spin`);
  await sleep(2000);
  if (k === 0) await tv.screenshot({ path: path.join(out, '5-tv-spinning.png') });
  await sleep(6800); // 3.6 s 'SPIN FOR ... 3-2-1' intro + reel
  if (k === 0 || k === 5) await tv.screenshot({ path: path.join(out, `6-tv-reveal-${k}.png`) });
  if (k === 5) {
    const t = await tv.locator('body').innerText();
    console.log('last reveal says 1st position:', /1st position/i.test(t));
  }
  await sleep(2600);
}
await host.screenshot({ path: path.join(out, '7-host-after.png') });
await tv.reload({ waitUntil: 'load' });
await sleep(3500);
await tv.screenshot({ path: path.join(out, '8-tv-podium-6.png') });
const podium = await tv.locator('body').innerText();
console.log('podium lists 4th/5th/6th:', /4th/.test(podium), /5th/.test(podium), /6th/.test(podium));
console.log('page errors:', errors.length, errors.slice(0, 4));
await browser.close();
