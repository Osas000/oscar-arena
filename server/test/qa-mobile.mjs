// Mobile/desktop sweep of every Arena screen: horizontal overflow, small tap targets, page errors, screenshots.
// Usage (from quiz-arena/server): node test/qa-mobile.mjs   (starts its own temp server on 8097 with the built client)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = 8097;
const base = `http://localhost:${PORT}`;
const out = path.resolve('test/qa-artifacts/mobile');
fs.mkdirSync(out, { recursive: true });
const db = path.join(os.tmpdir(), `arena-mobile-${Date.now()}.db`);
const srv = spawn(process.execPath, ['src/index.js'], { env: { ...process.env, PORT: String(PORT), ADMIN_PIN: '000000', DB_PATH: db, NODE_ENV: 'production', DRAW_SPIN_MS: '4000' }, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { const r = await fetch(base + '/api/raffle/active'); if (r.ok || r.status < 500) break; } catch { /* wait */ } await sleep(500); }

const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
await fetch(base + '/api/raffle', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Mobile check', rangeMin: 100, rangeMax: 999, prizes: [1, 2, 3].map((p) => ({ position: p, label: `Prize ${p}` })), drawOrder: [3, 2, 1] }) });
for (let i = 0; i < 12; i++) await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: `Guest Number${i}`, token: 'mb' + String(i).padStart(5, '0') + 'x'.repeat(14), hp: '' }) });

const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const errors = [];
const routes = ['', '#/player', '#/host', '#/host/dashboard', '#/host/builder', '#/host/raffle', '#/draw', '#/draw/poster', '#/draw/stage'];
const sizes = [[320, 640], [390, 844], [1920, 1080]];
const report = [];
for (const [w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 800, isMobile: w < 800 });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${w}: ${e}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|fonts/.test(m.text())) errors.push(`${w}: ${m.text()}`); });
  // host login once
  await p.goto(`${base}/#/host`, { waitUntil: 'load' }); await sleep(700);
  const pin = p.locator('input').first();
  if (await pin.count()) { await pin.fill('000000'); await pin.press('Enter'); await sleep(1200); }
  for (const r of routes) {
    await p.goto(`${base}/${r}`, { waitUntil: 'load' }); await sleep(1300);
    const m = await p.evaluate(() => {
      const vw = window.innerWidth;
      const over = document.documentElement.scrollWidth > vw + 2;
      const wide = [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > vw + 3 && getComputedStyle(e).position !== 'fixed' && !e.closest('[class*="overflow-x"]'); }).slice(0, 3).map((e) => (e.className || e.tagName).toString().slice(0, 50));
      const small = [...document.querySelectorAll('button, a[href], [role=button]')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 40 || b.width < 40) && !/sr-only/.test(e.className); }).length;
      return { over, wide, small };
    });
    const name = (r || 'landing').replace(/[#/]+/g, '_');
    await p.screenshot({ path: path.join(out, `${w}-${name}.png`) });
    report.push({ w, route: r || '/', ...m });
  }
  await ctx.close();
}
await browser.close();
srv.kill();
for (const r of report) console.log(`${r.w}\t${r.route}\toverflow=${r.over}\tsmallTargets=${r.small}\t${r.wide.join(' | ')}`);
console.log('page errors:', errors.length, errors.slice(0, 5));
process.exit(0);
