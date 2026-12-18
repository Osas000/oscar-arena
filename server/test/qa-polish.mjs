// Polish + bug-fix check. Runs a full quiz game (host + 2 phones), then the two reported bugs:
//  1) after a game ends (or the host ends it), tapping PLAY again must show the join form, not a "See you" screen
//  2) a phone that had a raffle ticket must NOT be auto-registered into a NEW raffle
// Usage (from server/): node test/qa-polish.mjs   (starts its own temp server on 8101, needs `npm run build -w client` first)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const base = 'http://localhost:8101';
const out = path.resolve('test/qa-artifacts/polish');
fs.mkdirSync(out, { recursive: true });
const srv = spawn('node', ['src/index.js'], { env: { ...process.env, PORT: '8101', DB_PATH: path.join(os.tmpdir(), `polish-${Date.now()}.db`), ADMIN_PIN: '000000', NODE_ENV: 'production' }, stdio: ['ignore', 'ignore', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const api = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${m} ${u} ${r.status} ${JSON.stringify(j)}`); return j; };
const errors = [];
const results = [];
const check = (name, ok) => { results.push([name, ok]); console.log(ok ? '  PASS' : '  FAIL', name); };
let browser;
try {
  await sleep(2500);
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const newCtx = async (o) => { const c = await browser.newContext({ serviceWorkers: 'block', ...o }); await c.route(/^https?:\/\/(?!localhost)/, (r) => r.abort()); c.on('page', (p) => { p.on('pageerror', (e) => errors.push(String(e))); }); return c; };
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  const hostCtx = await newCtx({ viewport: { width: 1366, height: 768 } });
  const host = await hostCtx.newPage();
  const shot = (p, n) => p.screenshot({ path: path.join(out, n + '.png') });
  const has = async (p, t) => (await p.locator('body').innerText()).includes(t);

  // ---- static screens ----
  const guest0 = await (await newCtx(phone)).newPage();
  await guest0.goto(`${base}/`); await sleep(1500); await shot(guest0, '01-landing');
  await guest0.goto(`${base}/#/player`); await sleep(800); await shot(guest0, '02-join');
  await host.goto(`${base}/#/host`); await sleep(1000); await shot(host, '03-host-login');
  await host.locator('input').first().fill('000000'); await host.locator('input').first().press('Enter');
  await host.getByText('Quiz Library').first().waitFor({ timeout: 10000 }); await sleep(600); await shot(host, '04-dashboard');

  // ---- game 1: play it all the way ----
  const startGame = async () => {
    await host.getByRole('button', { name: /^Host/ }).first().click();
    await host.getByText('GAME PIN').first().waitFor({ timeout: 10000 });
    return (await host.locator('header').innerText()).match(/PIN\s*(\d{6})/)[1];
  };
  const join = async (page, pin, name) => {
    await page.goto(`${base}/#/player`);
    await page.locator('input').nth(0).fill(pin);
    await page.locator('input').nth(1).fill(name);
    await page.locator('input').nth(1).press('Enter');
    await page.getByText('Waiting for the host').first().waitFor({ timeout: 10000 });
  };
  const pin = await startGame();
  const p1 = await (await newCtx(phone)).newPage();
  const p2 = await (await newCtx(phone)).newPage();
  await join(p1, pin, 'Grace'); await join(p2, pin, 'Samuel');
  await sleep(800); await shot(host, '05-host-lobby'); await shot(p1, '06-player-lobby');
  await host.getByRole('button', { name: /START/ }).click();
  await sleep(1800); await shot(p1, '07-player-countdown'); await shot(host, '08-host-countdown');
  const seen = new Set();
  const snap = async (key, page, n) => { if (!seen.has(key)) { seen.add(key); await shot(page, n); } };
  let finished = false;
  for (let i = 0; i < 90 && !finished; i++) {
    for (const [pg, idx] of [[p1, 0], [p2, 1]]) {
      const tile = pg.locator('button[aria-label]').nth(idx);
      if (await tile.count() && await tile.isVisible().catch(() => false) && !(await has(pg, 'Answer locked in'))) { await snap('q-p', pg, '09-player-question'); await snap('q-h', host, '10-host-question'); await tile.click({ timeout: 1500 }).catch(() => {}); }
    }
    if (await has(p1, 'Correct!') || await has(p1, 'Not quite')) { await snap('rev-p', p1, '11-player-reveal'); await snap('rev-h', host, '12-host-reveal'); }
    if (await has(p1, 'Leaderboard')) { await snap('sb-p', p1, '13-player-leaderboard'); await snap('sb-h', host, '14-host-leaderboard'); }
    if (await has(host, 'PODIUM')) { await sleep(2500); await snap('pod-h', host, '15-host-podium'); await snap('pod-p', p1, '16-player-podium'); await host.getByRole('button', { name: /Finish/ }).click(); }
    if (await has(host, 'FULL RESULTS')) { await sleep(1500); await shot(host, '17-host-results'); await shot(p1, '18-player-done'); finished = true; break; }
    const nx = host.getByRole('button', { name: /^Next/ });
    if (await nx.count()) await nx.first().click({ timeout: 1000 }).catch(() => {});
    await sleep(1000);
  }
  check('game 1 reached FULL RESULTS', finished);
  check('player sees a final rank', /CHAMPION|You came/.test(await p1.locator('body').innerText()));
  await p1.getByRole('button', { name: /Back to start/ }).click();
  await p1.getByText('PLAY').first().waitFor({ timeout: 6000 });
  await p1.getByText('PLAY').first().click();
  await sleep(1200);
  check('BUG 1a: PLAY after a finished game shows the join form', await has(p1, 'GAME PIN') && !(await has(p1, 'See you at the next game')));
  await shot(p1, '19-play-again-join');
  console.log('step: host back to dashboard');
  await host.getByRole('button', { name: /Back to Dashboard/ }).click();
  await host.getByText('Quiz Library').first().waitFor({ timeout: 10000 });

  // ---- game 2: host ends the session in the lobby ----
  const pin2 = await startGame();
  console.log('step: p2 back to start');
  await p2.getByRole('button', { name: /Back to start/ }).click();
  console.log('step: p2 join');
  await join(p2, pin2, 'Samuel');
  console.log('step: host end session');
  await host.getByRole('button', { name: 'End session' }).click();
  await p2.getByText('Session Ended').first().waitFor({ timeout: 10000 });
  await shot(p2, '20-player-session-ended');
  check('host-ended session reaches the phone', true);
  await p2.getByRole('button', { name: /Try again/ }).click();
  await p2.getByText('PLAY').first().waitFor({ timeout: 6000 });
  await p2.getByText('PLAY').first().click();
  await sleep(1200);
  check('BUG 1b: PLAY after a host-ended session shows the join form', await has(p2, 'GAME PIN') && !(await has(p2, 'See you at the next game')));
  await p2.reload(); await sleep(1500);
  check('refresh keeps the join form (no stale ended screen)', await has(p2, 'GAME PIN'));

  // ---- bug 2: ticket must not carry into a NEW raffle ----
  await api('POST', '/api/raffle', { title: 'Raffle One', rangeMin: 100, rangeMax: 999, prizes: [{ position: 1, label: 'Grand Prize' }], drawOrder: [1] });
  const g = await (await newCtx(phone)).newPage();
  await g.goto(`${base}/draw`); await g.locator('#draw-name').fill('Ada Obi'); await g.locator('#draw-name').press('Enter');
  await g.getByText('Your ticket').first().waitFor({ timeout: 10000 });
  await shot(g, '21-guest-ticket');
  await api('POST', '/api/raffle', { title: 'Raffle Two', rangeMin: 100, rangeMax: 999, prizes: [{ position: 1, label: 'Grand Prize' }], drawOrder: [1] });
  await sleep(1500);
  await g.reload(); await sleep(3000);
  check('BUG 2: same phone, NEW raffle -> name form, not an auto ticket', (await g.locator('#draw-name').count()) === 1 && !(await has(g, 'Your ticket')));
  await shot(g, '22-guest-new-raffle');
  await g.locator('#draw-name').fill('Ada Obi'); await g.locator('#draw-name').press('Enter');
  await g.getByText('Your ticket').first().waitFor({ timeout: 10000 });
  check('can register again in the new raffle', true);
} catch (e) {
  console.log('SCRIPT ERROR:', e.message.split('\n')[0]);
  for (const pg of browser.contexts().flatMap((c) => c.pages())) { try { console.log('PAGE', pg.url(), '|', (await pg.locator('body').innerText()).replace(/\s+/g,' ').slice(0,160)); } catch {} }
  results.push(['script error', false]);
} finally {
  console.log('page errors:', errors.length, errors.slice(0, 3));
  console.log(results.every(([, ok]) => ok) ? 'ALL PASS' : 'SOME FAILED');
  await browser?.close();
  srv.kill();
}
