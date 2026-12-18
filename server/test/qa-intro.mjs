// Spin announcement check: TV shows 'Spin for <prize>' + 3-2-1 before the reel starts.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const PORT = 8098, base = `http://localhost:${PORT}`;
const out = path.resolve('test/qa-artifacts/intro'); fs.mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, ['src/index.js'], { env: { ...process.env, PORT: String(PORT), ADMIN_PIN: '000000', DB_PATH: path.join(os.tmpdir(), `arena-intro-${Date.now()}.db`), NODE_ENV: 'production', DRAW_SPIN_MS: '4000' }, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await fetch(base + '/api/raffle/active'); break; } catch { await sleep(500); } }
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const j = async (m, u, b) => (await fetch(base + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined })).json().catch(() => ({}));
await j('POST', '/api/raffle', { title: 'Intro', rangeMin: 100, rangeMax: 999, prizes: [1, 2, 3].map((p) => ({ position: p, label: ['Grand Prize', 'Second Prize', 'Third Prize'][p - 1] })), drawOrder: [3, 2, 1] });
const id = (await j('GET', '/api/raffle/active')).state.id;
for (let i = 0; i < 20; i++) await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `Guest Number${i}`, token: 'in' + String(i).padStart(5, '0') + 'x'.repeat(14), hp: '' }) });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const tv = await ctx.newPage(); const errs = [];
tv.on('pageerror', (e) => errs.push(String(e)));
await tv.goto(`${base}/#/draw/stage/tv`); await sleep(1200);
await tv.getByText('Next').click(); await sleep(1200);
await j('POST', `/api/raffle/${id}/status`, { status: 'closed' });
await j('POST', `/api/raffle/${id}/spin`);
await sleep(700);  await tv.screenshot({ path: path.join(out, '1-intro-3.jpg'), type: 'jpeg', quality: 45 });
const t1 = await tv.innerText('body');
await sleep(2400); await tv.screenshot({ path: path.join(out, '2-intro-go.jpg'), type: 'jpeg', quality: 45 });
await sleep(2200); await tv.screenshot({ path: path.join(out, '3-reel.jpg'), type: 'jpeg', quality: 45 });
const t3 = await tv.innerText('body');
await sleep(6000); await tv.screenshot({ path: path.join(out, '4-reveal.jpg'), type: 'jpeg', quality: 45 });
console.log('intro text has SPIN FOR:', /spin for/i.test(t1), '| reel text:', /drawing/i.test(t3), '| errors:', errs);
await b.close(); srv.kill(); process.exit(0);


