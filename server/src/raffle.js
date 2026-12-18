// OSCAR DRAW - live raffle for the launch event.
//
// Server-authoritative: the server assigns the random ticket numbers and picks
// every winner (crypto randomness). The big-screen animation is theatre; the
// result is decided and recorded BEFORE it plays, and cannot be influenced from
// any screen.
//
// Rooms (Socket.IO):
//   raffle:<id>      guests   -> only PUBLIC state (count, revealed winners)
//   raffle-s:<id>    stage + host remote -> also draw:spin with the final ticket
//   entry:<token>    one guest's phone    -> draw:won after the reveal
import crypto from 'node:crypto';
import { getOnePhone } from './settings.js';
import { db } from './db.js';
import { uuid } from './config.js';

// ---------------------------------------------------------------- emitter
let emit = () => {};
export const setRaffleEmitter = (fn) => { emit = fn; };
export const rooms = {
  guests: (id) => `raffle:${id}`,
  stage: (id) => `raffle-s:${id}`,
  entry: (token) => `entry:${token}`,
};

// ---------------------------------------------------------------- helpers
export class RaffleError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const PRIZE_NAMES = { 1: 'First prize', 2: 'Second prize', 3: 'Third prize' };
export const ordinal = (n) => ({ 1: '1st', 2: '2nd', 3: '3rd' }[n] || `${n}th`);

/** Clean a guest's name. Returns the cleaned name or throws RaffleError('BAD_NAME'). */
export function cleanName(raw) {
  let s = String(raw ?? '').normalize('NFC');
  s = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ''); // control + bidi
  s = s.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim();
  if (s.length < 2) throw new RaffleError('BAD_NAME', 'Please type your name (at least 2 letters).');
  if (s.length > 30) s = s.slice(0, 30).trim();
  if (!/[\p{L}\p{N}]/u.test(s)) throw new RaffleError('BAD_NAME', 'Please type your real name.');
  return s;
}

const validToken = (t) => typeof t === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(t);

// reveal times of draws in the last seconds: a draw is HIDDEN from public state
// until its animation has finished (so nobody learns the winner early).
const pendingReveal = new Map(); // drawId -> epoch ms
const busyUntil = new Map(); // raffleId -> epoch ms (blocks double-press of SPIN)
const isRevealed = (drawId) => !(pendingReveal.get(drawId) > Date.now());

const parseOrder = (raffle) => {
  try {
    const a = JSON.parse(raffle.draw_order);
    if (Array.isArray(a) && a.length) return a.map(Number);
  } catch { /* fall through */ }
  return [3, 2, 1];
};

// ------------------------------------------------------------------ reads
export function getRaffle(id) {
  return db.prepare('SELECT * FROM raffles WHERE id = ?').get(id) || null;
}

/** The raffle the permanent QR points at: the newest one. */
export function getActive() {
  return db.prepare('SELECT * FROM raffles ORDER BY created_at DESC, rowid DESC LIMIT 1').get() || null;
}

function prizesOf(id) {
  return db.prepare('SELECT position, label FROM raffle_prizes WHERE raffle_id = ? ORDER BY position').all(id);
}

function entryRows(id) {
  return db.prepare('SELECT * FROM raffle_entries WHERE raffle_id = ? ORDER BY created_at, rowid').all(id);
}

function drawRows(id) {
  return db.prepare('SELECT * FROM raffle_draws WHERE raffle_id = ? ORDER BY created_at, rowid').all(id);
}

/** Entries still allowed to win: not removed, not already a winner, not marked absent. */
function eligibleEntries(id) {
  return db.prepare(`
    SELECT e.* FROM raffle_entries e
    WHERE e.raffle_id = ? AND e.removed = 0
      AND e.id NOT IN (SELECT entry_id FROM raffle_draws WHERE raffle_id = ?)
    ORDER BY e.rowid`).all(id, id);
}

/**
 * What guests, the stage and the remote may see. Hides a winner until revealed.
 * `tickets` (the numbers still in the hat, no names) is only sent to the big screen / host remote, not to 500 phones.
 */
export function publicState(id, { tickets = false } = {}) {
  const r = getRaffle(id);
  if (!r) return null;
  const order = parseOrder(r);
  const prizes = prizesOf(id);
  const entries = entryRows(id);
  const draws = drawRows(id);
  const byId = new Map(entries.map((e) => [e.id, e]));
  const winners = draws
    .filter((d) => d.status === 'won' && isRevealed(d.id))
    .map((d) => ({ position: d.prize_position, ticket: byId.get(d.entry_id)?.ticket, name: byId.get(d.entry_id)?.name }));
  const wonPositions = new Set(draws.filter((d) => d.status === 'won').map((d) => d.prize_position));
  const nextPrize = order.find((p) => !wonPositions.has(p)) ?? null;
  return {
    id: r.id,
    title: r.title,
    status: r.status,
    rangeMin: r.range_min,
    rangeMax: r.range_max,
    count: entries.filter((e) => !e.removed).length,
    capacity: r.range_max - r.range_min + 1,
    prizes: prizes.map((p) => ({ position: p.position, label: p.label })),
    drawOrder: order,
    winners,
    nextPrize,
    complete: nextPrize === null,
    spinning: (busyUntil.get(id) || 0) > Date.now(),
    ...(tickets ? { tickets: eligibleEntries(id).map((e) => e.ticket).sort((a, b) => a - b) } : {}),
  };
}

const broadcast = (id) => {
  const st = publicState(id);
  if (!st) return;
  emit(rooms.guests(id), 'raffle:state', st);
  emit(rooms.stage(id), 'raffle:state', publicState(id, { tickets: true }));
};

// While 500 guests are registering, pushing the full state to every phone after
// EACH registration would be O(n^2). Registrations are batched into one push per
// 400 ms; status changes, removals and draw reveals still go out immediately.
const bcTimers = new Map();
function scheduleBroadcast(id, ms = 400) {
  if (bcTimers.has(id)) return;
  const t = setTimeout(() => { bcTimers.delete(id); broadcast(id); }, ms);
  if (t.unref) t.unref();
  bcTimers.set(id, t);
}

// ----------------------------------------------------------------- create
export function createRaffle({ title, rangeMin = 100, rangeMax = 999, prizes, drawOrder } = {}) {
  const t = String(title || '').replace(/\s+/g, ' ').trim();
  if (!t) throw new RaffleError('BAD_INPUT', 'Give the raffle a title.');
  const lo = Number(rangeMin); const hi = Number(rangeMax);
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || lo < 1 || hi > 99999 || hi - lo < 9) {
    throw new RaffleError('BAD_INPUT', 'Ticket range must hold at least 10 numbers.');
  }
  let list = Array.isArray(prizes) && prizes.length
    ? prizes.map((p, i) => ({ position: Number(p.position ?? i + 1), label: String(p.label || '').trim().slice(0, 60) }))
    : [1, 2, 3].map((n) => ({ position: n, label: PRIZE_NAMES[n] }));
  list = list.map((p) => ({ ...p, label: p.label || PRIZE_NAMES[p.position] || `Prize ${p.position}` }));
  const positions = list.map((p) => p.position);
  if (new Set(positions).size !== positions.length || positions.some((n) => !Number.isInteger(n) || n < 1 || n > 20)) {
    throw new RaffleError('BAD_INPUT', 'Prize positions must be unique numbers from 1 to 20.');
  }
  // Default: draw the LAST place first so the grand prize is the climax.
  const order = Array.isArray(drawOrder) && drawOrder.length
    ? drawOrder.map(Number)
    : [...positions].sort((a, b) => b - a);
  if (order.length !== positions.length || order.some((n) => !positions.includes(n))) {
    throw new RaffleError('BAD_INPUT', 'Draw order must list every prize once.');
  }
  const id = uuid();
  db.transaction(() => {
    db.prepare('INSERT INTO raffles (id, title, range_min, range_max, draw_order) VALUES (?, ?, ?, ?, ?)')
      .run(id, t, lo, hi, JSON.stringify(order));
    const ins = db.prepare('INSERT INTO raffle_prizes (raffle_id, position, label) VALUES (?, ?, ?)');
    for (const p of list) ins.run(id, p.position, p.label);
  })();
  return publicState(id);
}

// ------------------------------------------------------------- registration
// Older databases lack the column; adding it twice just throws, which is fine.
try { db.exec('ALTER TABLE raffle_entries ADD COLUMN device_key TEXT'); } catch { /* already there */ }

function pickFreeTicket(raffle) {
  const used = new Set(db.prepare('SELECT ticket FROM raffle_entries WHERE raffle_id = ?').all(raffle.id).map((r) => r.ticket));
  const free = [];
  for (let n = raffle.range_min; n <= raffle.range_max; n++) if (!used.has(n)) free.push(n);
  if (!free.length) throw new RaffleError('FULL', 'All tickets have been given out.');
  return free[crypto.randomInt(free.length)];
}

const entryView = (e) => ({ id: e.id, name: e.name, ticket: e.ticket, token: e.token });

const deviceKeyOf = (device, ip) => (device && ip
  ? crypto.createHash('sha256').update(`${ip}|${String(device).slice(0, 120)}`).digest('hex')
  : null);

/**
 * Before the sign-up form is shown: does this phone (network address + screen) already hold a ticket in the active raffle?
 * Only a masked first name comes back, never the ticket, so nobody can read another person's number.
 */
export function deviceStatus({ device, ip, token } = {}) {
  const raffle = getActive();
  const key = deviceKeyOf(device, ip);
  if (!raffle || !key || !getOnePhone()) return { used: false };
  const rows = db.prepare('SELECT name, token FROM raffle_entries WHERE raffle_id = ? AND removed = 0 AND device_key = ?').all(raffle.id, key);
  if (!rows.length || rows.some((r) => r.token === token)) return { used: false };
  const parts = rows[0].name.split(' ');
  const masked = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : `${parts[0].slice(0, 1)}***`;
  return { used: true, name: masked };
}

/**
 * Register a guest. One phone (token) = one ticket: registering again returns
 * the SAME ticket. Runs in one transaction so two guests can never get the same
 * number.
 */
export function register({ raffleId, name, token, hp, device, ip } = {}) {
  if (hp) throw new RaffleError('BAD_INPUT', 'Could not register. Please try again.'); // honeypot
  const raffle = raffleId ? getRaffle(raffleId) : getActive();
  if (!raffle) throw new RaffleError('NO_RAFFLE', 'The raffle has not started yet.');
  const tok = validToken(token) ? token : crypto.randomBytes(18).toString('base64url');

  const existing = db.prepare('SELECT * FROM raffle_entries WHERE raffle_id = ? AND token = ?').get(raffle.id, tok);
  if (existing) {
    if (existing.removed) throw new RaffleError('REMOVED', 'This entry was removed by the host.');
    return { entry: entryView(existing), existing: true, state: publicState(raffle.id) };
  }
  if (raffle.status !== 'open') throw new RaffleError('CLOSED', 'Registration is closed.');
  const clean = cleanName(name);
  // One name once, and one phone once even from a second browser (same network address + same screen).
  const same = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const live = db.prepare('SELECT name, device_key FROM raffle_entries WHERE raffle_id = ? AND removed = 0').all(raffle.id);
  const deviceKey = deviceKeyOf(device, ip);
  if (deviceKey && getOnePhone() && live.some((e) => e.device_key === deviceKey)) {
    throw new RaffleError('DEVICE_USED', 'This phone already has a ticket. If that is wrong, please see the host.');
  }
  if (live.some((e) => same(e.name) === same(clean))) {
    throw new RaffleError('NAME_USED', 'That name has already joined. If that is another person, add your surname.');
  }

  const entry = db.transaction(() => {
    const ticket = pickFreeTicket(raffle);
    const id = uuid();
    db.prepare('INSERT INTO raffle_entries (id, raffle_id, name, ticket, token, device_key) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, raffle.id, clean, ticket, tok, deviceKey);
    return { id, name: clean, ticket, token: tok };
  })();
  scheduleBroadcast(raffle.id);
  return { entry, existing: false, state: publicState(raffle.id) };
}

/** Look up a guest by phone token (used when the page reopens). */
export function lookup({ token } = {}) {
  const raffle = getActive();
  if (!raffle) return { raffle: null, entry: null };
  if (!validToken(token)) return { state: publicState(raffle.id), entry: null };
  const e = db.prepare('SELECT * FROM raffle_entries WHERE raffle_id = ? AND token = ?').get(raffle.id, token);
  return { state: publicState(raffle.id), entry: e && !e.removed ? entryView(e) : null, removed: Boolean(e && e.removed) };
}

/**
 * The server lost its data (e.g. Render restarted) but the guest's phone still
 * remembers its ticket: give them the SAME ticket back if it is still free.
 * Only while registration is open.
 */
export function claim({ name, ticket, token } = {}) {
  const raffle = getActive();
  if (!raffle) throw new RaffleError('NO_RAFFLE', 'The raffle has not started yet.');
  if (!validToken(token)) throw new RaffleError('BAD_INPUT', 'Could not restore the ticket.');
  const have = db.prepare('SELECT * FROM raffle_entries WHERE raffle_id = ? AND token = ?').get(raffle.id, token);
  if (have) return { entry: entryView(have), existing: true, state: publicState(raffle.id) };
  // Claiming is only for a server that lost its data. If this phone is still on an earlier draw here, this is a NEW draw: sign up afresh.
  if (db.prepare('SELECT 1 FROM raffle_entries WHERE token = ?').get(token)) throw new RaffleError('CLAIM_TAKEN', 'That ticket was for an earlier draw.');
  if (raffle.status !== 'open') throw new RaffleError('CLOSED', 'Registration is closed.');
  const t = Number(ticket);
  if (!Number.isInteger(t) || t < raffle.range_min || t > raffle.range_max) throw new RaffleError('CLAIM_TAKEN', 'That ticket is not available.');
  const clean = cleanName(name);
  const entry = db.transaction(() => {
    if (db.prepare('SELECT 1 FROM raffle_entries WHERE raffle_id = ? AND ticket = ?').get(raffle.id, t)) {
      throw new RaffleError('CLAIM_TAKEN', 'That ticket is already taken.');
    }
    const id = uuid();
    db.prepare('INSERT INTO raffle_entries (id, raffle_id, name, ticket, token) VALUES (?, ?, ?, ?, ?)').run(id, raffle.id, clean, t, token);
    return { id, name: clean, ticket: t, token };
  })();
  scheduleBroadcast(raffle.id);
  return { entry, existing: false, state: publicState(raffle.id) };
}

// ----------------------------------------------------------------- host ops
export function setStatus(raffleId, status) {
  if (!['open', 'closed'].includes(status)) throw new RaffleError('BAD_INPUT', 'Bad status.');
  if (!getRaffle(raffleId)) throw new RaffleError('NO_RAFFLE', 'Raffle not found.');
  db.prepare('UPDATE raffles SET status = ? WHERE id = ?').run(status, raffleId);
  broadcast(raffleId);
  return publicState(raffleId);
}

export function listEntries(raffleId) {
  const draws = drawRows(raffleId);
  const status = new Map();
  for (const d of draws) status.set(d.entry_id, d.status === 'won' ? `won:${d.prize_position}` : 'absent');
  return entryRows(raffleId).map((e) => ({
    id: e.id, name: e.name, ticket: e.ticket, removed: Boolean(e.removed), createdAt: e.created_at, draw: status.get(e.id) || null,
  }));
}

export function removeEntry(raffleId, entryId) {
  const e = db.prepare('SELECT * FROM raffle_entries WHERE id = ? AND raffle_id = ?').get(entryId, raffleId);
  if (!e) throw new RaffleError('NOT_FOUND', 'Entry not found.');
  db.prepare('UPDATE raffle_entries SET removed = 1 WHERE id = ?').run(entryId);
  broadcast(raffleId);
  return publicState(raffleId);
}

export function restoreEntry(raffleId, entryId) {
  const e = db.prepare('SELECT * FROM raffle_entries WHERE id = ? AND raffle_id = ?').get(entryId, raffleId);
  if (!e) throw new RaffleError('NOT_FOUND', 'Entry not found.');
  db.prepare('UPDATE raffle_entries SET removed = 0 WHERE id = ?').run(entryId);
  broadcast(raffleId);
  return publicState(raffleId);
}

// -------------------------------------------------------------------- draw
const SPIN_MS = Number(process.env.DRAW_SPIN_MS) || 7000; // reel length on the big screen (env override is for tests)

function runDraw(raffleId, position, durationMs) {
  const raffle = getRaffle(raffleId);
  const pool = eligibleEntries(raffleId);
  if (!pool.length) throw new RaffleError('NO_ELIGIBLE', 'No eligible tickets left to draw.');
  const winner = pool[crypto.randomInt(pool.length)];
  const drawId = uuid();
  const revealAt = Date.now() + durationMs;
  db.prepare('INSERT INTO raffle_draws (id, raffle_id, prize_position, entry_id, status) VALUES (?, ?, ?, ?, ?)')
    .run(drawId, raffleId, position, winner.id, 'won');
  pendingReveal.set(drawId, revealAt);
  busyUntil.set(raffleId, revealAt + 1200);
  if (raffle.status !== 'closed') db.prepare("UPDATE raffles SET status = 'closed' WHERE id = ?").run(raffleId);

  const prize = prizesOf(raffleId).find((p) => p.position === position);
  // A shuffled list of the REAL ticket numbers still in the hat: the reel cycles through them.
  const reel = pool.map((e) => e.ticket);
  for (let i = reel.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [reel[i], reel[j]] = [reel[j], reel[i]]; }

  const payload = {
    drawId, position, label: prize ? prize.label : `Prize ${position}`,
    ticket: winner.ticket, name: winner.name, durationMs, reel,
  };
  // Stage + host remotes get the result now (the animation hides it until the end).
  emit(rooms.stage(raffleId), 'draw:spin', payload);
  emit(rooms.guests(raffleId), 'draw:spinning', { position, label: payload.label, durationMs });

  const timer = setTimeout(() => {
    pendingReveal.delete(drawId);
    emit(rooms.entry(winner.token), 'draw:won', { position, label: payload.label, ticket: winner.ticket, name: winner.name });
    broadcast(raffleId);
  }, durationMs + 300);
  if (timer.unref) timer.unref();
  return { ...payload, state: publicState(raffleId) };
}

/** Draw the next prize in the host's order. */
export function spin(raffleId, { durationMs = SPIN_MS } = {}) {
  const raffle = getRaffle(raffleId);
  if (!raffle) throw new RaffleError('NO_RAFFLE', 'Raffle not found.');
  if ((busyUntil.get(raffleId) || 0) > Date.now()) throw new RaffleError('BUSY', 'A draw is already in progress.');
  const st = publicState(raffleId);
  if (st.nextPrize === null) throw new RaffleError('ALL_DONE', 'All prizes have been drawn.');
  return runDraw(raffleId, st.nextPrize, durationMs);
}

/** The winner is not in the room: mark that draw absent and draw the same prize again. */
export function redraw(raffleId, { durationMs = SPIN_MS } = {}) {
  if (!getRaffle(raffleId)) throw new RaffleError('NO_RAFFLE', 'Raffle not found.');
  if ((busyUntil.get(raffleId) || 0) > Date.now()) throw new RaffleError('BUSY', 'A draw is already in progress.');
  const last = db.prepare(`SELECT * FROM raffle_draws WHERE raffle_id = ? AND status = 'won' ORDER BY created_at DESC, rowid DESC LIMIT 1`).get(raffleId);
  if (!last) throw new RaffleError('NOTHING', 'There is no draw to redo yet.');
  db.prepare("UPDATE raffle_draws SET status = 'absent' WHERE id = ?").run(last.id);
  pendingReveal.delete(last.id);
  return runDraw(raffleId, last.prize_position, durationMs);
}

export function history(raffleId) {
  const byId = new Map(entryRows(raffleId).map((e) => [e.id, e]));
  const prizes = new Map(prizesOf(raffleId).map((p) => [p.position, p.label]));
  return drawRows(raffleId).map((d) => ({
    id: d.id, position: d.prize_position, label: prizes.get(d.prize_position) || '', status: d.status,
    ticket: byId.get(d.entry_id)?.ticket, name: byId.get(d.entry_id)?.name, at: d.created_at,
  }));
}

// -------------------------------------------------------- backup / restore
export function snapshot(raffleId) {
  const r = getRaffle(raffleId);
  if (!r) return null;
  return {
    format: 'oscar-draw-backup', version: 1, savedAt: new Date().toISOString(),
    raffle: { id: r.id, title: r.title, status: r.status, rangeMin: r.range_min, rangeMax: r.range_max, drawOrder: parseOrder(r), createdAt: r.created_at },
    prizes: prizesOf(raffleId),
    entries: entryRows(raffleId).map((e) => ({ id: e.id, name: e.name, ticket: e.ticket, token: e.token, removed: Boolean(e.removed), createdAt: e.created_at })),
    draws: drawRows(raffleId).map((d) => ({ id: d.id, position: d.prize_position, entryId: d.entry_id, status: d.status, createdAt: d.created_at })),
  };
}

export function csv(raffleId) {
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['Ticket', 'Name', 'Status', 'Prize']];
  const prizes = new Map(prizesOf(raffleId).map((p) => [p.position, p.label]));
  for (const e of listEntries(raffleId)) {
    const won = e.draw && e.draw.startsWith('won:') ? prizes.get(Number(e.draw.slice(4))) || e.draw : '';
    rows.push([e.ticket, e.name, e.removed ? 'removed' : e.draw === 'absent' ? 'absent' : 'entered', won]);
  }
  return rows.map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}

/** Rebuild a raffle (tickets, winners and all) from a backup file. Replaces a raffle with the same id. */
export function restore(snap) {
  if (!snap || snap.format !== 'oscar-draw-backup' || !snap.raffle || !Array.isArray(snap.entries) || !Array.isArray(snap.prizes)) {
    throw new RaffleError('BAD_BACKUP', 'This is not an Oscar Draw backup file.');
  }
  const r = snap.raffle;
  const tickets = new Set(); const tokens = new Set(); const ids = new Set();
  for (const e of snap.entries) {
    if (tickets.has(e.ticket) || tokens.has(e.token) || ids.has(e.id)) throw new RaffleError('BAD_BACKUP', 'Backup has duplicate tickets.');
    tickets.add(e.ticket); tokens.add(e.token); ids.add(e.id);
  }
  db.transaction(() => {
    db.prepare('DELETE FROM raffles WHERE id = ?').run(r.id);
    // The newest raffle is the "active" one. A restored backup must become the active raffle, otherwise an
    // older backup would show for a moment and then vanish behind a newer (empty) raffle.
    const newest = (db.prepare('SELECT MAX(created_at) AS m FROM raffles').get() || {}).m || 0;
    const createdAt = Math.max(Number(r.createdAt) || 0, newest);
    db.prepare('INSERT INTO raffles (id, title, status, range_min, range_max, draw_order, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(r.id, String(r.title), r.status === 'open' ? 'open' : 'closed', r.rangeMin, r.rangeMax, JSON.stringify(r.drawOrder || [3, 2, 1]), createdAt || Math.floor(Date.now() / 1000));
    const ip = db.prepare('INSERT INTO raffle_prizes (raffle_id, position, label) VALUES (?, ?, ?)');
    for (const p of snap.prizes) ip.run(r.id, p.position, p.label);
    const ie = db.prepare('INSERT INTO raffle_entries (id, raffle_id, name, ticket, token, removed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    for (const e of snap.entries) ie.run(e.id, r.id, cleanName(e.name), e.ticket, e.token, e.removed ? 1 : 0, e.createdAt || Math.floor(Date.now() / 1000));
    const idr = db.prepare('INSERT INTO raffle_draws (id, raffle_id, prize_position, entry_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?)');
    for (const d of snap.draws || []) idr.run(d.id, r.id, d.position, d.entryId, d.status === 'absent' ? 'absent' : 'won', d.createdAt || Math.floor(Date.now() / 1000));
  })();
  broadcast(r.id);
  return publicState(r.id);
}

/** Test hook: lets a test run draws back to back without waiting out the double-press lock. */
export function _clearBusyForTests(raffleId) { busyUntil.delete(raffleId); }

export function deleteRaffle(raffleId) {
  db.prepare('DELETE FROM raffles WHERE id = ?').run(raffleId);
}
