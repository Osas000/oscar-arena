// The laptop's TV remote must move the TV window on and make it full screen without touching it.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

const base = 'http://localhost:8099';
const srv = spawn('node', ['src/index.js'], { env: { ...process.env, PORT: '8099', DB_PATH: path.join(os.tmpdir(), `remote-${Date.now()}.db`), ADMIN_PIN: '000000', NODE_ENV: 'production' }, stdio: ['ignore', 'ignore', 'inherit'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = path.resolve('test/qa-artifacts/remote');
fs.mkdirSync(out, { recursive: true });
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
let browser;
try {
  await sleep(2500);
  await fetch(`${base}/api/raffle`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-pin': '000000' }, body: JSON.stringify({ title: 'Remote', rangeMin: 100, rangeMax: 999, prizes: [{ position: 1, label: 'P' }], drawOrder: [1] }) });
  browser = await chromium.launch({ executablePath: exe, headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: 'block' });
  await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await ctx.addInitScript(() => { // headless has no speakers: record what would be spoken
    window.__spoken = [];
    try { const s = window.speechSynthesis; const orig = s.speak.bind(s); s.speak = (u) => { window.__spoken.push({ text: u.text, pitch: u.pitch, rate: u.rate, voice: u.voice && u.voice.name }); try { orig(u); } catch { /* none */ } }; } catch { /* none */ }
  });
  const errors = [];
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(String(e))));
  const host = await ctx.newPage();
  await host.goto(`${base}/#/host`);
  await host.locator('input').first().fill('000000');
  await host.locator('input').first().press('Enter');
  await sleep(1500);
  const full = (p) => p.evaluate(() => Boolean(document.fullscreenElement));
  for (const kind of ['raffle', 'quiz']) {
    if (kind === 'raffle') await host.goto(`${base}/#/host/raffle`);
    else { await host.goto(`${base}/#/host`); await host.getByRole('button', { name: /^Host/ }).first().click(); }
    await sleep(2500);
    const [tv] = await Promise.all([ctx.waitForEvent('page'), host.getByRole('button', { name: /Project to TV/ }).click()]);
    await sleep(2500);
    if (kind === 'raffle') {
      // Say-welcome-again: the voice is spoken again (deep pitch) and the words are written out again from the first word.
      await tv.evaluate(() => { window.__mark = document.querySelector('h1'); window.__spoken.length = 0; });
      await host.getByRole('button', { name: /Say welcome again/ }).click();
      await sleep(600);
      const re = await tv.evaluate(() => ({ spoken: window.__spoken.slice(), newH1: document.querySelector('h1') !== window.__mark, firstWordHidden: getComputedStyle(document.querySelector('h1 span')).opacity }));
      console.log('raffle: welcome spoken again:', re.spoken.length === 1, '| pitch:', re.spoken[0]?.pitch, 'rate:', re.spoken[0]?.rate, '| text re-written:', re.newH1);
      await host.getByRole('button', { name: /Sound on/ }).click();
      await sleep(400);
      console.log('raffle: remote sound toggle shows off:', await host.getByRole('button', { name: /Sound off/ }).count() === 1);
      await host.getByRole('button', { name: /Sound off/ }).click();
      await host.getByRole('button', { name: /^Next/ }).click();
      await sleep(2500);
      console.log('raffle: remote Next leaves the welcome page:', await tv.getByText('Scan to join').count() === 1);
      console.log('raffle: Next and Say-welcome hidden after Next:', await host.getByRole('button', { name: /^Next/ }).count() === 0 && await host.getByRole('button', { name: /Say welcome again/ }).count() === 0);
    }
    await host.screenshot({ path: path.join(out, `${kind}-laptop.png`) });
    await host.getByRole('button', { name: /Full screen on/ }).click();
    await sleep(1200);
    console.log(`${kind}: TV full screen from the laptop:`, await full(tv), '| laptop stayed normal:', !(await full(host)));
    await host.getByRole('button', { name: /Full screen on/ }).click();
    await sleep(1200);
    console.log(`${kind}: full screen off again:`, !(await full(tv)));
    await host.getByRole('button', { name: /Close TV/ }).click();
    await sleep(800);
    console.log(`${kind}: TV closed:`, tv.isClosed());
  }
  console.log('page errors:', errors.length, errors.slice(0, 3));
} finally {
  await browser?.close();
  srv.kill();
}
