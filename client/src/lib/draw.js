// Oscar Draw (raffle) - shared client helpers: API, guest address, QR, ticket memory.
import { useHost } from '../store/useHost.js';

// The ONE permanent address printed in the QR code. It has no raffle id in it:
// the server sends everyone to the newest raffle, so a printed poster never
// goes stale.  Override at build time with VITE_PUBLIC_URL only if the site moves.
// The QR, poster and short link follow the address the page was opened from (Render, the Cloudflare relay, or LAN).
export const SITE_URL = (import.meta.env.VITE_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : 'https://oscar-arena.onrender.com')).replace(/\/$/, '');
export const GUEST_URL = `${SITE_URL}/draw`;

export class DrawError extends Error {
  constructor(message, code, status) { super(message); this.code = code; this.status = status; }
}

async function call(path, { method = 'GET', body, admin = false, retries = 0 } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (admin) headers['x-admin-pin'] = useHost.getState().adminPin || '';
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new DrawError(data.error || 'Something went wrong.', data.code, res.status);
      return data;
    } catch (e) {
      // Only network failures are retried (hall wifi drops requests). A real answer from the server is final.
      if (e instanceof DrawError) throw e;
      lastErr = new DrawError('No connection. Check your network and try again.', 'NETWORK', 0);
      if (attempt < retries) await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
    }
  }
  throw lastErr;
}

// What the screen looks like is the same in every browser on one phone; the server pairs it with the network address.
function deviceShape() {
  try {
    const s = window.screen;
    const sides = [s.width, s.height].sort((a, b) => a - b).join('x');
    // Only what every browser on one phone agrees on (Firefox, Samsung and Chrome report touch points and fractions differently).
    return `${sides}|${Math.round(window.devicePixelRatio || 1)}`;
  } catch { return ''; }
}

export const drawApi = {
  // public
  device: (token) => call('/api/draw/device', { method: 'POST', body: { device: deviceShape(), token }, retries: 1 }),
  state: (full = false) => call(full ? '/api/draw/state?tickets=1' : '/api/draw/state', { retries: 2 }),
  register: (name, token, hp = '') => call('/api/draw/register', { method: 'POST', body: { name, token, hp, device: deviceShape() }, retries: 3 }),
  lookup: (token) => call('/api/draw/lookup', { method: 'POST', body: { token }, retries: 2 }),
  claim: (name, ticket, token) => call('/api/draw/claim', { method: 'POST', body: { name, ticket, token }, retries: 2 }),
  // host
  setOnePhone: (on) => call('/api/raffle/one-phone', { method: 'POST', body: { on }, admin: true }),
  addGuest: (id, name) => call(`/api/raffle/${id}/add`, { method: 'POST', body: { name }, admin: true }),
  create: (cfg) => call('/api/raffle', { method: 'POST', body: cfg, admin: true }),
  active: () => call('/api/raffle/active', { admin: true }),
  setStatus: (id, status) => call(`/api/raffle/${id}/status`, { method: 'POST', body: { status }, admin: true }),
  spin: (id) => call(`/api/raffle/${id}/spin`, { method: 'POST', admin: true }),
  redraw: (id) => call(`/api/raffle/${id}/redraw`, { method: 'POST', admin: true }),
  removeEntry: (id, eid) => call(`/api/raffle/${id}/entries/${eid}/remove`, { method: 'POST', admin: true }),
  restoreEntry: (id, eid) => call(`/api/raffle/${id}/entries/${eid}/restore`, { method: 'POST', admin: true }),
  restore: (snapshot) => call('/api/raffle/restore', { method: 'POST', body: snapshot, admin: true }),
  remove: (id) => call(`/api/raffle/${id}`, { method: 'DELETE', admin: true }),
  backup: (id) => call(`/api/raffle/${id}/backup`, { admin: true }),
};

/** Download a host-only file (needs the admin PIN header, so a plain link will not work). */
export async function downloadHostFile(path, filename) {
  const res = await fetch(path, { headers: { 'x-admin-pin': useHost.getState().adminPin || '' } });
  if (!res.ok) throw new DrawError('Could not download the file.', 'DOWNLOAD', res.status);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---- QR (SVG is crisp at any size: projector and paper) ----
export async function qrSvg(text = GUEST_URL) {
  // Loaded on demand so the guest phones never download the QR library.
  const { default: QRCode } = await import('qrcode');
  const svg = await QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'H', margin: 1, color: { dark: '#0B1B3B', light: '#FFFFFF' } });
  return svg.replace(/<svg /, '<svg style="width:100%;height:100%;display:block" ');
}

// ---- this phone's own ticket (so reopening the page shows the same number) ----
const KEY = 'oscar_draw_ticket_v1';
export const ticketMemory = {
  load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } },
  save(t) { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* private mode */ } },
  clear() { try { localStorage.removeItem(KEY); } catch { /* ignore */ } },
};

export function newToken() {
  try {
    if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
  } catch { /* old browser */ }
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export const padTicket = (n) => String(n ?? '').padStart(3, '0');
export const ordinalOf = (n) => ({ 1: '1st', 2: '2nd', 3: '3rd' }[n] || `${n}th`);

// ---- host autosave: the latest backup lives on the host's own device too ----
const BK = 'oscar_draw_autosave_v1';
export const autosave = {
  save(snapshot) { try { localStorage.setItem(BK, JSON.stringify({ at: Date.now(), snapshot })); } catch { /* full */ } },
  load() { try { return JSON.parse(localStorage.getItem(BK) || 'null'); } catch { return null; } },
};
