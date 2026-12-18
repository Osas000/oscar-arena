// Real game with long answer text: host (1366) + 2 phones at 320 px. Checks every answer key keeps its text inside.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const PORT = 8102, base = `http://localhost:${PORT}`;
const out = path.resolve('test/qa-artifacts/game'); fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', ['src/index.js'], { env: { ...process.env, PORT: String(PORT), DB_PATH: path.join(os.tmpdir(), `game-${Date.now()}.db`), ADMIN_PIN: '000000', NODE_ENV: 'production' }, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 40; i++) { try { await fetch(base + '/api/raffle/active'); break; } catch { await sleep(500); } }
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const api = async (m, u, b) => (await fetch(base + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined })).json();
const long = 'Because the leader must always put the needs of the whole team before his own comfort, even when nobody is watching or will ever say thank you';
const q = (prompt, texts, tl = 12) => ({ type: 'mc', prompt, time_limit: tl, points: 1000, options: texts.map((text, i) => ({ text, correct: i === 0 })) });
const made = await api('POST', '/api/quizzes', { title: 'Long Text Check' });
await api('PUT', `/api/quizzes/${made.id}`, { id: made.id, title: 'Long Text Check', questions: [
  q('One word answers', ['Yes', 'No', 'Maybe', 'Never']),
  q('Which of these sentences is the best description of servant leadership in a Royal Rangers outpost?', [long, 'Short one', 'A medium length answer for this key', 'Supercalifragilisticexpialidocious-unbreakable-word-test']),
] });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true });
const errors = [];
const mk = async (o) => { const c = await b.newContext({ serviceWorkers: 'block', ...o }); await c.route(/^https?:\/\/(?!localhost)/, (r) => r.abort()); c.on('page', (p) => p.on('pageerror', (e) => errors.push(String(e)))); return c; };
const shot = (p, n) => p.screenshot({ path: path.join(out, n + '.jpg'), type: 'jpeg', quality: 60 });
const host = await (await mk({ viewport: { width: 1366, height: 768 } })).newPage();
await host.goto(`${base}/#/host`); await sleep(800);
await host.locator('input').first().fill('000000'); await host.locator('input').first().press('Enter');
await host.getByText('Quiz Library').first().waitFor();
await sleep(600);
await host.locator('div, li, article').filter({ hasText: 'Long Text Check' }).filter({ has: host.getByRole('button', { name: /^Host/ }) }).last().getByRole('button', { name: /^Host/ }).click();
await host.getByText('GAME PIN').first().waitFor();
const pin = (await host.locator('header').innerText()).match(/PIN\s*(\d{6})/)[1];
const phoneOpts = { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true };
const players = [];
for (const n of ['Grace', 'Samuel']) {
  const p = await (await mk(phoneOpts)).newPage();
  await p.goto(`${base}/#/player`); await sleep(500);
  await p.locator('input').nth(0).fill(pin); await p.locator('input').nth(1).fill(n);
  await p.getByRole('button', { name: /join|play|go/i }).first().click().catch(async () => { await p.locator('input').nth(1).press('Enter'); });
  await p.getByText('Waiting for the host').first().waitFor({ timeout: 10000 });
  players.push(p);
}
await sleep(600); await shot(host, '1-host-lobby'); await shot(players[0], '2-phone-lobby');
await host.getByRole('button', { name: /START/ }).click();
const fit = (p) => p.evaluate(() => [...document.querySelectorAll('button[aria-label]')].map((btn) => { const t = btn.querySelector('span.flex-1'); if (!t) return null; const bb = btn.getBoundingClientRect(), tb = t.getBoundingClientRect(); return { text: btn.getAttribute('aria-label').slice(0, 20), inside: tb.left >= bb.left - 1 && tb.right <= bb.right + 1 && tb.top >= bb.top - 1 && tb.bottom <= bb.bottom + 1, hScroll: t.scrollWidth > t.clientWidth + 1 }; }).filter(Boolean));
const results = [];
for (let qn = 1; qn <= 2; qn++) {
  for (let i = 0; i < 40; i++) { if (await players[0].locator('button[aria-label]').count() && await players[0].locator('button[aria-label]').first().isVisible().catch(() => false)) break; await sleep(500); }
  await sleep(900);
  await shot(players[0], `q${qn}-phone`); await shot(host, `q${qn}-host`);
  const f = await fit(players[0]); results.push(...f); console.log(`Q${qn} phone keys:`, JSON.stringify(f));
  await players[0].locator('button[aria-label]').first().click().catch(() => {});
  await players[1].locator('button[aria-label]').nth(1).click().catch(() => {});
  // wait for reveal / advance
  for (let i = 0; i < 30; i++) { const nx = host.getByRole('button', { name: /^Next/ }); if (await nx.count()) { await sleep(400); await nx.first().click({ timeout: 1000 }).catch(() => {}); if (qn === 1) break; } await sleep(700); if (qn === 2 && i > 6) break; }
}
const bad = results.filter((r) => !r.inside || r.hScroll);
console.log(bad.length ? 'FAIL keys outside:' : 'PASS all answer keys keep their text inside', JSON.stringify(bad), '| page errors:', errors);
await b.close(); srv.kill(); process.exit(0);
