// Seeds a raffle on a LOCAL test server, runs 3 draws, and screenshots the stage/host/guest views.
// Usage: node test/qa-draw-shots.mjs [baseUrl]   (server must run with ADMIN_PIN=000000 and a temp DB)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8091';
const PIN = '000000';
const out = path.resolve('test/qa-artifacts/draw');
fs.mkdirSync(out, { recursive: true });
const H = { 'content-type': 'application/json', 'x-admin-pin': PIN };
const api = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url} -> ${r.status} ${JSON.stringify(j)}`);
  return j;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await api('POST', '/api/raffle', { title: 'Royal Rangers Christmas Draw', rangeMin: 100, rangeMax: 999 });
const active = await api('GET', '/api/raffle/active');
const id = active.raffle?.id || active.state?.id || active.id;
if (!id) throw new Error('no raffle id in ' + JSON.stringify(active).slice(0, 300));
const names = ['Grace Okoro', 'Joy Eze', 'Isaac Uwaifo', 'Blessing Idemudia', 'Samuel Osagie', 'Faith Aigbe', 'David Ogbebor', 'Esther Omoruyi', 'Peter Iyamu', 'Ruth Edobor', 'Daniel Ehigie', 'Mercy Aghedo'];
for (let i = 0; i < 40; i++) {
  const token = 'qa' + String(i).padStart(2, '0') + 'x'.repeat(20);
  const r = await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: names[i % names.length] + (i >= names.length ? ' ' + (i + 1) : ''), token, hp: '' }) });
  if (!r.ok) throw new Error('register failed ' + r.status);
}
await api('POST', `/api/raffle/${id}/status`, { status: 'closed' });

const candidates = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'];
const exe = candidates.find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const stage = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await stage.goto(`${base}/#/draw/stage`, { waitUntil: 'networkidle' });
await sleep(1500);

const winnersCount = async () => {
  const s = await (await fetch(base + '/api/draw/state')).json();
  const st = s.state || s;
  return (st.winners || []).length;
};
for (let n = 1; n <= 3; n++) {
  await api('POST', `/api/raffle/${id}/spin`);
  const t0 = Date.now();
  while ((await winnersCount()) < n && Date.now() - t0 < 40000) await sleep(500);
  await sleep(3500); // let confetti/reveal settle
  console.log('draw', n, 'revealed after', Date.now() - t0, 'ms');
}
await stage.screenshot({ path: path.join(out, 'stage-1920-lastreveal.png') });
await stage.reload({ waitUntil: 'networkidle' }); // a reloaded stage shows the final winners view
await sleep(3000);
await stage.screenshot({ path: path.join(out, 'stage-1920-winners.png') });
await stage.setViewportSize({ width: 3840, height: 2160 });
await sleep(1500);
await stage.screenshot({ path: path.join(out, 'stage-3840-winners.png') });
await stage.setViewportSize({ width: 768, height: 1024 });
await sleep(1500);
await stage.screenshot({ path: path.join(out, 'stage-768-winners.png') });

// Host remote at 768 and 390 (log in with the admin PIN)
for (const [w, h] of [[768, 1024], [390, 844]]) {
  const host = await browser.newPage({ viewport: { width: w, height: h } });
  await host.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await host.goto(`${base}/#/host/raffle`, { waitUntil: 'networkidle' });
  const pin = host.locator('input[type="password"], input[inputmode="numeric"]').first();
  if (await pin.count()) {
    await pin.fill(PIN);
    await pin.press('Enter');
    await sleep(2500);
  }
  await host.screenshot({ path: path.join(out, `host-remote-${w}.png`), fullPage: true });
  await host.close();
}
// Guest phone that won (first registered token that is a winner is unknown here: just show the stored-token page at 360)
await browser.close();
console.log('done ->', out);
