// Oscar Draw - the BIG SCREEN for the hall (open on the laptop that feeds the screens):
//   https://<site>/#/draw/stage
// Public and read-only: it only shows things. The host controls it from #/host/raffle (phone or laptop).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Logo from '../components/Logo.jsx';
import QrCode from '../components/QrCode.jsx';
import { GUEST_URL, padTicket, ordinalOf } from '../lib/draw.js';
import { useRaffleLive } from '../lib/useRaffleLive.js';
import { confettiBurst } from '../lib/confetti.js';
import { initAudio, tick, playPodium, playReveal } from '../lib/audio.js';

const REVEAL_HOLD_MS = 40000;
const shortUrl = GUEST_URL.replace(/^https?:\/\//, '');

export default function DrawStage() {
  const [spin, setSpin] = useState(null);     // { label, position, number, phase }
  const [reveal, setReveal] = useState(null); // { label, position, ticket, name }
  const [soundOn, setSoundOn] = useState(false);
  const timers = useRef([]);
  const soundRef = useRef(false);
  soundRef.current = soundOn;

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };

  const onSpin = useCallback((p) => {
    clearTimers();
    setReveal(null);
    const D = Math.max(3000, p.durationMs || 7000);
    const run = D * 0.88;
    const reel = p.reel && p.reel.length > 1 ? p.reel : [p.ticket, p.ticket + 1];
    const N = Math.max(24, Math.min(70, Math.round(run / 100)));
    const offset = Math.floor(Math.random() * reel.length);
    setSpin({ label: p.label, position: p.position, number: reel[offset % reel.length], phase: 'rolling' });
    for (let i = 1; i <= N; i++) {
      const x = i / N;
      // ease-out: quick at first, slowing right down at the end
      const t = run * (0.25 * x + 0.75 * x * x * x);
      later(() => {
        const value = i === N ? p.ticket : reel[(offset + i) % reel.length];
        setSpin((s) => (s ? { ...s, number: value, phase: i === N ? 'landed' : 'rolling' } : s));
        if (soundRef.current) tick();
      }, t);
    }
    later(() => {
      setSpin(null);
      setReveal({ label: p.label, position: p.position, ticket: p.ticket, name: p.name });
      confettiBurst(null, { count: 260, duration: 5200 });
      if (soundRef.current) playPodium();
    }, D);
    later(() => setReveal(null), D + REVEAL_HOLD_MS);
  }, []);

  const { state, connected, loaded } = useRaffleLive({ role: 'stage', on: { onSpin } });
  useEffect(() => clearTimers, []);

  // Keep the laptop screen awake while this page is open.
  useEffect(() => {
    let lock = null;
    const ask = async () => { try { if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen'); } catch { /* not allowed */ } };
    ask();
    const vis = () => { if (document.visibilityState === 'visible') ask(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); try { lock && lock.release(); } catch { /* ignore */ } };
  }, []);

  const enableSound = () => { initAudio(); setSoundOn(true); playReveal(); };
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    const sync = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFullscreen = () => {
    try {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      p?.catch?.(() => {});
    } catch { /* ignore */ }
  };

  const prizeLabel = (pos) => (state && state.prizes.find((p) => p.position === pos)?.label) || `${ordinalOf(pos)} prize`;
  const winners = state ? [...(state.winners || [])].sort((a, b) => a.position - b.position) : [];

  let view = 'waiting';
  if (reveal) view = 'reveal';
  else if (spin) view = 'spin';
  else if (state) view = state.complete && winners.length ? 'final' : state.status === 'open' ? 'register' : 'closed';

  return (
    <div className="relative flex h-screen min-h-screen w-full flex-col overflow-hidden px-[3vw] py-[2.4vh]">
      {/* top bar */}
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Logo size={72} />
          <div className="leading-tight">
            <div className="font-black tracking-tight text-white" style={{ fontSize: 'clamp(1.4rem, 3.2vh, 5.2rem)' }}>OSCAR <span className="text-arena-gold">DRAW</span></div>
            {state && <div className="font-semibold text-white/60" style={{ fontSize: 'clamp(0.9rem, 2vh, 3rem)' }}>{state.title}</div>}
          </div>
        </div>
        <div className="flex items-center gap-2 opacity-30 transition-opacity hover:opacity-100">
          {!soundOn && <button onClick={enableSound} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold text-white">🔈 Enable sound</button>}
          <button onClick={toggleFullscreen} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold text-white">⛶ {isFull ? 'Exit full screen' : 'Full screen'}</button>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 items-center justify-center">
        <AnimatePresence mode="wait">
          {view === 'waiting' && (
            <Fade key="waiting">
              <div className="text-center">
                <div className="mb-4 text-[10vh]">🎟️</div>
                <h2 className="font-black text-white" style={{ fontSize: 'clamp(2rem, 6vh, 10rem)' }}>{loaded ? 'Waiting for the host…' : 'Connecting…'}</h2>
                <p className="mt-3 text-white/55" style={{ fontSize: 'clamp(1rem, 2.4vh, 3.6rem)' }}>The draw will appear here as soon as it is set up.</p>
              </div>
            </Fade>
          )}

          {view === 'register' && state && (
            <Fade key="register">
              <div className="grid w-full max-w-[1500px] grid-cols-1 items-center gap-[4vw] lg:grid-cols-[auto_1fr]">
                <div className="mx-auto flex flex-col items-center">
                  <QrCode className="aspect-square w-[min(52vh,80vw,38vw)] min-w-[16rem]" />
                  <div className="mt-[1.6vh] rounded-full bg-white/10 px-6 py-2 font-hud font-bold text-arena-gold" style={{ fontSize: 'clamp(1rem, 2.6vh, 4rem)' }}>{shortUrl}</div>
                </div>
                <div className="text-center lg:text-left">
                  <p className="font-bold uppercase tracking-[0.3em] text-arena-gold" style={{ fontSize: 'clamp(0.9rem, 2.2vh, 3.2rem)' }}>Scan to get your ticket</p>
                  <h2 className="mt-2 font-black leading-[1.02] text-white" style={{ fontSize: 'clamp(2.2rem, 8vh, 12rem)' }}>Win a prize!</h2>
                  <ol className="mt-[3vh] space-y-[1.4vh] text-white/85" style={{ fontSize: 'clamp(1.1rem, 3vh, 4.4rem)' }}>
                    <li><span className="mr-3 font-black text-arena-gold">1</span>Point your phone camera at the code</li>
                    <li><span className="mr-3 font-black text-arena-gold">2</span>Type your name and tap Join</li>
                    <li><span className="mr-3 font-black text-arena-gold">3</span>Keep your ticket number on screen</li>
                  </ol>
                  <div className="mt-[4vh] inline-flex items-baseline gap-4 rounded-3xl bg-white/[0.07] px-[2.4vw] py-[1.6vh] ring-1 ring-white/15">
                    <motion.span key={state.count} initial={{ scale: 1.3, color: '#FFB81C' }} animate={{ scale: 1, color: '#FFFFFF' }} transition={{ type: 'spring', stiffness: 220, damping: 14 }}
                      className="font-hud font-black tabular-nums" style={{ fontSize: 'clamp(3rem, 11vh, 16rem)' }}>{state.count}</motion.span>
                    <span className="font-bold text-white/65" style={{ fontSize: 'clamp(1rem, 2.8vh, 4rem)' }}>{state.count === 1 ? 'person registered' : 'people registered'}</span>
                  </div>
                </div>
              </div>
            </Fade>
          )}

          {view === 'closed' && state && (
            <Fade key="closed">
              <div className="text-center">
                <p className="font-bold uppercase tracking-[0.3em] text-white/55" style={{ fontSize: 'clamp(0.9rem, 2.2vh, 3.2rem)' }}>Registration closed</p>
                <div className="mt-2 font-hud font-black text-white" style={{ fontSize: 'clamp(4rem, 20vh, 28rem)' }}>{state.count}</div>
                <p className="font-bold text-white/70" style={{ fontSize: 'clamp(1.2rem, 3.4vh, 5.2rem)' }}>tickets are in the draw</p>
                {state.nextPrize !== null && (
                  <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 2.2 }}
                    className="mt-[5vh] inline-block rounded-3xl bg-arena-gold px-[3vw] py-[1.6vh] font-black text-arena-navy shadow-2xl shadow-arena-gold/30" style={{ fontSize: 'clamp(1.4rem, 4vh, 6.4rem)' }}>
                    Next: {prizeLabel(state.nextPrize)}
                  </motion.div>
                )}
              </div>
            </Fade>
          )}

          {view === 'spin' && spin && (
            <Fade key="spin">
              <div className="text-center">
                <p className="font-black uppercase tracking-[0.25em] text-arena-gold" style={{ fontSize: 'clamp(1.2rem, 3.6vh, 5.6rem)' }}>Drawing {spin.label}</p>
                <div className="mt-[3vh] flex justify-center gap-[1.6vw]">
                  {padTicket(spin.number).split('').map((d, i) => (
                    <div key={i} className={`flex items-center justify-center rounded-[2vh] bg-gradient-to-b from-white to-slate-200 font-hud font-black text-arena-navy shadow-2xl ${spin.phase === 'landed' ? 'ring-[1vh] ring-arena-gold' : ''}`}
                      style={{ width: 'clamp(5rem, 24vh, 30rem)', height: 'clamp(7rem, 34vh, 42rem)', fontSize: 'clamp(5rem, 26vh, 32rem)' }}>
                      {d}
                    </div>
                  ))}
                </div>
                <motion.p animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1 }} className="mt-[4vh] font-semibold text-white/70" style={{ fontSize: 'clamp(1.1rem, 3vh, 4.4rem)' }}>
                  {spin.phase === 'landed' ? 'And the winner is…' : 'Who will it be?'}
                </motion.p>
              </div>
            </Fade>
          )}

          {view === 'reveal' && reveal && (
            <motion.div key="reveal" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 150, damping: 13 }} className="text-center">
              <p className="font-black uppercase tracking-[0.25em] text-arena-gold" style={{ fontSize: 'clamp(1.4rem, 4.4vh, 6.8rem)' }}>🏆 {reveal.label}</p>
              <div className="mt-[1vh] font-hud font-black text-white drop-shadow-[0_0_40px_rgba(255,184,28,0.55)]" style={{ fontSize: 'clamp(6rem, 34vh, 44rem)', lineHeight: 1 }}>#{padTicket(reveal.ticket)}</div>
              <div className="mt-[2vh] font-black text-arena-gold" style={{ fontSize: 'clamp(2.6rem, 11vh, 16rem)', lineHeight: 1.05 }}>{reveal.name}</div>
              <p className="mt-[3vh] font-bold text-white/80" style={{ fontSize: 'clamp(1.2rem, 3.4vh, 5.2rem)' }}>Congratulations! Please come to the front 🎉</p>
            </motion.div>
          )}

          {view === 'final' && (
            <Fade key="final">
              <div className="w-full text-center" style={{ maxWidth: 'min(92vw, 150vh)' }}>
                <h2 className="font-black text-white" style={{ fontSize: 'clamp(1.8rem, 5.6vh, 8rem)' }}>Congratulations to our winners! 🎉</h2>
                <div className="mt-[4vh] space-y-[2vh]">
                  {winners.map((w) => (
                    <div key={w.position} className="flex items-center justify-between gap-6 rounded-3xl bg-white/[0.07] px-[2.4vw] py-[1.8vh] text-left ring-1 ring-white/15">
                      <span className="shrink-0 font-black text-arena-gold" style={{ fontSize: 'clamp(1.2rem, 3.6vh, 7rem)' }}>{prizeLabel(w.position)}</span>
                      <span className="min-w-0 break-words text-right font-black text-white" style={{ fontSize: 'clamp(1.4rem, 4.4vh, 8rem)' }}>#{padTicket(w.ticket)} · {w.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Fade>
          )}
        </AnimatePresence>
      </main>

      {/* winners so far, shown under every other view */}
      {winners.length > 0 && view !== 'final' && (
        <footer className="flex flex-wrap items-center justify-center gap-3 pb-1">
          {winners.map((w) => (
            <div key={w.position} className="rounded-full bg-white/10 px-5 py-2 font-bold text-white ring-1 ring-white/15" style={{ fontSize: 'clamp(0.9rem, 2.2vh, 3.2rem)' }}>
              <span className="mr-2 text-arena-gold">{ordinalOf(w.position)}</span>#{padTicket(w.ticket)} · {w.name}
            </div>
          ))}
        </footer>
      )}

      {!connected && loaded && (
        <div className="absolute bottom-3 right-4 flex items-center gap-2 rounded-full bg-black/40 px-3 py-1 text-xs font-semibold text-arena-yellow">
          <span className="h-2 w-2 animate-pulse rounded-full bg-arena-yellow" /> Reconnecting…
        </div>
      )}
    </div>
  );
}

function Fade({ children }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.35 }} className="flex w-full justify-center">
      {children}
    </motion.div>
  );
}
