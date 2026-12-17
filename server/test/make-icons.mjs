// Renders the PWA icons (branded tile: navy gradient, gold ring, Rangers logo) with the installed Chrome.
// Usage (from server/): node test/make-icons.mjs
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const pub = path.resolve('../client/public');
const logo = `data:image/png;base64,${fs.readFileSync(path.join(pub, 'rangers-logo.png')).toString('base64')}`;
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, headless: true });

// kind: 'any' = rounded tile on a transparent corner; 'full' = square, edge to edge (maskable + iOS)
const html = (size, kind) => `<html><body style="margin:0;background:transparent">
<div style="width:${size}px;height:${size}px;position:relative;overflow:hidden;
  border-radius:${kind === 'any' ? size * 0.22 : 0}px;
  background:radial-gradient(circle at 50% 28%,#1c4a9e 0%,#0b1b3b 55%,#050d22 100%)">
  <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,rgba(255,184,28,.22) 0%,transparent 55%)"></div>
  <div style="position:absolute;left:50%;top:50%;width:${size * (kind === 'any' ? 0.74 : 0.6)}px;height:${size * (kind === 'any' ? 0.74 : 0.6)}px;transform:translate(-50%,-50%);
    border-radius:50%;border:${Math.max(2, size * 0.018)}px solid #FFB81C;box-shadow:0 0 ${size * 0.06}px rgba(255,184,28,.55), inset 0 0 ${size * 0.05}px rgba(255,184,28,.25)"></div>
  <img src="${logo}" style="position:absolute;left:50%;top:50%;width:${size * (kind === 'any' ? 0.56 : 0.45)}px;height:${size * (kind === 'any' ? 0.56 : 0.45)}px;transform:translate(-50%,-50%);object-fit:contain;filter:drop-shadow(0 ${size * 0.01}px ${size * 0.03}px rgba(0,0,0,.45))">
</div></body></html>`;

const jobs = [['icon-192.png', 192, 'any'], ['icon-512.png', 512, 'any'], ['icon-maskable-512.png', 512, 'full'], ['apple-touch-180.png', 180, 'full']];
for (const [file, size, kind] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(html(size, kind));
  await page.waitForLoadState('load');
  await page.screenshot({ path: path.join(pub, 'icons', file), omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log('wrote', file);
}
await browser.close();
