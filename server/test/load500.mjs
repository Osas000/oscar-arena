// 500 guests at once. Local: raffle sign-ups (same network, same phone size) and a full quiz question.
// Live (argument = URL): read-only, 500 open connections; creates no data.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const { io } = createRequire(path.resolve('../client/package.json'))('socket.io-client');
const N = 500;
const live = process.argv[2];
const base = live || 'http://localhost:8098';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = live ? null : spawn('node', ['src/index.js'], { env: { ...process.env, PORT: '8098', DB_PATH: path.join(os.tmpdir(), `load-${Date.now()}.db`), ADMIN_PIN: '000000', NODE_ENV: 'production' }, stdio: ['ignore', 'ignore', 'inherit'] });
const H = { 'content-type': 'application/json', 'x-admin-pin': '000000' };
const post = async (u, b, h = H) => { const r = await fetch(base + u, { method: 'POST', headers: h, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
const sockets = [];
const connect = () => new Promise((res, rej) => { const s = io(base, { transports: ['websocket'], forceNew: true, timeout: 30000 }); sockets.push(s); s.once('connect', () => res(s)); s.once('connect_error', rej); });
const emit = (s, e, p) => new Promise((res) => s.timeout(30000).emit(e, p, (err, r) => res(err ? { ok: false, error: 'timeout' } : r)));
const count = (a) => a.filter(Boolean).length;
try {
  if (!live) {
    await sleep(2500);
    await post('/api/raffle', { title: 'Load', rangeMin: 100, rangeMax: 999, prizes: [{ position: 1, label: 'P' }], drawOrder: [1] });
    let t = Date.now();
    const regs = await Promise.all(Array.from({ length: N }, async (_, i) => { await sleep(i * 10); return post('/api/draw/register', { name: `Load Guest${i}`, token: 'ld' + String(i).padStart(4, '0') + 'x'.repeat(16), device: '360x800|3' }, { 'content-type': 'application/json' }); }));
    console.log(`raffle: ${count(regs.map((r) => r.ok))}/${N} registered, ${new Set(regs.map((r) => r.entry?.ticket)).size} different tickets, ${((Date.now() - t) / 1000).toFixed(1)}s`);
    const quizzes = await (await fetch(base + '/api/quizzes', { headers: H })).json();
    const session = await post('/api/sessions', { quizId: quizzes[0].id });
    const host = await connect();
    await emit(host, 'host:join', { sessionId: session.id, adminPin: '000000' });
    t = Date.now();
    const players = await Promise.all(Array.from({ length: N }, async (_, i) => {
      await sleep(i * 10);
      const s = await connect();
      let asked;
      s.q = new Promise((r) => { asked = r; });
      s.on('question', asked);
      const r = await emit(s, 'player:join_pin', { pin: session.pin, nickname: `P${i}` });
      return r.ok ? { s, id: r.playerId } : null;
    }));
    console.log(`quiz: ${count(players)}/${N} joined in ${((Date.now() - t) / 1000).toFixed(1)}s`);
    await emit(host, 'host:start', { sessionId: session.id });
    const answers = await Promise.all(players.filter(Boolean).map(async (p) => {
      const got = await Promise.race([p.s.q.then(() => true), sleep(20000).then(() => false)]);
      return got && (await emit(p.s, 'player:answer', { sessionId: session.id, playerId: p.id, choice: 0 })).ok;
    }));
    console.log(`quiz: ${count(answers)}/${N} answers accepted`);
  } else {
    let t = Date.now();
    const got = await Promise.all(Array.from({ length: N }, async () => { try { const s = await connect(); return (await emit(s, 'raffle:guest', {})).ok; } catch { return false; } }));
    console.log(`live: ${count(got)}/${N} connections open and answered in ${((Date.now() - t) / 1000).toFixed(1)}s`);
    t = Date.now();
    const states = await Promise.all(Array.from({ length: N }, () => fetch(base + '/api/draw/state').then((r) => r.status).catch(() => 0)));
    console.log(`live: ${count(states.map((s) => s === 200))}/${N} page requests answered in ${((Date.now() - t) / 1000).toFixed(1)}s`);
  }
} finally {
  sockets.forEach((s) => s.close());
  srv?.kill();
}
