// Oscar Draw BIG SCREEN (#/draw/stage): welcome -> wall of numbers -> winner -> podium. Read-only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import Logo from '../components/Logo.jsx';
import QrCode from '../components/QrCode.jsx';
import { GUEST_URL, padTicket, ordinalOf } from '../lib/draw.js';
import { useRaffleLive } from '../lib/useRaffleLive.js';
import { confettiBurst } from '../lib/confetti.js';
import { initAudio, tick, startMusic, stopMusic, playSpin, playApplause, playPodium } from '../lib/audio.js';

const WELCOME = 'Welcome to Oscar Raffle Draw';
const big = (vh) => ({ fontSize: `clamp(1.1rem, ${vh}vh, 14rem)` });
const gold = 'rounded-2xl bg-arena-gold px-8 py-3 font-black text-arena-navy shadow-xl';

function speak(onDone) {
  try {
    const s = window.speechSynthesis;
    s.cancel();
    const u = new window.SpeechSynthesisUtterance(`${WELCOME}!`);
    u.rate = 0.85;
    u.volume = 1;
    u.onend = () => onDone && onDone();
    u.onerror = () => onDone && onDone();
    s.speak(u);
  } catch { if (onDone) onDone(); /* no voice on this device */ }
}

// Every number on one screen: pick the column count that gives the biggest tiles.
function Wall({ numbers, lit }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 800, h: 400 });
  useEffect(() => {
    const ro = new window.ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const n = Math.max(1, numbers.length);
  let cols = 1; let tile = 0;
  for (let c = 1; c <= n; c++) {
    const t = Math.min(size.w / c, (size.h / Math.ceil(n / c)) * 1.7);
    if (t > tile) { tile = t; cols = c; }
  }
  tile = Math.min(tile, size.w / 4);
  return (
    <div ref={box} className="min-h-0 w-full flex-1 overflow-hidden rounded-3xl bg-black/30 ring-2 ring-arena-gold/50">
      <div className="grid h-full content-center justify-center" style={{ gridTemplateColumns: `repeat(${cols}, ${tile - 1}px)`, gridAutoRows: `${tile / 1.7 - 1}px` }}>
        {numbers.map((t) => (
          <div key={t} className={`m-[6%] flex items-center justify-center rounded-lg font-hud font-black tabular-nums ${lit === t ? 'z-10 scale-125 bg-arena-gold text-arena-navy shadow-[0_0_30px_#FFB81C]' : 'bg-white/10 text-white'}`}
            style={{ fontSize: tile * 0.27 }}>{padTicket(t)}</div>
        ))}
      </div>
    </div>
  );
}

function Podium({ winners }) {
  const by = (p) => winners.find((w) => w.position === p);
  const blocks = [[by(2), '30vh', 'from-slate-200 to-slate-500', 0.8, '🥈'], [by(1), '42vh', 'from-yellow-200 to-yellow-600', 1.6, '🏆'], [by(3), '22vh', 'from-amber-500 to-amber-900', 0.2, '🥉']];
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-end">
      <h2 className="mb-auto font-black text-white" style={big(6)}>Congratulations to our winners!</h2>
      <div className="flex w-full max-w-[1400px] items-end justify-center gap-[1.5vw]">
        {blocks.map(([w, h, grad, delay, medal]) => w && (
          <div key={w.position} className="flex w-1/3 flex-col items-center text-center">
            <motion.div initial={{ opacity: 0, y: -60 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delay + 0.5, type: 'spring' }}>
              <div style={big(8)}>{medal}</div>
              <div className="break-words font-black text-white" style={big(5)}>{w.name}</div>
              <div className="font-hud font-black text-arena-gold" style={big(4)}>#{padTicket(w.ticket)}</div>
            </motion.div>
            <motion.div initial={{ height: 0 }} animate={{ height: h }} transition={{ delay, duration: 0.8 }}
              className={`flex w-full items-start justify-center overflow-hidden rounded-t-3xl bg-gradient-to-b ${grad}`}>
              <span className="font-black text-black/60" style={big(9)}>{ordinalOf(w.position)}</span>
            </motion.div>
          </div>
        ))}
      </div>
      {winners.filter((w) => w.position > 3).map((w) => (
        <div key={w.position} className="font-bold text-white/80" style={big(2.4)}>{ordinalOf(w.position)}: #{padTicket(w.ticket)} {w.name}</div>
      ))}
    </div>
  );
}

export default function DrawStage() {
  const [entered, setEntered] = useState(() => { try { return sessionStorage.getItem('oscar-stage-in') === '1'; } catch { return false; } });
  const [spin, setSpin] = useState(null);     // { label, lit, numbers }
  const [reveal, setReveal] = useState(null); // stays until the next spin
  const [isFull, setIsFull] = useState(false);
  const enteredRef = useRef(entered);
  enteredRef.current = entered;
  const timers = useRef([]);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };

  const enter = () => { try { sessionStorage.setItem('oscar-stage-in', '1'); } catch { /* ignore */ } setEntered(true); };

  const onSpin = useCallback((p) => {
    clearTimers();
    enter();
    setReveal(null);
    stopMusic();
    window.speechSynthesis?.cancel();
    const D = Math.max(3000, p.durationMs || 7000);
    const run = D * 0.86;
    const numbers = [...(p.reel || [p.ticket])].sort((a, b) => a - b);
    playSpin(run / 1000);
    const N = Math.max(30, Math.round(run / 110));
    let last = null;
    setSpin({ label: p.label, lit: null, numbers });
    for (let i = 1; i <= N; i++) {
      const x = i / N;
      later(() => {
        let v = p.ticket;
        if (i < N) do { v = numbers[Math.floor(Math.random() * numbers.length)]; } while (numbers.length > 1 && v === last);
        last = v;
        setSpin((s) => s && { ...s, lit: v });
        tick();
      }, run * (0.3 * x + 0.7 * x * x * x));
    }
    later(() => {
      setReveal({ label: p.label, position: p.position, ticket: p.ticket, name: p.name });
      setSpin(null);
      playApplause();
      playPodium();
      confettiBurst(null, { count: 260, duration: 5200 });
    }, D);
  }, []);

  const { state, connected, loaded } = useRaffleLive({ role: 'stage', on: { onSpin } });
  useEffect(() => () => { clearTimers(); stopMusic(); }, []);
  const raffleId = state?.id;
  useEffect(() => { setReveal(null); setSpin(null); }, [raffleId]);

  const winners = state?.winners || [];
  const done = Boolean(state?.complete && winners.length);
  // After the last winner has had a moment, move on to the podium.
  useEffect(() => {
    if (!done || !reveal) return undefined;
    const t = setTimeout(() => { setReveal(null); playApplause(); }, 12000);
    return () => clearTimeout(t);
  }, [done, reveal]);

  // Browsers only allow sound after a click: the first one starts the background music.
  useEffect(() => {
    const go = () => { initAudio(); if (enteredRef.current) startMusic(); };
    window.addEventListener('pointerdown', go, { once: true });
    const sync = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    navigator.wakeLock?.request('screen').catch(() => {});
    return () => { window.removeEventListener('pointerdown', go); document.removeEventListener('fullscreenchange', sync); };
  }, []);
  // Try to say the welcome as soon as the page opens. Chrome may refuse until someone clicks: the speaker button then repeats it.
  useEffect(() => {
    if (!entered) speak();
    return () => { try { window.speechSynthesis.cancel(); } catch { /* no voice */ } };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Background music plays on the number wall and the podium, never on the welcome page (that has the voice) or during a spin.
  useEffect(() => { if (entered && !spin) startMusic(); }, [spin, entered]);

  const full = () => {
    const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    p?.catch?.(() => {});
  };

  const numbers = spin ? spin.numbers : (state?.tickets || []).filter((t) => !winners.some((w) => w.ticket === t));

  let body;
  if (!entered) {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-[5vh] text-center">
        <Logo size={120} />
        <h1 className="font-black text-white" style={big(9)} aria-label={WELCOME}>
          {WELCOME.split(' ').map((word, i) => (
            <motion.span key={word} className="mx-[1vw] inline-block" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.4 }}>{word}</motion.span>
          ))}
        </h1>
        <button onClick={() => { initAudio(); window.speechSynthesis?.cancel(); enter(); }} className={gold} style={big(3.4)}>Next ➜</button>
      </div>
    );
  } else if (reveal) {
    body = (
      <motion.div key={reveal.ticket} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 140, damping: 12 }}
        className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="font-black uppercase tracking-[0.2em] text-arena-gold" style={big(5)}>{ordinalOf(reveal.position)} position · {reveal.label}</p>
        <div className="font-hud font-black text-white" style={{ fontSize: 'clamp(5rem, 32vh, 40rem)', lineHeight: 1.1 }}>#{padTicket(reveal.ticket)}</div>
        <div className="font-black text-arena-gold" style={big(11)}>{reveal.name}</div>
      </motion.div>
    );
  } else if (done && !spin) {
    body = <Podium winners={winners} />;
  } else if (!state) {
    body = <div className="flex flex-1 items-center justify-center font-black text-white" style={big(6)}>{loaded ? 'Waiting for the host…' : 'Connecting…'}</div>;
  } else {
    const open = state.status === 'open' && !spin;
    body = (
      <div className="flex min-h-0 flex-1 flex-col gap-[2vh]">
        <p className="text-center font-black uppercase tracking-[0.2em] text-arena-gold" style={big(3.4)}>
          {spin ? `Drawing ${spin.label}…` : open ? `Scan to join · ${state.count} registered` : `${numbers.length} numbers in the draw`}
        </p>
        <div className="flex min-h-0 flex-1 gap-[2vw]">
          {open && (
            <div className="flex shrink-0 flex-col items-center justify-center gap-2">
              <QrCode className="aspect-square w-[min(48vh,32vw)]" />
              <div className="font-hud font-bold text-white" style={big(2)}>{GUEST_URL.replace(/^https?:\/\//, '')}</div>
            </div>
          )}
          <Wall numbers={numbers} lit={spin?.lit} />
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden px-[3vw] py-[2.4vh]">
      <header className="flex items-center justify-between gap-4">
        <div className="font-black text-white" style={big(2.8)}>OSCAR <span className="text-arena-gold">DRAW</span></div>
        <div className="flex items-center gap-3">
          {!entered && (
            <button onClick={() => { initAudio(); stopMusic(); speak(); }} aria-label="Play the welcome voice again" title="Play the welcome voice again"
              className="rounded-full bg-arena-gold px-4 py-2 font-black text-arena-navy shadow-lg" style={big(3)}>🔊</button>
          )}
          <button onClick={full} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-semibold text-white opacity-40 hover:opacity-100">{isFull ? 'Exit full screen' : 'Full screen'}</button>
        </div>
      </header>
      {body}
      {!connected && loaded && <div className="absolute bottom-3 right-4 text-xs font-semibold text-arena-yellow">Reconnecting…</div>}
    </div>
  );
}
