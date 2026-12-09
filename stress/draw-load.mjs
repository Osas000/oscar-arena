// Load test for Oscar Draw: N guests scan the QR at the SAME moment.
//   node stress/draw-load.mjs --guests 500
// Boots a throwaway server in-process (own temp DB), then each simulated phone
// does what the real page does: GET state, POST register, open a websocket.
// Checks: every guest registered, all tickets unique + in range, latency, the
// big-screen counter ends exactly at N, memory.
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > -1 ? Number(process.argv[i + 1]) : d; };
const N = arg('guests', 500);
const SPREAD_MS = arg('spread', 3000); // real guests scan over minutes; Windows loopback refuses >~230 SIMULTANEOUS connects (OS backlog), so arrivals are spread
const PORT = 19000 + (process.pid % 900);
process.env.PORT = String(PORT);
process.env.DB_PATH = path.join(os.tmpdir(), `oscar-draw-load-${process.pid}.db`);
process.env.ADMIN_PIN = '424242';
process.env.NODE_ENV = 'test';

const require = createRequire(import.meta.url);
const { io: connect } = require('../node_modules/socket.io-client');
const server = await import('../server/src/index.js');
await new Promise((r) => setTimeout(r, 500));

const base = `http://127.0.0.1:${PORT}`;
const H = { 'Content-Type': 'application/json', 'x-admin-pin': '424242' };
const J = { 'Content-Type': 'application/json' };
const created = await fetch(base + '/api/raffle', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Load Test' }) }).then((r) => r.json());
const id = created.state.id;

const stage = connect(base, { transports: ['websocket'] });
let lastCount = 0;
await new Promise((r) => stage.on('connect', () => stage.emit('raffle:stage', {}, r)));
stage.on('raffle:state', (s) => { lastCount = s.count; });

const lat = [];
const tickets = [];
const sockets = [];
const failures = [];
const t0 = Date.now();
await Promise.all(Array.from({ length: N }, async (_, i) => {
  const token = crypto.randomBytes(18).toString('base64url');
  await new Promise((r) => setTimeout(r, (i / N) * SPREAD_MS));
  try {
    let t = performance.now();
    await fetch(base + '/api/draw/state');
    const res = await fetch(base + '/api/draw/register', { method: 'POST', headers: J, body: JSON.stringify({ name: `Guest ${i}`, token }) });
    const body = await res.json();
    lat.push(performance.now() - t);
    if (!res.ok || !body.ok) { failures.push(`guest ${i}: ${res.status} ${body.error || ''}`); return; }
    tickets.push(body.entry.ticket);
    const s = connect(base, { transports: ['websocket'], forceNew: true });
    sockets.push(s);
    await new Promise((r) => s.on('connect', () => s.emit('raffle:guest', { token }, r)));
  } catch (e) { failures.push(`guest ${i}: ${e.message} ${e.cause?.code || ''} ${e.cause?.message || ''}`); }
}));
const wall = Date.now() - t0;
await new Promise((r) => setTimeout(r, 800));

lat.sort((a, b) => a - b);
const p = (q) => lat[Math.min(lat.length - 1, Math.floor(lat.length * q))].toFixed(0);
const uniq = new Set(tickets).size;
const inRange = tickets.every((n) => n >= 100 && n <= 999);
console.log(`guests=${N} registered=${tickets.length} unique=${uniq} inRange=${inRange} failures=${failures.length}`);
console.log(`register latency ms: p50=${p(0.5)} p95=${p(0.95)} p99=${p(0.99)} max=${lat.at(-1).toFixed(0)}   wall=${wall} ms`);
console.log(`big-screen counter=${lastCount} (expected ${N})   sockets=${sockets.length}   rss=${(process.memoryUsage().rss / 1048576).toFixed(0)} MB`);
if (failures.length) console.log(failures.slice(0, 5).join('\n'));

// one draw with everybody connected
const spin = await fetch(`${base}/api/raffle/${id}/spin`, { method: 'POST', headers: H }).then((r) => r.json());
console.log(`spin ok=${spin.ok} position=${spin.draw?.position} ticket=${spin.draw?.ticket} reel=${spin.draw?.reel?.length}`);

const pass = tickets.length === N && uniq === N && inRange && failures.length === 0 && lastCount === N && spin.ok;
console.log(pass ? 'LOAD TEST PASS' : 'LOAD TEST FAIL');
sockets.forEach((s) => s.close()); stage.close();
server.closeServerForTests();
setTimeout(() => process.exit(pass ? 0 : 1), 300);
