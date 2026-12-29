// Host live screen — the projector view: lobby w/ PIN, live question,
// answer counts, reveal distribution, scoreboard, podium, done/results.
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useHost } from '../store/useHost.js';
import Logo from '../components/Logo.jsx';
import TimerBar from '../components/TimerBar.jsx';
import Countdown from '../components/Countdown.jsx';
import Podium from '../components/Podium.jsx';
import { confettiBurst } from '../lib/confetti.js';
import { playCorrect, initAudio, startMusic, stopMusic, playApplause, playPodium, playReveal, playRegister } from '../lib/audio.js';
import QrCode from '../components/QrCode.jsx';
import { qrSvg, SITE_URL } from '../lib/draw.js';
import { openProjector, prepareProjector, listenForRemote } from '../lib/projector.js';
import FitBox from '../components/FitBox.jsx';
import TvRemote from '../components/TvRemote.jsx';
import Avatar from '../components/Avatar.jsx';

// Where the QR code sends phones: the play screen, where they type the game PIN and their name.
const PLAY_URL = `${SITE_URL}/#/player`;

// A4 sheet with the QR, the web address and the game PIN, ready to print or save as PDF.
async function printJoinCard(url, pin, title) {
  const w = window.open('', '_blank');
  if (!w) return;
  try {
    const svg = await qrSvg(url);
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Join ${esc(title)}</title><style>
      @page{size:A4;margin:12mm} body{font-family:Arial,Helvetica,sans-serif;text-align:center;color:#0B1B3B;margin:0}
      h1{font-size:44px;margin:18px 0 4px} h2{font-size:26px;margin:0 0 18px;color:#555;font-weight:600}
      .qr{width:420px;height:420px;margin:0 auto;border:6px solid #0B1B3B;border-radius:24px;padding:14px;box-sizing:border-box}
      .pin{font-size:96px;font-weight:900;letter-spacing:12px;margin:22px 0 4px;font-family:Consolas,monospace}
      .url{font-size:28px;font-weight:700;word-break:break-all;margin-top:10px} p{font-size:22px}
      </style></head><body><h1>OSCAR ARENA</h1><h2>${esc(title)}</h2><div class="qr">${svg}</div>
      <p>1. Scan the code &nbsp; 2. Type the game PIN shown on the big screen &nbsp; 3. Type your name</p>
      <div class="url">${esc(url)}</div>
      <script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
    w.document.close();
  } catch { w.close(); }
}

// Same keys as the players see on their phones: colour + shape + 3D edge.
const TILES = [
  { c1: '#ffe27a', c2: '#ffc021', edge: '#b07a00', label: '◆' },
  { c1: '#ffe27a', c2: '#ffc021', edge: '#b07a00', label: '▲' },
  { c1: '#ffe27a', c2: '#ffc021', edge: '#b07a00', label: '■' },
  { c1: '#ffe27a', c2: '#ffc021', edge: '#b07a00', label: '●' },
  { c1: '#ffe27a', c2: '#ffc021', edge: '#b07a00', label: '⬠' },
  { c1: '#ffe27a', c2: '#ffc021', edge: '#b07a00', label: '⬢' },
];

// Big-screen option text: steps down with length so even a long sentence fits its key.
function bigFit(t = '') {
  const n = String(t).length;
  if (n <= 14) return 'text-base sm:text-2xl lg:text-4xl';
  if (n <= 32) return 'text-sm sm:text-xl lg:text-3xl';
  if (n <= 64) return 'text-sm sm:text-lg lg:text-2xl';
  if (n <= 110) return 'text-xs sm:text-base lg:text-xl';
  return 'text-xs sm:text-sm lg:text-lg';
}

// tv = the audience window on the projector: same game, no host controls.
export default function HostLive({ onExit, tv = false }) {
  const h = useHost();
  const { live, phase, question, reveal, answeredCount, playerCount, scoreboard, podium, done, players, locked, countdownDeadline, countdownDuration, serverOffset, error, pending } = h;
  const tvWin = useRef(null);
  const [tvOpen, setTvOpen] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [idle, setIdle] = useState(false);
  const [tvReady, setTvReady] = useState(false);
  const [resultPage, setResultPage] = useState(0);
  useEffect(() => { if (!tv) prepareProjector(); }, [tv]);

  const project = async () => {
    const r = await openProjector(`${window.location.origin}/#/host/tv`, 'oscar-quiz-tv');
    setTvReady(Boolean(r.allowed));
    if (r.opened) { tvWin.current = r.win; setTvOpen(true); }
  };
  // While the TV window is open it makes all the sound, so the laptop does not play a second copy.
  useEffect(() => {
    if (!tvOpen) return undefined;
    const t = setInterval(() => { if (tvWin.current?.closed) setTvOpen(false); }, 1000);
    return () => clearInterval(t);
  }, [tvOpen]);

  useEffect(() => {
    if (!tv) return undefined;
    let timer;
    let lock;
    const move = () => { setIdle(false); clearTimeout(timer); timer = setTimeout(() => setIdle(true), 2500); };
    const change = () => setIsFull(Boolean(document.fullscreenElement));
    const click = () => {
      initAudio();
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      navigator.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    };
    move();
    const unlisten = listenForRemote({ fullscreen: initAudio });
    window.addEventListener('mousemove', move);
    window.addEventListener('click', click);
    document.addEventListener('fullscreenchange', change);
    return () => { unlisten(); clearTimeout(timer); lock?.release?.(); window.removeEventListener('mousemove', move); window.removeEventListener('click', click); document.removeEventListener('fullscreenchange', change); };
  }, [tv]);

  useEffect(() => {
    if (phase === 'podium') confettiBurst(document.body);
    if (phase === 'done') confettiBurst(document.body, { count: 240 });
  }, [phase]);

  // Sound on the projector: music in the lobby, a chime for every arrival, applause + fanfare at the podium.
  useEffect(() => {
    if (tvOpen) { stopMusic(); return; }
    initAudio();
    if (phase === 'lobby') startMusic(); else stopMusic();
    if (phase === 'reveal') playReveal();
    if (phase === 'podium') { playPodium(); playApplause(); }
    if (phase === 'done') playApplause(5);
  }, [phase, tvOpen]);
  const seenPlayers = useRef(playerCount);
  useEffect(() => {
    if (!tvOpen && playerCount > seenPlayers.current && phase === 'lobby') playRegister();
    seenPlayers.current = playerCount;
  }, [playerCount, phase, tvOpen]);
  useEffect(() => {
    const wake = () => initAudio();
    window.addEventListener('pointerdown', wake);
    return () => { window.removeEventListener('pointerdown', wake); stopMusic(); };
  }, []);


  const canStart = playerCount > 0;

  // Long final results are shown 30 at a time and turn by themselves (a TV cannot be scrolled).
  const results = done?.results || [];
  const pages = Math.max(1, Math.ceil(results.length / 30));
  useEffect(() => {
    if (phase !== 'done' || pages < 2) return undefined;
    const t = setInterval(() => setResultPage((n) => n + 1), 8000);
    return () => clearInterval(t);
  }, [phase, pages]);
  const page = resultPage % pages;
  const cols = results.length > 20 ? 3 : results.length > 10 ? 2 : 1;
  const crowd = players.length > 80 ? 'many' : players.length > 24 ? 'some' : 'few';

  return (
    <div className={`${tv && !isFull ? 'pt-8 ' : ''}relative flex h-[100dvh] flex-col overflow-hidden ${tv && idle ? 'cursor-none' : ''}`}>
      {tv && !isFull && <div className="fixed inset-x-0 top-0 z-50 bg-arena-gold py-1 text-center text-sm font-black text-arena-navy">Click once anywhere to fill the whole screen</div>}

      <header className="glass relative z-10 mx-3 mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-2xl px-4 py-2.5 sm:mx-6 sm:mt-4">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={42} />
          <span className="truncate font-display text-xl font-bold text-white sm:text-2xl">{live?.quizTitle || 'OSCAR ARENA'}</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          {live && <span className="hud-pill font-mono text-xs font-bold text-white/85 sm:text-sm">PIN <span className="text-arena-gold">{live.pin}</span></span>}
          {!tv && <button onClick={project} className="btn-3d px-3 py-1.5 text-xs sm:text-sm">📺 {tvOpen ? 'TV is on' : tvReady ? 'Allowed: click again' : 'Project to TV'}</button>}
          {!tv && <button onClick={onExit} disabled={pending === 'end'}
            className="btn-ghost px-3 py-1.5 text-xs hover:!bg-white/20 sm:text-sm">
            {pending === 'end' ? <><span className="arena-spinner" />Ending…</> : 'End session'}
          </button>}
        </div>
      </header>

      <FitBox className="z-10 mt-2">
      <AnimatePresence mode="wait">
        {/* ------------------------------ LOBBY ------------------------------ */}
        {phase === 'lobby' && live && (
          <motion.div key="lobby" className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-6 text-center sm:px-6"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="mb-1 text-xs font-bold tracking-[0.4em] text-arena-gold sm:text-sm">JOIN AT</div>
            <div className="mb-5 w-full break-all px-2 font-mono text-lg font-black text-white sm:text-2xl lg:text-4xl">{window.location.host || 'this screen'}</div>

            <div className="flex w-full max-w-5xl flex-col items-center justify-center gap-5 lg:flex-row lg:gap-8">
              <div className="glass-gold glow-ring w-full max-w-xl rounded-3xl px-3 py-5 sm:px-8 sm:py-7">
                <div className="mb-1 text-xs font-bold tracking-[0.35em] text-white/60 sm:text-sm">GAME PIN</div>
                <div className="whitespace-nowrap px-[0.1em] font-mono font-black leading-tight tracking-[0.04em] text-gold-grad"
                  style={{ fontSize: 'clamp(2.4rem, 11vw, 5.75rem)' }}>{live.pin}</div>
              </div>
              <div className="glass flex items-center gap-4 rounded-3xl px-4 py-4 sm:gap-6 sm:px-6">
                <QrCode text={PLAY_URL} label="QR code to join the quiz" className="aspect-square w-36 sm:w-48 lg:w-56" />
                <div className="max-w-[12rem] text-left">
                  <div className="text-xs font-bold tracking-[0.3em] text-arena-gold sm:text-sm">SCAN TO PLAY</div>
                  <div className="mt-1 font-mono text-xs font-bold leading-snug text-white sm:text-sm">
                    <div className="break-all">{PLAY_URL.replace(/^https?:\/\//, '').replace('/#/player', '')}</div>
                    <div className="text-arena-gold">/#/player</div>
                  </div>
                  <p className="mt-1 text-xs text-white/50 sm:text-sm">then type the game PIN and your name</p>
                  {!tv && <button onClick={() => printJoinCard(PLAY_URL, live.pin, live.quizTitle || 'Live Quiz')}
                    className="btn-ghost mt-3 px-3 py-1.5 text-xs sm:text-sm">🖨 Print QR code</button>}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3 text-white/60">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-arena-green" />
              <span className="font-display text-5xl font-bold text-white sm:text-6xl">{playerCount}</span> joined
              {locked && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-red-300">lobby locked</span>}
            </div>
            {/* Players arriving: game-style avatar chips. */}
            <div className={`mt-5 flex w-full flex-wrap justify-center px-2 ${crowd === 'few' ? 'max-w-4xl gap-2.5' : 'max-w-[96vw] gap-1.5'}`}>
              <AnimatePresence>
                {players.map((p) => (
                  <motion.div
                    key={p.id}
                    initial={{ scale: 0, y: 40, opacity: 0 }}
                    animate={{ scale: 1, y: 0, opacity: 1 }}
                    exit={{ scale: 0, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                    className={`glass flex items-center rounded-full ${crowd === 'few' ? 'gap-3 py-1.5 pl-1.5 pr-5' : crowd === 'some' ? 'gap-2 py-1 pl-1 pr-3' : 'px-2 py-0.5'}`}
                  >
                    {crowd !== 'many' && <Avatar id={p.id} size={crowd === 'few' ? 52 : 28} />}
                    <span className={`font-bold text-white ${crowd === 'few' ? 'text-base sm:text-lg' : 'text-sm'}`}>{p.nickname}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {!tv && <motion.button whileTap={{ scale: canStart && pending !== 'start' ? 0.97 : 1 }}
              onClick={() => { if (canStart && !pending) h.start(); }}
              disabled={!canStart || pending === 'start'}
              className="btn-3d mt-9 px-14 py-4 text-2xl"
            >
              {pending === 'start' ? 'STARTING…' : canStart ? 'START ▶' : 'Waiting for players…'}
            </motion.button>}
            {!tv && !canStart && <p className="mt-3 text-sm text-white/40">At least one player must join before you can start.</p>}
            {!tv && canStart && error && <p className="mt-2 text-sm text-red-300">{error}</p>}
          </motion.div>
        )}

        {/* ------------------------------ COUNTDOWN ------------------------------ */}
        {phase === 'countdown' && countdownDeadline && (
          <motion.div key="countdown" className="relative z-10 flex flex-1 flex-col items-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Countdown deadline={countdownDeadline} serverOffset={serverOffset} duration={countdownDuration} />
          </motion.div>
        )}

        {/* ---------------------------- QUESTION ---------------------------- */}
        {(phase === 'question' || phase === 'reveal') && question && (
          <motion.div key="q" className={`relative z-10 flex flex-1 flex-col items-center px-3 pt-4 sm:px-6 ${tv ? 'justify-center pb-16' : ''}`}
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <span className="hud-pill mb-3 text-xs font-bold tracking-wider text-arena-gold sm:text-sm">
              Question {question.index + 1} of {question.total}
            </span>
            <div className="glass mb-5 w-full max-w-5xl rounded-3xl px-5 py-5 sm:mb-6 sm:px-8 sm:py-7">
              <h1 className="break-words text-center text-xl font-extrabold leading-snug text-white sm:text-3xl lg:text-5xl">{question.prompt}</h1>
            </div>

            {phase === 'question' && (
              <div className="mb-6 w-full max-w-3xl sm:mb-8">
                <TimerBar deadline={question.deadline} totalMs={question.timeLimit * 1000} serverOffset={serverOffset} />
              </div>
            )}

            {/* Answer grid with counts */}
            <div className="grid w-full max-w-5xl grid-cols-2 gap-3 sm:gap-5">
              {question.options.map((opt, i) => {
                // REVEAL ONLY: counts/tick may only render in the reveal phase.
                // While the question is live the grid stays 100% blank: no
                // stale distribution, no correct-choice tick, no hint.
                const isReveal = phase === 'reveal';
                const count = isReveal ? (reveal?.distribution?.[i] || 0) : 0;
                const correct = isReveal && reveal && i === reveal.correctChoice;
                const t = TILES[i] || TILES[0];
                return (
                  <motion.div key={opt.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.07 }}
                    className={`relative flex min-h-20 items-center gap-3 rounded-2xl p-3 text-arena-navy transition-all sm:min-h-28 sm:p-5 ${correct ? 'z-10 scale-[1.02] ring-8 ring-white glow-correct' : ''} ${isReveal && !correct ? 'opacity-35' : ''}`}
                    style={{ background: `linear-gradient(180deg, ${t.c1}, ${t.c2})`, boxShadow: `0 7px 0 ${t.edge}, 0 16px 30px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.45)` }}>
                    <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-black/15 text-xl sm:h-14 sm:w-14 sm:text-3xl" aria-hidden="true">{t.label}</span>
                    <span className={`min-w-0 flex-1 text-left font-extrabold leading-tight [overflow-wrap:anywhere] ${bigFit(question.options.reduce((a, o) => (String(o.text).length > a.length ? String(o.text) : a), ''))}`}>{opt.text}</span>
                    {isReveal && (
                      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 300 }}
                        className="absolute -right-1.5 -top-1.5 flex h-8 w-8 items-center justify-center rounded-full bg-white font-display text-base font-bold text-arena-navy shadow-lg sm:-right-2 sm:-top-2 sm:h-12 sm:w-12 sm:text-2xl">
                        {count}
                      </motion.span>
                    )}
                    {correct && <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white text-xl font-black text-arena-green sm:h-12 sm:w-12 sm:text-3xl">✓</span>}
                  </motion.div>
                );
              })}
            </div>

            {/* answered counter */}
            <div className="mt-7 flex w-full flex-wrap items-center justify-center gap-3 sm:mt-9">
              <div className="h-3 w-32 overflow-hidden rounded-full bg-black/30 ring-1 ring-white/15 sm:w-64">
                <motion.div animate={{ width: `${question.total && phase === 'question' ? (answeredCount / playerCount) * 100 : 0}%` }} className="h-full bg-gradient-to-r from-arena-gold to-yellow-200" />
              </div>
              <span className="font-display text-xl font-bold text-white sm:text-2xl">{answeredCount}/{playerCount}</span>
              {!tv && phase === 'reveal' && (
                <motion.button whileTap={{ scale: pending === 'next' ? 1 : 0.96 }} onClick={() => h.next()}
                  disabled={pending === 'next'}
                  className="btn-3d ml-auto px-6 py-2.5 text-base sm:ml-4 sm:px-8 sm:text-lg">
                  {pending === 'next' ? '…' : 'Next ▶'}
                </motion.button>
              )}
            </div>
          </motion.div>
        )}

        {/* --------------------------- SCOREBOARD --------------------------- */}
        {phase === 'scoreboard' && scoreboard && (
          <motion.div key="sb" className="relative z-10 flex flex-1 flex-col items-center justify-center px-3 sm:px-6"
            initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h2 className="mb-6 font-display text-4xl font-bold tracking-[0.12em] text-gold-grad sm:mb-8 sm:text-6xl">LEADERBOARD</h2>
            <div className="w-full max-w-xl space-y-2 sm:space-y-3">
              {scoreboard.full.slice(0, 10).map((r, i) => {
                const maxScore = Math.max(1, ...scoreboard.full.map((x) => x.total));
                return (
                  <motion.div key={r.playerId} initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }}
                    className={`relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-2.5 sm:gap-4 sm:px-5 sm:py-3 ${i === 0 ? 'glass-gold' : 'glass'}`}>
                    {/* animated score-fill bar behind each row */}
                    <motion.div
                      className="absolute inset-y-0 left-0 bg-gradient-to-r from-arena-gold/20 to-transparent"
                      initial={{ width: 0 }}
                      animate={{ width: `${(r.total / maxScore) * 100}%` }}
                      transition={{ delay: 0.3 + i * 0.1, type: 'spring', stiffness: 60, damping: 20 }}
                    />
                    <span className={`relative w-7 text-center font-display text-2xl font-bold sm:w-9 sm:text-4xl ${i === 0 ? 'text-gold-grad' : 'text-white/50'}`}>{i + 1}</span>
                    <span className="relative"><Avatar id={r.playerId} size={40} crown={i === 0} /></span>
                    <span className="relative min-w-0 flex-1 truncate text-base font-extrabold text-white sm:text-2xl">{r.nickname}</span>
                    <motion.span
                      className="relative font-display text-xl font-bold text-arena-gold sm:text-3xl"
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.5 + i * 0.1, type: 'spring', stiffness: 300 }}
                    >
                      {r.total.toLocaleString()}
                    </motion.span>
                  </motion.div>
                );
              })}
            </div>
            {!tv && <motion.button whileTap={{ scale: pending === 'next' ? 1 : 0.96 }} onClick={() => h.next()}
              disabled={pending === 'next'}
              className="btn-3d mt-8 px-8 py-3 text-lg sm:mt-10 sm:px-12 sm:py-3.5 sm:text-xl">
              {pending === 'next' ? '…' : 'Next Question ▶'}
            </motion.button>}
          </motion.div>
        )}

        {/* ----------------------------- PODIUM ----------------------------- */}
        {phase === 'podium' && podium && (
          <motion.div key="podium" className="relative z-10 flex flex-1 flex-col items-center justify-center px-6"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Podium
              top3={podium.top3}
              myPlayerId={null}
              onAction={tv ? undefined : () => h.finish()}
              actionLabel="Finish & Show Results"
              actionClassName="btn-ghost"
            />
          </motion.div>
        )}

        {/* ------------------------------ DONE ------------------------------ */}
        {phase === 'done' && done && (
          <motion.div key="done" className="relative z-10 flex flex-1 flex-col items-center justify-center px-3 py-6 sm:px-6"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h2 className="mb-6 font-display text-4xl font-bold tracking-[0.1em] text-gold-grad sm:mb-8 sm:text-6xl">FULL RESULTS</h2>
            <div className={`grid w-full gap-2 ${cols === 3 ? 'max-w-6xl grid-cols-3' : cols === 2 ? 'max-w-4xl grid-cols-2' : 'max-w-xl grid-cols-1'}`}>
              {results.slice(page * 30, page * 30 + 30).map((r, j) => { const i = page * 30 + j; return (
                <div key={r.playerId} className={`flex items-center gap-3 overflow-hidden rounded-2xl px-3 py-2 sm:gap-4 sm:px-4 ${i === 0 ? 'glass-gold' : 'glass'}`}>
                  <span className="w-7 shrink-0 text-center font-display text-xl font-bold text-arena-gold sm:w-9 sm:text-2xl">{i + 1}</span>
                  <Avatar id={r.playerId} size={32} crown={i === 0} />
                  <span className="min-w-0 flex-1 truncate font-bold text-white sm:text-lg">{r.nickname}</span>
                  <span className="shrink-0 text-xs text-white/50 sm:text-sm">{r.correct}✓</span>
                  <span className="shrink-0 font-display text-xl font-bold text-arena-gold">{r.total.toLocaleString()}</span>
                </div>
              ); })}
            </div>
            {pages > 1 && <p className="mt-3 text-sm font-bold text-white/60">Places {page * 30 + 1} to {Math.min(results.length, page * 30 + 30)} of {results.length}</p>}
            {!tv && <button onClick={onExit} className="btn-3d mt-8 px-10 py-3 text-base sm:mt-10 sm:text-lg">
              Back to Dashboard
            </button>}
          </motion.div>
        )}
      </AnimatePresence>
      </FitBox>
      {!tv && tvOpen && <><div className="h-24" /><TvRemote winRef={tvWin} onClose={() => setTvOpen(false)} /></>}
    </div>
  );
}
