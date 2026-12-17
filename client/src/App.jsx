// OSCAR ARENA root — routes Player vs Host mode with hash routing.
import { lazy, Suspense, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { usePlayer } from './store/usePlayer.js';
import { useHost, HOST_RESUME_KEY } from './store/useHost.js';
import Landing from './screens/Landing.jsx';
import PlayerJoin from './screens/PlayerJoin.jsx';
import PlayerGame from './screens/PlayerGame.jsx';
import HostLogin from './screens/HostLogin.jsx';
import HostDashboard from './screens/HostDashboard.jsx';
import QuizBuilder from './screens/QuizBuilder.jsx';
import HostLive from './screens/HostLive.jsx';
import DrawGuest from './screens/DrawGuest.jsx';

// Oscar Draw (raffle) screens that guests never need are loaded on demand so
// the guest phones download as little as possible.
const DrawStage = lazy(() => import('./screens/DrawStage.jsx'));
const DrawPoster = lazy(() => import('./screens/DrawPoster.jsx'));
const HostRaffle = lazy(() => import('./screens/HostRaffle.jsx'));

const loadingScreen = (
  <div className="flex min-h-screen items-center justify-center text-white/60"><span className="arena-spinner" />Loading…</div>
);

function parseRoute() {
  const parts = (window.location.hash || '#/').replace(/^#\//, '').split('/').filter(Boolean);
  // The permanent printed QR code opens https://<site>/draw (no hash): that is the guest page.
  const onDrawPath = window.location.pathname.replace(/\/+$/, '') === '/draw';
  if (onDrawPath && !parts.length) return { mode: 'draw', sub: '', param: '' };
  return { mode: parts[0] || 'landing', sub: parts[1] || '', param: parts[2] || '' };
}

export const go = (hash) => { window.location.hash = hash; };

export default function App() {
  const [route, setRoute] = useState(parseRoute());
  useEffect(() => {
    const onChange = () => setRoute(parseRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const player = usePlayer();
  const host = useHost();

  // Auto-connect the player socket once we're in player mode (join screen).
  useEffect(() => {
    if (route.mode === 'player' && !player.socket) player.connect();
  }, [route.mode]);

  // Auto-resume a live host session after a page refresh (network cut /
  // airplane-mode scenario): re-attach to the SAME session instead of making
  // the user re-enter the PIN while the host-lost auto-end is ticking.
  useEffect(() => {
    if (route.mode === 'host') host.tryAutoResume?.();
  }, [route.mode]);

  // TV window: follow the laptop when it hosts a new game.
  const onTv = route.mode === 'host' && route.sub === 'tv';
  useEffect(() => {
    if (!onTv) return undefined;
    const idOf = (v) => { try { return JSON.parse(v)?.sessionId || ''; } catch { return ''; } };
    const follow = (e) => {
      const next = idOf(e.newValue);
      if (e.key === HOST_RESUME_KEY && next && next !== idOf(e.oldValue)) window.location.reload();
    };
    window.addEventListener('storage', follow);
    return () => window.removeEventListener('storage', follow);
  }, [onTv]);

  const screen = (() => {
    // ------------------------------- PLAYER -------------------------------
    if (route.mode === 'player') {
      // After a page refresh we hold a resume context but not yet a playerId:
      // route straight to the game screen which shows "Connecting…" and silently
      // re-attaches our identity. Only show the join form when we truly have no
      // session to resume.
      const resuming = player.resumeToken && !player.playerId && (player.sessionId || player.pin);
      if (player.playerId || resuming) {
        return <PlayerGame onLeave={() => { player.reset(); go('/'); }} onHome={() => { player.reset(); go('/'); }} />;
      }
      if (player.phase === 'left') {
        // Leaving the arena: reset() flips to 'left' — show a clean goodbye
        // instead of flashing the PIN form for the frame before the router
        // lands on the homepage.
        return (
          <div className="flex min-h-screen flex-col items-center justify-center text-center px-6">
            <div className="mb-4 text-5xl">👋</div>
            <h2 className="text-2xl font-bold text-white">See you at the next game!</h2>
            <button onClick={() => { player.reset(); go('/'); }} className="mt-8 rounded-xl bg-arena-gold px-8 py-3 font-bold text-arena-navy hover:brightness-110">
              Back to Home
            </button>
          </div>
        );
      }
      return <PlayerJoin onBack={() => go('/')} />;
    }

    // ------------------------- OSCAR DRAW (raffle) ------------------------
    if (route.mode === 'draw') {
      if (route.sub === 'stage') return <Suspense fallback={loadingScreen}><DrawStage /></Suspense>;
      if (route.sub === 'poster') return <Suspense fallback={loadingScreen}><DrawPoster /></Suspense>;
      return <DrawGuest />;
    }

    // -------------------------------- HOST --------------------------------
    if (route.mode === 'host') {
      // The audience window never shows the PIN form or the dashboard.
      if (route.sub === 'tv') {
        if (host.live && host.phase !== 'idle') return <HostLive tv onExit={() => {}} />;
        return (
          <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
            <img src="/rangers-logo.png" alt="Royal Rangers" className="mb-6 w-40" />
            <h1 className="text-4xl font-black text-arena-gold sm:text-6xl">OSCAR ARENA</h1>
            <p className="mt-3 text-lg text-white/60">The game will appear here shortly</p>
          </div>
        );
      }
      // Restoring from a live session (refresh / airplane-mode recovery): show
      // the silent reconnect screen until auth + live session are back — never
      // flash the PIN form or a stale dashboard mid-restore.
      if (host.restoring && !host.live) {
        return (
          <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
            <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.6, ease: 'linear' }} className="mb-6 text-5xl">🧭</motion.div>
            <h2 className="text-xl font-bold text-white">Reconnecting to your session…</h2>
            <p className="mt-2 text-sm text-white/50">Hold on, we're getting you back in.</p>
          </div>
        );
      }
      if (!host.authed) return <HostLogin onBack={() => go('/')} />;

      if (route.sub === 'builder') {
        return (
          <QuizBuilder
            quizId={route.param}
            onBack={() => go('/host')}
            onHost={(id) => { host.hostGame(id).then(() => go('/host/live')).catch(() => go('/host')); }}
          />
        );
      }

      if (route.sub === 'raffle') {
        return <Suspense fallback={loadingScreen}><HostRaffle onBack={() => go('/host')} /></Suspense>;
      }

      if (host.live && host.phase !== 'idle') {
        return <HostLive onExit={() => { host.end().then(() => { host.destroy(); go('/host'); }); }} />;
      }

      return (
        <HostDashboard
          onOpenBuilder={(id) => go(`/host/builder/${id}`)}
          // NO navigation from the closure: the router switches to HostLive
          // the moment the store flips live+phase. This is what kills the
          // ghost-host bug (clicking Host, editing, and the game hosting
          // itself behind your back when the slow ack finally landed).
          onHost={(id) => { host.hostGame(id).catch(() => {}); }}
        />
      );
    }

    // ------------------------------ LANDING -------------------------------
    return <Landing />;
  })();

  return (
    <>
      {/* Arena ambience: drifting nebula + rising sparkles, behind all screens */}
      <div className="arena-ambience" aria-hidden="true">
        {SPARKS.map((sp) => (
          <span
            key={sp.id}
            className="arena-spark"
            style={{
              left: `${sp.x}%`,
              width: sp.s,
              height: sp.s,
              animationDuration: `${sp.d}s`,
              animationDelay: `${sp.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="relative z-10">{screen}</div>
    </>
  );
}

const SPARKS = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  x: (i * 137.5) % 100,
  s: 2 + ((i * 7) % 4),
  d: 9 + ((i * 3) % 8),
  delay: (i * 1.7) % 12,
}));