import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

// Own throwaway database: never touch the real one. Must be set BEFORE importing db.js.
process.env.DB_PATH = path.join(os.tmpdir(), `oscar-draw-test-${process.pid}-${Date.now()}.db`);

const { closeDb } = await import('../src/db.js');
const R = await import('../src/raffle.js');

const events = [];
R.setRaffleEmitter((room, event, payload) => events.push({ room, event, payload }));
const tok = () => crypto.randomBytes(18).toString('base64url');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const newRaffle = (extra = {}) => R.createRaffle({ title: 'Launch Draw', ...extra });

test.after(() => closeDb());

test('cleanName: trims, collapses spaces, strips junk, rejects empty/symbol-only', () => {
  assert.equal(R.cleanName('  Ada   Obi  '), 'Ada Obi');
  assert.equal(R.cleanName('Ada<script>'), 'Adascript');
  assert.equal(R.cleanName('Chukwuemeka\u0000 O.'), 'Chukwuemeka O.');
  assert.equal(R.cleanName('Ọláìdé Ṣadé'), 'Ọláìdé Ṣadé');
  assert.equal(R.cleanName('x'.repeat(80)).length, 30);
  for (const bad of ['', ' ', 'A', '!!!', '   ', null, undefined, '<>']) {
    assert.throws(() => R.cleanName(bad), (e) => e.code === 'BAD_NAME', `should reject ${JSON.stringify(bad)}`);
  }
});

test('createRaffle: defaults to 3 prizes, draws 3rd -> 2nd -> 1st, validates input', () => {
  const s = newRaffle();
  assert.equal(s.status, 'open');
  assert.equal(s.rangeMin, 100);
  assert.equal(s.rangeMax, 999);
  assert.equal(s.capacity, 900);
  assert.deepEqual(s.prizes.map((p) => p.position), [1, 2, 3]);
  assert.deepEqual(s.drawOrder, [3, 2, 1]);
  assert.equal(s.nextPrize, 3);
  assert.throws(() => R.createRaffle({ title: '' }), (e) => e.code === 'BAD_INPUT');
  assert.throws(() => R.createRaffle({ title: 'x', rangeMin: 5, rangeMax: 8 }), (e) => e.code === 'BAD_INPUT');
  assert.throws(() => R.createRaffle({ title: 'x', prizes: [{ position: 1 }, { position: 1 }] }), (e) => e.code === 'BAD_INPUT');
});

test('register: random unique tickets in range; 900 guests fill 100-999 exactly, 901st is refused', () => {
  const r = newRaffle();
  const seen = new Set();
  let sequential = 0; let prev = null;
  for (let i = 0; i < 900; i++) {
    const { entry, existing } = R.register({ raffleId: r.id, name: `Guest ${i}`, token: tok() });
    assert.equal(existing, false);
    assert.ok(entry.ticket >= 100 && entry.ticket <= 999);
    assert.ok(!seen.has(entry.ticket), `duplicate ticket ${entry.ticket}`);
    seen.add(entry.ticket);
    if (prev !== null && entry.ticket === prev + 1) sequential++;
    prev = entry.ticket;
  }
  assert.equal(seen.size, 900);
  assert.ok(sequential < 60, `tickets look sequential, not random (${sequential})`);
  assert.throws(() => R.register({ raffleId: r.id, name: 'Late One', token: tok() }), (e) => e.code === 'FULL');
  assert.equal(R.publicState(r.id).count, 900);
});

test('register: same phone token gets the SAME ticket; new name does not create a second ticket', () => {
  const r = newRaffle();
  const t = tok();
  const a = R.register({ raffleId: r.id, name: 'Ada Obi', token: t });
  const b = R.register({ raffleId: r.id, name: 'Someone Else', token: t });
  assert.equal(b.existing, true);
  assert.equal(b.entry.ticket, a.entry.ticket);
  assert.equal(b.entry.name, 'Ada Obi');
  assert.equal(R.publicState(r.id).count, 1);
});

test('register: no token = server issues one; honeypot refused; closed registration refused for new guests only', () => {
  const r = newRaffle();
  const a = R.register({ raffleId: r.id, name: 'No Token' });
  assert.ok(a.entry.token.length >= 16);
  assert.throws(() => R.register({ raffleId: r.id, name: 'Bot Person', token: tok(), hp: 'http://spam' }), (e) => e.code === 'BAD_INPUT');
  R.setStatus(r.id, 'closed');
  assert.throws(() => R.register({ raffleId: r.id, name: 'Too Late', token: tok() }), (e) => e.code === 'CLOSED');
  const again = R.register({ raffleId: r.id, name: 'No Token', token: a.entry.token }); // existing guest still sees their ticket
  assert.equal(again.entry.ticket, a.entry.ticket);
});

test('register with no raffle id uses the NEWEST raffle (the permanent QR never changes)', () => {
  const r1 = newRaffle({ title: 'Old' });
  const r2 = newRaffle({ title: 'New' });
  const g = R.register({ name: 'Via QR', token: tok() });
  assert.equal(R.getActive().id, r2.id);
  assert.equal(R.publicState(r2.id).count >= 1, true);
  assert.equal(R.publicState(r1.id).count, 0);
  assert.ok(g.entry.ticket >= 100);
});

test('draw: 3rd, 2nd, 1st in order, never the same person twice, 4th spin refused', () => {
  const r = newRaffle();
  for (let i = 0; i < 20; i++) R.register({ raffleId: r.id, name: `Guest ${i}`, token: tok() });
  const winners = [];
  for (const expectPos of [3, 2, 1]) {
    R._clearBusyForTests(r.id);
    const d = R.spin(r.id, { durationMs: 5 });
    assert.equal(d.position, expectPos);
    assert.ok(!winners.includes(d.ticket), 'a winner won twice');
    winners.push(d.ticket);
  }
  R._clearBusyForTests(r.id);
  assert.throws(() => R.spin(r.id, { durationMs: 5 }), (e) => e.code === 'ALL_DONE');
  assert.equal(R.history(r.id).filter((h) => h.status === 'won').length, 3);
});

test('draw: a second SPIN while one is in progress is refused (host + phone both pressed)', () => {
  const r = newRaffle();
  for (let i = 0; i < 12; i++) R.register({ raffleId: r.id, name: `G ${i}`, token: tok() });
  R.spin(r.id, { durationMs: 400 });
  assert.throws(() => R.spin(r.id, { durationMs: 400 }), (e) => e.code === 'BUSY');
  assert.throws(() => R.redraw(r.id, { durationMs: 400 }), (e) => e.code === 'BUSY');
});

test('draw: the winner stays HIDDEN from public state until the animation ends, then the winner phone is told', async () => {
  const r = newRaffle();
  const guests = [];
  for (let i = 0; i < 15; i++) guests.push(R.register({ raffleId: r.id, name: `G ${i}`, token: tok() }).entry);
  events.length = 0;
  const d = R.spin(r.id, { durationMs: 150 });
  // payload to the stage already holds the answer; guests' state does not
  const spinEv = events.find((e) => e.event === 'draw:spin');
  assert.equal(spinEv.room, R.rooms.stage(r.id));
  assert.equal(spinEv.payload.ticket, d.ticket);
  assert.ok(spinEv.payload.reel.includes(d.ticket) && spinEv.payload.reel.length === 15);
  assert.deepEqual(R.publicState(r.id).winners, [], 'winner leaked before reveal');
  assert.ok(!events.some((e) => e.event === 'draw:won'));
  await sleep(600);
  assert.equal(R.publicState(r.id).winners.length, 1);
  const winnerEntry = guests.find((g) => g.ticket === d.ticket);
  // (timers from earlier tests may also fire; find THIS winner's message)
  const won = events.find((e) => e.event === 'draw:won' && e.room === R.rooms.entry(winnerEntry.token));
  assert.ok(won, 'winner phone was not told');
  assert.equal(won.payload.ticket, d.ticket);
  assert.equal(events.filter((e) => e.event === 'draw:won' && guests.some((g) => e.room === R.rooms.entry(g.token))).length, 1, 'only the winner is told');
});

test('redraw: absent winner is skipped, a different person is drawn for the SAME prize, absent never wins later', () => {
  const r = newRaffle();
  for (let i = 0; i < 10; i++) R.register({ raffleId: r.id, name: `G ${i}`, token: tok() });
  R._clearBusyForTests(r.id);
  const first = R.spin(r.id, { durationMs: 5 });
  R._clearBusyForTests(r.id);
  const second = R.redraw(r.id, { durationMs: 5 });
  assert.equal(second.position, first.position);
  assert.notEqual(second.ticket, first.ticket);
  const hist = R.history(r.id);
  assert.equal(hist.find((h) => h.ticket === first.ticket).status, 'absent');
  // finish the other prizes: the absent person must never appear
  for (let i = 0; i < 2; i++) { R._clearBusyForTests(r.id); const d = R.spin(r.id, { durationMs: 5 }); assert.notEqual(d.ticket, first.ticket); }
  assert.equal(R.publicState(r.id).complete, true);
  assert.throws(() => R.redraw(R.createRaffle({ title: 'empty' }).id), (e) => e.code === 'NOTHING');
});

test('draw: removed entries can never win; empty pool is refused', () => {
  const r = newRaffle();
  const e = [];
  for (let i = 0; i < 10; i++) e.push(R.listEntries(r.id).length, R.register({ raffleId: r.id, name: `G ${i}`, token: tok() }));
  const all = R.listEntries(r.id);
  for (const x of all.slice(1)) R.removeEntry(r.id, x.id);
  R._clearBusyForTests(r.id);
  const d = R.spin(r.id, { durationMs: 5 });
  assert.equal(d.ticket, all[0].ticket);
  R._clearBusyForTests(r.id);
  assert.throws(() => R.spin(r.id, { durationMs: 5 }), (x) => x.code === 'NO_ELIGIBLE');
  // a removed guest who rescans is told so
  const removedTok = R.snapshot(r.id).entries.find((x) => x.removed).token;
  assert.throws(() => R.register({ raffleId: r.id, name: 'Back Again', token: removedTok }), (x) => x.code === 'REMOVED');
});

test('draw: winner selection is spread across the whole pool (not biased to first/last)', () => {
  // statistical sanity on the selector: 30 tickets, 250 fresh raffles' first draw
  const counts = new Map();
  for (let run = 0; run < 250; run++) {
    const r = R.createRaffle({ title: 'stat', rangeMin: 100, rangeMax: 129 });
    for (let i = 0; i < 30; i++) R.register({ raffleId: r.id, name: `G ${i}`, token: tok() });
    const entries = R.listEntries(r.id); // creation order
    const d = R.spin(r.id, { durationMs: 1 });
    const idx = entries.findIndex((x) => x.ticket === d.ticket);
    counts.set(idx, (counts.get(idx) || 0) + 1);
    R.deleteRaffle(r.id);
  }
  assert.ok(counts.size >= 26, `only ${counts.size}/30 positions ever won in 250 draws`);
  assert.ok(Math.max(...counts.values()) < 28, 'one position won suspiciously often');
});

test('backup/restore: snapshot rebuilds tickets, tokens and winners exactly; bad files refused', () => {
  const r = newRaffle({ title: 'Restore Me' });
  const t = tok();
  const mine = R.register({ raffleId: r.id, name: 'Keep Me', token: t }).entry;
  for (let i = 0; i < 8; i++) R.register({ raffleId: r.id, name: `G ${i}`, token: tok() });
  R._clearBusyForTests(r.id);
  const d = R.spin(r.id, { durationMs: 1 });
  const snap = JSON.parse(JSON.stringify(R.snapshot(r.id)));
  R.deleteRaffle(r.id);
  assert.equal(R.getRaffle(r.id), null);
  const st = R.restore(snap);
  assert.equal(st.title, 'Restore Me');
  assert.equal(st.count, 9);
  const back = R.register({ raffleId: r.id, name: 'x', token: t });
  assert.equal(back.existing, true);
  assert.equal(back.entry.ticket, mine.ticket);
  assert.equal(R.history(r.id).find((h) => h.status === 'won').ticket, d.ticket);
  assert.throws(() => R.restore({ nope: 1 }), (e) => e.code === 'BAD_BACKUP');
  const dup = JSON.parse(JSON.stringify(snap)); dup.entries[1].ticket = dup.entries[0].ticket;
  assert.throws(() => R.restore(dup), (e) => e.code === 'BAD_BACKUP');
});

test('claim: after a server wipe a guest gets the SAME ticket back; a taken ticket is refused; only while open', () => {
  const r = newRaffle({ title: 'After Wipe' });
  const t = tok();
  const a = R.claim({ name: 'Ada Obi', ticket: 321, token: t });
  assert.equal(a.entry.ticket, 321);
  assert.equal(R.claim({ name: 'Ada Obi', ticket: 321, token: t }).existing, true);
  assert.throws(() => R.claim({ name: 'Thief', ticket: 321, token: tok() }), (e) => e.code === 'CLAIM_TAKEN');
  assert.throws(() => R.claim({ name: 'Out Of Range', ticket: 5, token: tok() }), (e) => e.code === 'CLAIM_TAKEN');
  R.setStatus(r.id, 'closed');
  assert.throws(() => R.claim({ name: 'Late Claim', ticket: 400, token: tok() }), (e) => e.code === 'CLOSED');
});

test('lookup + csv: reopening the page finds the ticket; CSV lists everyone with prize', () => {
  const r = newRaffle();
  const t = tok();
  R.register({ raffleId: r.id, name: 'Quote "Q", Name', token: t });
  for (let i = 0; i < 9; i++) R.register({ raffleId: r.id, name: `G ${i}`, token: tok() });
  assert.equal(R.lookup({ token: t }).entry.name, 'Quote "Q", Name');
  assert.equal(R.lookup({ token: tok() }).entry, null);
  const csv = R.csv(r.id);
  assert.ok(csv.startsWith('"Ticket","Name","Status","Prize"'));
  assert.ok(csv.includes('"Quote ""Q"", Name"'));
  assert.equal(csv.trim().split('\r\n').length, 11);
});
