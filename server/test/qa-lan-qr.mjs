// LAN proof (2026-12-16): the raffle stage must show THIS laptop's address (not onrender.com) when opened over the LAN.
// Usage: node test/qa-lan-qr.mjs http://10.102.178.100:8080   (server running, PIN 000000). Deletes the test raffle.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8080';
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const out = path.resolve('test/qa-artifacts/lan');
fs.mkdirSync(out, { recursive: true });
const api = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: H, body: body ? JSON.stringify(body) : undefined });
  return r.json().catch(() => ({}));
};
await api('POST', '/api/raffle', { title: 'LAN QA draw', rangeMin: 100, rangeMax: 999 });
const active = await api('GET', '/api/raffle/active');
const id = active.raffle?.id || active.state?.id || active.id;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 160)));
  await page.goto(base + '/#/draw/stage', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2500);
  const text = await page.evaluate(() => document.body.innerText);
  await page.screenshot({ path: path.join(out, 'stage-lan.png') });
  const host = new URL(base).host;
  console.log('stage shows LAN host', host, ':', text.includes(host));
  console.log('stage still mentions onrender.com:', text.includes('onrender.com'));
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none');
  const poster = await browser.newPage({ viewport: { width: 794, height: 1123 } });
  await poster.goto(base + '/#/draw/poster', { waitUntil: 'networkidle' });
  await poster.waitForTimeout(1500);
  const ptext = await poster.evaluate(() => document.body.innerText);
  console.log('poster shows LAN host:', ptext.includes(host), '| mentions onrender.com:', ptext.includes('onrender.com'));
  await poster.screenshot({ path: path.join(out, 'poster-lan.png') });
} finally {
  await browser.close();
  if (id) await api('DELETE', `/api/raffle/${id}`);
}
