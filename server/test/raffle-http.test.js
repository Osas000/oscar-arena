// End-to-end over the REAL server: HTTP routes + Socket.IO rooms for Oscar Draw.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const PORT = 18000 + (process.pid % 900);
process.env.PORT = String(PORT);
process.env.DB_PATH = path.join(os.tmpdir(), `oscar-draw-http-${process.pid}-${Date.now()}.db`);
process.env.ADMIN_PIN = '424242';
process.env.DRAW_SPIN_MS = '400';
process.env.NODE_ENV = 'test';

const { io: connect } = await import('socket.io-client');
const server = await import('../src/index.js');
await new Promise((r) => setTimeout(r, 400)); // let it listen

const base = `http://127.0.0.1:${PORT}`;
const H = { 'Content-Type': 'application/json', 'x-admin-pin': '424242' };
const post = (p, body, headers = H) => fetch(base + p, { method: 'POST', headers, body: JSON.stringify(body ?? {}) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const get = (p, headers = H) => fetch(base + p, { headers }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})), r }));
const tok = () => crypto.randomBytes(18).toString('base64url');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sockets = [];
const sock = (event, arg) => new Promise((resolve) => {
  const s = connect(base, { transports: ['websocket'], forceNew: true });
  sockets.push(s);
  s.on('connect', () => s.emit(event, arg, (ack) => resolve({ s, ack })));
});
const collect = (s, ev) => { const got = []; s.on(ev, (p) => got.push(p)); return got; };

test.after(() => { sockets.forEach((s) => s.close()); server.closeServerForTests(); });

test('no raffle yet: public state is null; host routes need the admin PIN', async () => {
  const r = await get('/api/draw/state', {});
  assert.equal(r.status, 200);
  assert.equal(r.body.state, null);
  assert.equal((await post('/api/raffle', { title: 'x' }, { 'Content-Type': 'application/json' })).status, 401);
  const reg = await post('/api/draw/register', { name: 'Early Bird', token: tok() }, { 'Content-Type': 'application/json' });
  assert.equal(reg.status, 404);
  assert.equal(reg.body.code, 'NO_RAFFLE');
});

test('full launch-night flow over HTTP + sockets', async () => {
  // host creates the raffle
  const created = await post('/api/raffle', { title: 'Oscar Launch Draw' });
  assert.equal(created.status, 200);
  const id = created.body.state.id;

  // stage (big screen) + a guest attach; a late-joining stage still finds the raffle
  const stage = await sock('raffle:stage', {});
  assert.equal(stage.ack.state.id, id);
  const stageState = collect(stage.s, 'raffle:state');
  const stageSpin = collect(stage.s, 'draw:spin');

  // 25 guests scan the QR and register at the same moment
  const guests = Array.from({ length: 25 }, (_, i) => ({ name: `Guest ${i}`, token: tok() }));
  const results = await Promise.all(guests.map((g) => post('/api/draw/register', g, { 'Content-Type': 'application/json' })));
  assert.ok(results.every((r) => r.status === 200 && r.body.ok));
  const tickets = results.map((r) => r.body.entry.ticket);
  assert.equal(new Set(tickets).size, 25, 'duplicate tickets under concurrent registration');
  await sleep(900); // registrations are pushed to screens in 400 ms batches
  assert.equal(stageState.at(-1).count, 25, 'big-screen counter did not update live');
  assert.ok(stageState.length < 25, 'state pushes were not batched');
  // the big screen also gets the numbers in the hat (no names); guests' phones do not
  assert.deepEqual(stageState.at(-1).tickets, [...tickets].sort((a, b) => a - b), 'stage did not receive the ticket numbers');
  assert.equal((await get('/api/draw/state', {})).body.state.tickets, undefined, 'public state must not carry the ticket list');
  assert.equal((await get('/api/draw/state?tickets=1', {})).body.state.tickets.length, 25);

  // guest 0 reopens the page: same ticket
  const look = await post('/api/draw/lookup', { token: guests[0].token }, { 'Content-Type': 'application/json' });
  assert.equal(look.body.entry.ticket, tickets[0]);

  // every guest is on a phone socket; only the winner is told
  const phones = [];
  for (const g of guests) {
    const p = await sock('raffle:guest', { token: g.token });
    phones.push({ ...p, won: collect(p.s, 'draw:won'), g });
  }

  // host closes registration; a latecomer is refused
  const closed = await post(`/api/raffle/${id}/status`, { status: 'closed' });
  assert.equal(closed.body.state.status, 'closed');
  const late = await post('/api/draw/register', { name: 'Latecomer', token: tok() }, { 'Content-Type': 'application/json' });
  assert.equal(late.status, 400);
  assert.equal(late.body.code, 'CLOSED');

  // host presses SPIN on the phone remote: stage gets the result, a second press is refused
  const spin = await post(`/api/raffle/${id}/spin`, {});
  assert.equal(spin.status, 200);
  assert.equal(spin.body.draw.position, 3);
  const again = await post(`/api/raffle/${id}/spin`, {});
  assert.equal(again.body.code, 'BUSY');
  await sleep(150);
  assert.equal(stageSpin.length, 1);
  assert.equal(stageSpin[0].ticket, spin.body.draw.ticket);
  await sleep(700);
  const told = phones.filter((p) => p.won.length);
  assert.equal(told.length, 1, 'exactly one phone should be told it won');
  assert.equal(told[0].won[0].ticket, spin.body.draw.ticket);
  await sleep(900); // the lock after a reveal (animation + 1.2 s) must have passed

  // absent winner -> redraw same prize; then 2nd and 1st
  const re = await post(`/api/raffle/${id}/redraw`, {});
  assert.equal(re.body.draw.position, 3);
  assert.notEqual(re.body.draw.ticket, spin.body.draw.ticket);
  await sleep(1900);
  const s2 = await post(`/api/raffle/${id}/spin`, {}); assert.equal(s2.body.draw.position, 2);
  await sleep(1900);
  const s1 = await post(`/api/raffle/${id}/spin`, {}); assert.equal(s1.body.draw.position, 1);
  await sleep(1000);
  const fin = await get('/api/raffle/active');
  assert.equal(fin.body.state.complete, true);
  assert.equal(fin.body.state.winners.length, 3);
  assert.equal(fin.body.state.tickets.length, 21, 'won and absent tickets must leave the hat (25 - 3 won - 1 absent)');
  const winTickets = fin.body.state.winners.map((w) => w.ticket);
  assert.equal(new Set(winTickets).size, 3);
  assert.ok(!winTickets.includes(spin.body.draw.ticket), 'absent winner still listed');
  assert.equal(fin.body.history.filter((h) => h.status === 'absent').length, 1);

  // backups: JSON + CSV (host only)
  const csv = await get(`/api/raffle/${id}/csv`);
  const text = await csv.r.text().catch(() => '');
  assert.equal(csv.status, 200);
  const noPin = await fetch(`${base}/api/raffle/${id}/backup`);
  assert.equal(noPin.status, 401);
  const bk = await get(`/api/raffle/${id}/backup`);
  assert.equal(bk.body.entries.length, 25);

  // server "wipes" (delete) then host restores the backup: tickets, tokens, winners all back
  await fetch(`${base}/api/raffle/${id}`, { method: 'DELETE', headers: H });
  assert.equal((await get('/api/draw/state', {})).body.state, null);
  const rest = await post('/api/raffle/restore', bk.body);
  assert.equal(rest.status, 200);
  const look2 = await post('/api/draw/lookup', { token: guests[3].token }, { 'Content-Type': 'application/json' });
  assert.equal(look2.body.entry.ticket, tickets[3]);
  assert.equal(rest.body.state.winners.length, 3);
});

test('public routes never leak host data and reject junk', async () => {
  await post('/api/raffle', { title: 'Second Raffle' }); // fresh, open
  const noAuth = await fetch(`${base}/api/raffle/active`);
  assert.equal(noAuth.status, 401);
  const bad = await post('/api/draw/register', { name: '!!!', token: tok() }, { 'Content-Type': 'application/json' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, 'BAD_NAME');
  const pub = await get('/api/draw/state', {});
  assert.ok(!JSON.stringify(pub.body).includes('token'), 'public state leaks tokens');
  assert.ok(pub.body.state.winners.every((w) => w.ticket && w.name));
});
