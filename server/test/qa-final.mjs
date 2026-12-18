// Final check: quiz TV window, QR decode, PDF, one phone across two browsers, 1000 tickets, icons/splash.
// Usage (from server/): node test/qa-final.mjs  (starts its own temp server on 8097)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const req = createRequire(path.join(os.tmpdir(), 'qrdec', 'x.js'));
const jsQR = req('jsqr');
const { PNG } = req('pngjs');
const base = 'http://localhost:8097';
const out = path.resolve('test/qa-artifacts/final');
fs.mkdirSync(out, { recursive: true });
const db = path.join(os.tmpdir(), `qa-final-${Date.now()}.db`);
const srv = spawn('node', ['src/index.js'], { env: { ...process.env, PORT: '8097', DB_PATH: db, ADMIN_PIN: '000000', DRAW_SPIN_MS: '4000', NODE_ENV: 'production' }, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const api = async (m, u, b) => { const r = await fetch(base + u, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${m} ${u} ${r.status} ${JSON.stringify(j)}`); return j; };
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const errors = [];
let browser;
const decode = (buf) => { const p = PNG.sync.read(buf); return jsQR(new Uint8ClampedArray(p.data), p.width, p.height)?.data || null; };
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log(`FAILED ${name}:`, e.message.split('\n')[0]); } };
try {
  await sleep(2500);
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const newCtx = async (opts) => {
    const c = await browser.newContext({ serviceWorkers: 'block', ...opts });
    await c.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    c.on('page', (p) => p.on('pageerror', (e) => errors.push(String(e))));
    return c;
  };
  const hostCtx = await newCtx({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
  const host = await hostCtx.newPage();

  await step('quiz tv', async () => {
    await host.goto(`${base}/#/host`);
    await host.locator('input').first().fill('000000');
    await host.locator('input').first().press('Enter');
    await sleep(2000);
    await host.getByRole('button', { name: /^Host/ }).first().click();
    await host.getByText('GAME PIN').first().waitFor({ timeout: 10000 });
    const pin = (await host.locator('header').innerText()).match(/PIN\s+(\d{6})/)[1];
    await host.screenshot({ path: path.join(out, '1-host-lobby.png') });
    const [printed] = await Promise.all([hostCtx.waitForEvent('page'), host.getByText('Print QR code').click()]);
    await printed.waitForSelector('.qr svg');
    console.log('print sheet QR ->', decode(await printed.locator('.qr').screenshot()));
    console.log('print sheet shows PIN:', (await printed.locator('body').innerText()).includes(pin));
    await printed.screenshot({ path: path.join(out, '2-print.png'), fullPage: true });
    await printed.close();
    const [tv] = await Promise.all([hostCtx.waitForEvent('page'), host.getByText('Project to TV').click()]);
    await tv.setViewportSize({ width: 1920, height: 1080 });
    await tv.getByText('GAME PIN').first().waitFor({ timeout: 10000 });
    console.log('tv lobby has host buttons:', await tv.locator('button').count());

    const playerCtx = await newCtx({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const player = await playerCtx.newPage();
    await player.goto(`${base}/#/player`);
    await player.locator('input').nth(0).fill(pin);
    await player.locator('input').nth(1).fill('Grace');
    await player.locator('input').nth(1).press('Enter');
    await sleep(2000);
    await tv.screenshot({ path: path.join(out, '3-tv-lobby.png') });
    await host.getByRole('button', { name: /START/ }).click();
    await sleep(7000);
    await tv.screenshot({ path: path.join(out, '4-tv-question.png') });
    console.log('tv question has host buttons:', await tv.locator('button').count());
    // Closing the TV window must not end the game (server host-loss timer is 30 s).
    await tv.close();
    await sleep(33000);
    console.log('game survives closing the TV window:', !/Session Ended|FULL RESULTS/i.test(await host.locator('body').innerText()));
    await host.getByRole('button', { name: 'End session' }).click();
    await sleep(1500);
    await playerCtx.close();
  });

  let id;
  await step('one phone, two browsers', async () => {
    await api('POST', '/api/raffle', { title: 'Final check', rangeMin: 1000, rangeMax: 2999, prizes: [{ position: 1, label: 'Grand Prize' }, { position: 2, label: 'Second Prize' }, { position: 3, label: 'Third Prize' }], drawOrder: [3, 2, 1] });
    id = (await api('GET', '/api/raffle/active')).state.id;
    await api('POST', '/api/raffle/one-phone', { on: true });
    const phone = { viewport: { width: 360, height: 800 }, hasTouch: true, deviceScaleFactor: 3 };
    const a = await (await newCtx(phone)).newPage();
    await a.goto(`${base}/draw`);
    await a.locator('#draw-name').fill('Ada Obi');
    await a.locator('#draw-name').press('Enter');
    await sleep(2000);
    const b = await (await newCtx({ ...phone, deviceScaleFactor: 2.75 })).newPage();
    await b.goto(`${base}/draw`);
    await sleep(2500);
    console.log('second browser sees the name form:', await b.locator('#draw-name').count(), '| blocked message:', await b.getByText('This phone already has a ticket').count());
    await b.screenshot({ path: path.join(out, '5-second-browser.png') });
    const added = await api('POST', `/api/raffle/${id}/add`, { name: 'Ben Eze' });
    const anon = await fetch(`${base}/api/raffle/${id}/add`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"name":"X Y"}' });
    console.log('host add ticket:', added.entry.ticket, '| without PIN status:', anon.status);
  });

  await step('1000 tickets + pdf', async () => {
    for (let i = 0; i < 1000; i++) {
      const body = JSON.stringify({ name: `Guest Number${i}`, token: 'qf' + String(i).padStart(5, '0') + 'x'.repeat(14), hp: '' });
      let r = await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
      while (r.status === 429) { await sleep(5000); r = await fetch(base + '/api/draw/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body }); }
      if (!r.ok) throw new Error('register ' + r.status);
    }
    const tv = await (await newCtx({ viewport: { width: 1920, height: 1080 } })).newPage();
    await tv.goto(`${base}/#/draw/stage/tv`);
    await sleep(1500);
    await tv.getByText('Next').click();
    await sleep(3000);
    await tv.screenshot({ path: path.join(out, '6-wall-1000.png') });
    await host.goto(`${base}/#/host/raffle`);
    await sleep(3000);
    const [dl] = await Promise.all([host.waitForEvent('download'), host.getByText('List (PDF)').click()]);
    await dl.saveAs(path.join(out, 'report.pdf'));
    const pdf = fs.readFileSync(path.join(out, 'report.pdf'), 'latin1');
    console.log('pdf header ok:', pdf.startsWith('%PDF'), 'pages:', (pdf.match(/\/Type \/Page /g) || []).length, 'has Ada:', pdf.includes('Ada Obi'));
  });

  await step('splash + icons', async () => {
    const p = await (await newCtx({ viewport: { width: 390, height: 844 } })).newPage();
    await p.route(/assets\/.*\.js$/, (r) => r.abort());
    await p.goto(base);
    await sleep(1000);
    await p.screenshot({ path: path.join(out, '7-splash.png') });
    const m = await (await fetch(`${base}/manifest.webmanifest`)).json();
    console.log('manifest:', m.display, JSON.stringify(m.display_override), 'icons', m.icons.length);
  });
  console.log('page errors:', errors.length, errors.slice(0, 4));
} finally {
  await browser?.close();
  srv.kill();
}
