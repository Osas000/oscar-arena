// Oscar Draw BIG SCREEN (#/draw/stage): welcome -> wall of numbers -> winner -> podium. Read-only.
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import Logo from '../components/Logo.jsx';
import QrCode from '../components/QrCode.jsx';
import { GUEST_URL, padTicket, ordinalOf } from '../lib/draw.js';
import { useRaffleLive } from '../lib/useRaffleLive.js';
import { confettiBurst } from '../lib/confetti.js';
import { listenForRemote, reportToHost } from '../lib/projector.js';
import { initAudio, tick, startMusic, stopMusic, playSpin, playApplause, playPodium, setSoundEnabled, isSoundEnabled } from '../lib/audio.js';

const WELCOME = 'Welcome to Oscar Raffle Draw';
const big = (vh) => ({ fontSize: `clamp(1.1rem, ${vh}vh, 14rem)` });
const gold = 'btn-3d font-display px-12 py-3 uppercase tracking-wider';

// A deep, slow male voice when the device has one (Windows: Microsoft David/Guy/Mark; Chrome: Google UK English Male), plus a low pitch.
const DEEP_VOICES = [/google uk english male/i, /microsoft (guy|david|mark|ryan|christopher|eric|george)/i, /daniel/i, /\bmale\b/i, /\balex\b/i, /\bfred\b/i];
function pickVoice() {
  const all = (window.speechSynthesis.getVoices() || []).filter((v) => /^en/i.test(v.lang));
  for (const re of DEEP_VOICES) { const v = all.find((x) => re.test(x.name)); if (v) return v; }
  return all[0] || null;
}
function speak(onDone) {
  try {
    // The voice belongs to the TV/laptop window only: a phone (coarse pointer, small screen) stays silent.
    const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(window.screen.width, window.screen.height) < 700;
    if (phone || !isSoundEnabled()) { if (onDone) onDone(); return; }
    const s = window.speechSynthesis;
    s.cancel();
    const go = () => {
      const u = new window.SpeechSynthesisUtterance(`${WELCOME}!`);
      const v = pickVoice();
      if (v) u.voice = v;
      u.pitch = 0.4;
      u.rate = 0.8;
      u.volume = 1;
      u.onend = () => onDone && onDone();
      u.onerror = () => onDone && onDone();
      s.speak(u);
    };
    if (s.getVoices().length) go();
    else { // the voice list loads late on some browsers
      let fired = false;
      const once = () => { if (!fired) { fired = true; go(); } };
      s.addEventListener('voiceschanged', once, { once: true });
      setTimeout(once, 600);
    }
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
    <div ref={box} className="min-h-0 w-full flex-1 overflow-hidden glow-ring rounded-3xl bg-black/30 ring-2 ring-arena-gold/50">
      <div className="grid h-full content-center justify-center" style={{ gridTemplateColumns: `repeat(${cols}, ${tile - 1}px)`, gridAutoRows: `${tile / 1.7 - 1}px` }}>
        {numbers.map((t) => (
          <div key={t} className={`m-[6%] flex items-center justify-center rounded-lg font-hud font-black tabular-nums ${lit === t ? 'z-10 scale-125 bg-arena-gold text-arena-navy shadow-[0_0_30px_#FFB81C]' : 'bg-white/[0.09] text-white ring-1 ring-white/10'}`}
            style={{ fontSize: tile * 0.27 }}>{padTicket(t)}</div>
        ))}
      </div>
    </div>
  );
}

function Podium({ winners }) {
  const by = (p) => winners.find((w) => w.position === p);
  const extras = winners.filter((w) => w.position > 3).sort((a, b) => a.position - b.position);
  const k = extras.length ? 0.6 : 1; // more prizes than 3: shorter podium, the rest listed below
  const blocks = [[by(2), `${30 * k}vh`, 'from-slate-200 to-slate-500', 0.8, '🥈'], [by(1), `${42 * k}vh`, 'from-yellow-200 to-yellow-600', 1.6, '🏆'], [by(3), `${22 * k}vh`, 'from-amber-500 to-amber-900', 0.2, '🥉']];
  return (
    <div className="flex w-full flex-1 flex-col items-center justify-end">
      <h2 className="font-display text-gold-grad mb-auto font-bold uppercase tracking-wide" style={big(7)}>Congratulations to our winners!</h2>
      <div className="flex w-full max-w-[1400px] items-end justify-center gap-[1.5vw]">
        {blocks.map(([w, h, grad, delay, medal]) => w && (
          <div key={w.position} className="flex w-1/3 flex-col items-center text-center">
            <motion.div initial={{ opacity: 0, y: -60 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: delay + 0.5, type: 'spring' }}>
              <div style={big(8)}>{medal}</div>
              <div className="font-display break-words font-bold text-white" style={big(5.6)}>{w.name}</div>
              <div className="font-hud font-black text-arena-gold" style={big(4)}>#{padTicket(w.ticket)}</div>
            </motion.div>
            <motion.div initial={{ height: 0 }} animate={{ height: h }} transition={{ delay, duration: 0.8 }}
              className={`flex w-full items-start justify-center overflow-hidden rounded-t-3xl bg-gradient-to-b ${grad}`}>
              <span className="font-black text-black/60" style={big(9)}>{ordinalOf(w.position)}</span>
            </motion.div>
          </div>
        ))}
      </div>
      {extras.length > 0 && (
        <div className="mt-[1.5vh] grid w-full max-w-[1400px] grid-cols-2 gap-x-[3vw] gap-y-[0.6vh]">
          {extras.map((w) => (
            <div key={w.position} className="truncate rounded-lg bg-white/10 px-[1vw] py-[0.4vh] font-bold text-white" style={big(2.3)}>
              <span className="text-arena-gold">{ordinalOf(w.position)}</span> · #{padTicket(w.ticket)} · {w.name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function DrawStage() {
  const [entered, setEntered] = useState(() => { try { return sessionStorage.getItem('oscar-stage-in') === '1'; } catch { return false; } });
  const [spin, setSpin] = useState(null);     // { label, lit, numbers }
  const [reveal, setReveal] = useState(null); // stays until the next spin
  const [isFull, setIsFull] = useState(false);
  const tv = /\/stage\/tv/.test(window.location.hash); // opened by the host's "Project to TV" button
  const [idle, setIdle] = useState(false);
  const enteredRef = useRef(entered);
  enteredRef.current = entered;
  const timers = useRef([]);
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };

  const enter = () => { try { sessionStorage.setItem('oscar-stage-in', '1'); } catch { /* ignore */ } setEntered(true); };

  // Speaker button / remote: say the welcome again AND write it out again from the first word.
  const [welcomeKey, setWelcomeKey] = useState(0);
  const [muted, setMuted] = useState(() => !isSoundEnabled());
  const replayWelcome = () => {
    if (enteredRef.current) return;
    initAudio(); stopMusic();
    setWelcomeKey((k) => k + 1);
    speak();
  };
  const toggleSound = () => {
    const next = !isSoundEnabled();
    setSoundEnabled(next);
    setMuted(!next);
    if (!next) { stopMusic(); try { window.speechSynthesis.cancel(); } catch { /* none */ } }
    else { initAudio(); if (enteredRef.current) startMusic(); }
  };
  useEffect(() => {
    reportToHost({ entered, muted });
    const t = setInterval(() => reportToHost({ entered, muted }), 2000); // so a remote opened later still learns the state
    return () => clearInterval(t);
  }, [entered, muted]);

  const onSpin = useCallback((p) => {
    clearTimers();
    enter();
    setReveal(null);
    stopMusic();
    window.speechSynthesis?.cancel();
    const D = Math.max(3000, p.durationMs || 7000);
    const run = D * 0.86;
    const numbers = [...(p.reel || [p.ticket])].sort((a, b) => a - b);
    // Announcement first: 'SPIN FOR 3RD PRIZE' then 3 - 2 - 1, so the room knows the spin is coming.
    const O = 3600;
    setSpin({ label: p.label, lit: null, numbers, intro: 3 });
    tick();
    later(() => { tick(); setSpin((s) => s && { ...s, intro: 2 }); }, 1000);
    later(() => { tick(); setSpin((s) => s && { ...s, intro: 1 }); }, 2000);
    later(() => { tick(); setSpin((s) => s && { ...s, intro: 0 }); }, 3000);
    later(() => { setSpin((s) => s && { ...s, intro: null }); playSpin(run / 1000); }, O);
    const N = Math.max(30, Math.round(run / 110));
    let last = null;
    for (let i = 1; i <= N; i++) {
      const x = i / N;
      later(() => {
        let v = p.ticket;
        if (i < N) do { v = numbers[Math.floor(Math.random() * numbers.length)]; } while (numbers.length > 1 && v === last);
        last = v;
        setSpin((s) => s && { ...s, lit: v });
        tick();
      }, O + run * (0.3 * x + 0.7 * x * x * x));
    }
    later(() => {
      setReveal({ label: p.label, position: p.position, ticket: p.ticket, name: p.name });
      setSpin(null);
      playApplause();
      playPodium();
      confettiBurst(null, { count: 260, duration: 5200 });
    }, O + D);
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
    const go = () => {
      initAudio();
      if (enteredRef.current) startMusic();
      // The projector window fills the TV with the very first click.
      if (tv && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch?.(() => {});
    };
    window.addEventListener('pointerdown', go, { once: true });
    const sync = () => setIsFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', sync);
    navigator.wakeLock?.request('screen').catch(() => {});
    return () => { window.removeEventListener('pointerdown', go); document.removeEventListener('fullscreenchange', sync); };
  }, []);
  // Commands from the laptop's TV remote.
  useEffect(() => listenForRemote({
    next: () => { initAudio(); window.speechSynthesis?.cancel(); enter(); },
    speak: () => replayWelcome(),
    sound: () => toggleSound(),
    fullscreen: () => { initAudio(); if (enteredRef.current) startMusic(); },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Hide the mouse pointer on the TV a moment after it stops moving.
  useEffect(() => {
    let t;
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 2500); };
    wake();
    window.addEventListener('mousemove', wake);
    return () => { clearTimeout(t); window.removeEventListener('mousemove', wake); };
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
  if (spin && spin.intro != null) {
    body = (
      <div className="relative flex flex-1 flex-col items-center justify-center gap-[3vh] text-center">
        <motion.p key={spin.label} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          className="font-display font-bold uppercase tracking-[0.18em] text-white" style={big(5)}>Get ready</motion.p>
        <motion.h2 key={'l' + spin.label} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 12 }}
          className="font-display text-gold-grad font-black uppercase" style={{ fontSize: 'clamp(2.2rem, 11vh, 9rem)', lineHeight: 1.05 }}>Spin for {spin.label}</motion.h2>
        <motion.div key={'n' + spin.intro} initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }}
          className="font-hud font-black text-white" style={{ fontSize: 'clamp(6rem, 34vh, 36rem)', lineHeight: 1, textShadow: '0 0 80px rgba(255,184,28,0.9)' }}>
          {spin.intro > 0 ? spin.intro : 'GO!'}
        </motion.div>
      </div>
    );
  } else if (!entered) {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-[5vh] text-center">
        <Logo size={120} />
        <h1 key={welcomeKey} className="font-display text-gold-grad font-bold uppercase tracking-wide" style={big(10)} aria-label={WELCOME}>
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
        className="relative flex flex-1 flex-col items-center justify-center text-center">
        {/* slowly turning gold sunburst behind the winner */}
        <motion.div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 -z-0 aspect-square w-[150vh] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: 'repeating-conic-gradient(from 0deg, rgba(255,184,28,0.20) 0deg 7deg, transparent 7deg 20deg)', WebkitMaskImage: 'radial-gradient(circle, #000 12%, transparent 62%)', maskImage: 'radial-gradient(circle, #000 12%, transparent 62%)' }}
          animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 40, ease: 'linear' }} />
        <motion.p className="font-display relative font-bold uppercase tracking-[0.2em] text-arena-gold" style={big(5.6)}
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}>{ordinalOf(reveal.position)} position · {reveal.label}</motion.p>
        <motion.div className="relative font-hud font-black text-white" style={{ fontSize: 'clamp(5rem, 32vh, 40rem)', lineHeight: 1.1 }}
          animate={{ textShadow: ['0 0 30px rgba(255,184,28,0.35)', '0 0 90px rgba(255,184,28,0.95)', '0 0 30px rgba(255,184,28,0.35)'] }}
          transition={{ repeat: Infinity, duration: 2.2 }}>#{padTicket(reveal.ticket)}</motion.div>
        <motion.div className="font-display text-gold-grad relative font-bold" style={big(12)}
          initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5, type: 'spring' }}>{reveal.name}</motion.div>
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
        <p className="font-display text-center font-bold uppercase tracking-[0.2em] text-arena-gold" style={big(4)}>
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
    <div className="relative flex h-screen w-full flex-col overflow-hidden px-[3vw] py-[2.4vh]" style={{ cursor: idle && isFull ? 'none' : undefined }}>
      <header className="flex items-center justify-between gap-4">
        <div className="font-display font-bold uppercase tracking-[0.12em] text-white" style={big(3.4)}>OSCAR <span className="text-gold-grad">DRAW</span></div>
        <div className="flex items-center gap-3">
          {!entered && (
            <button onClick={replayWelcome} aria-label="Play the welcome voice again" title="Play the welcome voice again"
              className="btn-3d radar rounded-full px-5 py-2" style={big(3)}>🔊</button>
          )}
          <button onClick={toggleSound} className="btn-ghost px-3 py-1.5 text-sm opacity-40 hover:opacity-100">{muted ? 'Sound off' : 'Sound on'}</button>
          <button onClick={full} className="btn-ghost px-3 py-1.5 text-sm opacity-40 hover:opacity-100">{isFull ? 'Exit full screen' : 'Full screen'}</button>
        </div>
      </header>
      {body}
      {tv && !isFull && (
        <div className="pointer-events-none absolute inset-x-0 top-[1.6vh] flex justify-center">
          <span className="rounded-full bg-arena-gold px-6 py-2 font-black text-arena-navy shadow-2xl" style={big(2.2)}>Click once anywhere to fill the whole screen · Esc to leave</span>
        </div>
      )}
      {!connected && loaded && <div className="absolute bottom-3 right-4 text-xs font-semibold text-arena-yellow">Reconnecting…</div>}
    </div>
  );
}
