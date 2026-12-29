// Fit check: 80 players, long questions, long results, at laptop and TV sizes.
import { chromium } from 'playwright-core';
import { io } from 'socket.io-client';
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const PORT = 8103, base = `http://localhost:${PORT}`;
const out = path.resolve('test/qa-artifacts/fit'); fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', ['src/index.js'], { env: { ...process.env, PORT: String(PORT), DB_PATH: path.join(os.tmpdir(), `fit-${Date.now()}.db`), ADMIN_PIN: '000000', NODE_ENV: 'production' }, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let b;
try {
  for (let i = 0; i < 40; i++) { try { await fetch(base + '/healthz'); break; } catch { await sleep(500); } }
  const api = async (m, u, body) => (await fetch(base + u, { method: m, headers: { 'content-type': 'application/json', 'x-admin-pin': '000000' }, body: body ? JSON.stringify(body) : undefined })).json();
  const long = 'Because the leader must always put the needs of the whole team before his own comfort, even when nobody is watching';
  const prompt = 'In the story of Gideon, which of the following best explains why the Lord told him to send most of his army home before the battle against the Midianites, leaving only a very small company?';
  const made = await api('POST', '/api/quizzes', { title: 'Fit Check' });
  await api('PUT', `/api/quizzes/${made.id}`, { id: made.id, title: 'Fit Check', questions: [{ type: 'mc', prompt, time_limit: 20, points: 1000, options: [long, long + ' at all', 'Short', 'Medium length answer for this key'].map((text, i) => ({ text, correct: i === 0 })) }] });
  const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
  b = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 1366, height: 657 } });
  const host = await ctx.newPage();
  const errors = []; host.on('pageerror', (e) => errors.push(String(e)));
  await host.goto(`${base}/#/host`); await sleep(800);
  await host.locator('input').first().fill('000000'); await host.locator('input').first().press('Enter');
  await host.getByText('Quiz Library').first().waitFor();
  await sleep(600);
  await host.locator('div, li, article').filter({ hasText: 'Fit Check' }).filter({ has: host.getByRole('button', { name: /^Host/ }) }).last().getByRole('button', { name: /^Host/ }).click();
  await host.getByText('GAME PIN').first().waitFor();
  const pin = (await host.locator('header').innerText()).match(/PIN\s*(\d{6})/)[1];
  const socks = [];
  for (let i = 1; i <= 80; i++) {
    const s = io(base, { transports: ['websocket'], reconnection: false }); socks.push(s);
    await new Promise((ok, no) => s.on('connect', () => s.emit('player:join_pin', { pin, nickname: `Ranger Number ${i}` }, (r) => (r?.ok ? ok() : no(new Error(JSON.stringify(r)))))));
  }
  const check = async (name) => {
    for (const [w, h] of [[1366, 657], [1920, 1080]]) {
      await host.setViewportSize({ width: w, height: h }); await sleep(2500);
      const cut = await host.evaluate(() => { const bottoms = [...document.querySelectorAll('h1,h2,span,button,p')].filter((e) => e.offsetParent && e.textContent.trim()).map((e) => e.getBoundingClientRect().bottom); return Math.round(Math.max(...bottoms) - innerHeight); });
      console.log(`${name} ${w}x${h}: lowest item ${cut > 0 ? 'CUT by ' + cut + 'px' : 'fits'}`);
      await host.screenshot({ path: path.join(out, `${name}-${w}.png`) });
    }
  };
  await check('1-lobby');
  await host.getByRole('button', { name: /START/ }).click();
  await host.locator('h1').filter({ hasText: 'Gideon' }).waitFor({ timeout: 20000 });
  await check('2-question');
  for (const [i, s] of socks.entries()) s.emit('player:answer', { choice: i % 4, choiceIndex: i % 4 }, () => {});
  const next = host.getByRole('button', { name: /^Next/ });
  await next.first().waitFor({ timeout: 30000 }); await check('3-reveal');
  await next.first().click();
  await sleep(1500); await check('4-after');
  const finish = host.getByRole('button', { name: /Finish/ });
  if (await finish.count()) { await finish.click(); await sleep(1500); await check('5-results'); }
  console.log('page errors:', errors);
  socks.forEach((s) => s.close());
} catch (e) { console.log('FAILED:', e.message); process.exitCode = 1; } finally { await b?.close(); srv.kill(); process.exit(process.exitCode || 0); }
