// Renders /#/draw/poster to a real A4 PDF and counts pages. Usage: node test/qa-poster.mjs [baseUrl]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://localhost:8080';
const out = path.resolve('test/qa-artifacts/draw');
fs.mkdirSync(out, { recursive: true });
const candidates = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
];
const exe = candidates.find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });
const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
await page.goto(`${base}/#/draw/poster`, { waitUntil: 'networkidle' });
await page.waitForSelector('.poster svg', { timeout: 15000 });
await page.screenshot({ path: path.join(out, 'poster-screen.png'), fullPage: true });
await page.emulateMedia({ media: 'print' });
const pdfPath = path.join(out, 'poster.pdf');
await page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true });
const buf = fs.readFileSync(pdfPath).toString('latin1');
const pages = (buf.match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log('PDF pages:', pages, 'bytes:', fs.statSync(pdfPath).size, 'browser:', exe);
await browser.close();
