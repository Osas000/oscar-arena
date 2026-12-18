// Oscar Draw - the page a guest sees after scanning the QR (https://<site>/draw).
// No login. Type a name, get a random ticket, keep the screen open.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Logo from '../components/Logo.jsx';
import { drawApi, ticketMemory, newToken, padTicket, ordinalOf } from '../lib/draw.js';
import { useRaffleLive } from '../lib/useRaffleLive.js';
import { confettiBurst } from '../lib/confetti.js';

const TWELVE_HOURS = 12 * 60 * 60 * 1000;

export default function DrawGuest() {
  // The phone's secret token: same phone = same ticket, even after a refresh.
  const [token] = useState(() => {
    const mem = ticketMemory.load();
    const t = (mem && mem.token) || newToken();
    if (!mem || !mem.token) ticketMemory.save({ ...(mem || {}), token: t });
    return t;
  });
  const [entry, setEntry] = useState(() => {
    const mem = ticketMemory.load();
    return mem && mem.ticket ? { name: mem.name, ticket: mem.ticket } : null;
  });
  const [removed, setRemoved] = useState(false);
  const [blocked, setBlocked] = useState(null); // { name } when this phone already holds a ticket in another browser
  const [name, setName] = useState('');
  const [hp, setHp] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [spinInfo, setSpinInfo] = useState(null);
  const [slow, setSlow] = useState(false);
  const spinTimer = useRef(null);
  const celebrated = useRef(false);

  const { state, connected, loaded } = useRaffleLive({
    role: 'guest',
    token,
    on: {
      onSpinning: (p) => {
        setSpinInfo(p);
        clearTimeout(spinTimer.current);
        spinTimer.current = setTimeout(() => setSpinInfo(null), (p.durationMs || 7000) + 2500);
      },
      onWon: () => { try { navigator.vibrate && navigator.vibrate([200, 100, 200, 100, 400]); } catch { /* ignore */ } },
    },
  });

  // Tell the guest the server is waking up (Render free plan can take a while after a quiet spell).
  useEffect(() => {
    if (loaded) { setSlow(false); return undefined; }
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [loaded]);

  // Confirm the saved ticket with the server whenever the active raffle changes.
  // If the server lost its data (restart) but this phone remembers a recent ticket, ask for the SAME ticket back.
  const raffleId = state ? state.id : null;
  useEffect(() => {
    if (!raffleId) return undefined;
    let cancelled = false;
    // A ticket remembered from an EARLIER raffle must never show on, or sign this phone into, a new one.
    // (This was the bug: the phone auto-registered on every new raffle with its old name.)
    const before = ticketMemory.load();
    const sameRaffle = !!(before && before.raffleId && before.raffleId === raffleId);
    if (before && before.raffleId !== raffleId) {
      setEntry(null); setRemoved(false); setBlocked(null); celebrated.current = false;
      ticketMemory.save({ token });
    }
    (async () => {
      try {
        const r = await drawApi.lookup(token);
        if (cancelled) return;
        if (r.entry) {
          setEntry({ name: r.entry.name, ticket: r.entry.ticket });
          setRemoved(false);
          ticketMemory.save({ token, name: r.entry.name, ticket: r.entry.ticket, at: Date.now(), raffleId });
          return;
        }
        if (r.removed) { setRemoved(true); setEntry(null); return; }
        // Only when the server lost THIS SAME raffle (restart) do we ask for the same ticket back. Never for a new raffle.
        const mem = ticketMemory.load();
        if (sameRaffle && mem && mem.ticket && mem.at && Date.now() - mem.at < TWELVE_HOURS) {
          try {
            const c = await drawApi.claim(mem.name, mem.ticket, token);
            if (cancelled) return;
            setEntry({ name: c.entry.name, ticket: c.entry.ticket });
            ticketMemory.save({ token, name: c.entry.name, ticket: c.entry.ticket, at: Date.now(), raffleId });
            return;
          } catch { /* ticket gone: fall through to a fresh sign-up */ }
        }
        setEntry(null);
        ticketMemory.save({ token });
        // Another browser on this same phone may already hold a ticket: say so instead of showing the form.
        try { const d = await drawApi.device(token); if (!cancelled) setBlocked(d.used ? { name: d.name } : null); } catch { /* the sign-up still checks */ }
      } catch { /* offline: keep showing the remembered ticket */ }
    })();
    return () => { cancelled = true; };
  }, [raffleId, token]);

  const myWins = entry && state ? (state.winners || []).filter((w) => w.ticket === entry.ticket) : [];
  useEffect(() => {
    if (myWins.length && !celebrated.current) { celebrated.current = true; confettiBurst(null, { count: 220, duration: 4200 }); }
  }, [myWins.length]);

  const join = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setErr('');
    try {
      const r = await drawApi.register(name, token, hp);
      setEntry({ name: r.entry.name, ticket: r.entry.ticket });
      ticketMemory.save({ token, name: r.entry.name, ticket: r.entry.ticket, at: Date.now(), raffleId: state ? state.id : null });
    } catch (e2) {
      if (e2.code === 'DEVICE_USED') setBlocked({ name: '' });
      setErr(e2.message || 'Could not join. Please try again.');
    } finally { setBusy(false); }
  };

  const prizeLabel = (pos) => (state && state.prizes.find((p) => p.position === pos)?.label) || `${ordinalOf(pos)} prize`;
  const winners = state ? [...(state.winners || [])].sort((a, b) => a.position - b.position) : [];

  let body;
  if (!loaded) {
    body = (
      <Centered>
        <div className="arena-spinner mb-4 text-3xl text-arena-gold" />
        <p className="text-lg font-semibold text-white">Getting things ready…</p>
        {slow && <p className="mt-2 max-w-xs text-sm text-white/55">The server is waking up. This can take up to a minute, please wait.</p>}
      </Centered>
    );
  } else if (!state) {
    body = (
      <Centered>
        <div className="float-y mb-3 text-6xl drop-shadow-[0_0_24px_rgba(255,184,28,0.5)]">🎟️</div>
        <h2 className="text-2xl font-black text-white">The draw has not started yet</h2>
        <p className="mt-2 max-w-xs text-sm text-white/60">Keep this page open. It updates by itself as soon as the host opens registration.</p>
      </Centered>
    );
  } else if (myWins.length) {
    const w = [...myWins].sort((a, b) => a.position - b.position)[0];
    body = (
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 14 }}
        className="glow-ring mx-auto w-full max-w-sm rounded-3xl bg-gradient-to-b from-arena-gold to-[#ff9d00] p-1">
        <div className="rounded-[22px] bg-arena-navy px-6 py-9 text-center">
          <div className="text-6xl">🏆</div>
          <h2 className="font-display text-gold-grad mt-3 text-6xl font-bold tracking-wide">YOU WON!</h2>
          <p className="mt-2 text-xl font-bold text-white">{prizeLabel(w.position)}</p>
          <div className="my-5 font-hud text-7xl font-black text-white">#{padTicket(entry.ticket)}</div>
          <p className="text-base font-semibold text-white/90">Congratulations, {entry.name}!</p>
          <p className="mt-3 text-sm text-white/60">Come to the front and show this screen to the host.</p>
        </div>
      </motion.div>
    );
  } else if (entry) {
    body = (
      <div className="mx-auto w-full max-w-sm">
        <motion.div initial={{ scale: 0.9, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 180, damping: 16 }}
          className="glow-ring rounded-3xl bg-gradient-to-b from-arena-gold/90 to-arena-gold/20 p-[2px]">
          <div className="shimmer rounded-[22px] bg-gradient-to-b from-[#12285a] to-arena-navy px-6 py-8 text-center">
            <p className="font-display text-sm font-bold uppercase tracking-[0.4em] text-arena-gold">Your ticket</p>
            <div className="my-2 font-hud text-[6.5rem] font-black leading-none text-white drop-shadow-[0_0_24px_rgba(255,184,28,0.45)]">
              {padTicket(entry.ticket)}
            </div>
            <p className="text-xl font-bold text-white">{entry.name}</p>
            <div className="mx-auto my-5 h-px w-24 bg-white/15" />
            <p className="text-sm font-semibold text-white/85">Keep this screen open</p>
            <p className="mt-1 text-xs leading-relaxed text-white/50">If your number is drawn, your name appears on the big screen and this page shows <span className="text-arena-gold">YOU WON</span>. Taking a screenshot is a good backup.</p>
          </div>
        </motion.div>

        <AnimatePresence>
          {spinInfo && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="btn-3d mt-5 px-4 py-3 text-center">
              <span className="arena-spinner" />Drawing {spinInfo.label}… watch the big screen!
            </motion.div>
          )}
        </AnimatePresence>

        {state.status === 'open' && !spinInfo && (
          <p className="mt-4 text-center text-xs text-white/45">{state.count} {state.count === 1 ? 'person has' : 'people have'} joined so far</p>
        )}
      </div>
    );
  } else if (removed) {
    body = (
      <Centered>
        <div className="mb-3 text-5xl">⚠️</div>
        <h2 className="text-2xl font-black text-white">Your entry was removed</h2>
        <p className="mt-2 max-w-xs text-sm text-white/60">Please speak to the host if you think this is a mistake.</p>
      </Centered>
    );
  } else if (blocked) {
    body = (
      <Centered>
        <div className="mb-3 text-5xl">✅</div>
        <h2 className="text-2xl font-black text-white">This phone already has a ticket</h2>
        <p className="mt-2 max-w-xs text-sm text-white/60">
          {blocked.name ? `Registered as ${blocked.name}. ` : ''}Open the same browser you first used to see your number. If you think this is a mistake, please speak to the host.
        </p>
      </Centered>
    );
  } else if (state.status !== 'open') {
    body = (
      <Centered>
        <div className="mb-3 text-5xl">🔒</div>
        <h2 className="text-2xl font-black text-white">Registration is closed</h2>
        <p className="mt-2 max-w-xs text-sm text-white/60">The draw is about to begin, or has started. Please speak to the host if you have not got a ticket.</p>
      </Centered>
    );
  } else {
    body = (
      <form onSubmit={join} className="mx-auto w-full max-w-sm" autoComplete="off">
        <div className="glass rounded-3xl p-6">
          <h2 className="font-display text-center text-3xl font-bold uppercase tracking-wide text-white">Get your ticket</h2>
          <p className="mt-1 text-center text-sm text-white/55">Type your name and tap Join. You get a random ticket number.</p>

          <label htmlFor="draw-name" className="mt-6 mb-1.5 block text-xs font-bold uppercase tracking-wider text-white/55">Your name</label>
          <input id="draw-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={30}
            autoCapitalize="words" autoComplete="off" autoCorrect="off" spellCheck={false} name="oscar-draw-guest" data-lpignore="true" enterKeyHint="go" placeholder="e.g. Grace Okoro"
            className="field px-4 py-3.5 text-lg font-semibold" />
          {/* honeypot: real people never see or fill this */}
          <input value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true"
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} name="website" />

          {err && <p role="alert" className="mt-3 rounded-xl bg-arena-red/15 px-3 py-2 text-sm font-semibold text-arena-red ring-1 ring-arena-red/30">{err}</p>}

          <motion.button whileTap={{ scale: busy ? 1 : 0.97 }} disabled={busy || name.trim().length < 2}
            className="btn-3d font-display mt-6 w-full py-4 text-2xl uppercase">
            {busy ? <><span className="arena-spinner" />Joining…</> : 'JOIN THE DRAW 🎟️'}
          </motion.button>
          <p className="mt-3 text-center text-[11px] text-white/35">Only your name is kept, for this draw.</p>
        </div>
      </form>
    );
  }

  return (
    <div className="flex min-h-screen flex-col px-4 pb-6 pt-6 safe-top">
      <header className="mb-6 flex flex-col items-center text-center">
        <Logo size={64} />
        <h1 className="font-display mt-3 text-4xl font-bold uppercase tracking-[0.12em] text-white">OSCAR <span className="text-gold-grad">DRAW</span></h1>
        {state && <p className="mt-1 max-w-xs text-sm font-semibold text-white/65">{state.title}</p>}
      </header>

      <main className="flex flex-1 flex-col justify-center">{body}</main>

      {winners.length > 0 && !myWins.length && (
        <section className="glass mx-auto mt-8 w-full max-w-sm rounded-2xl p-4">
          <h3 className="font-display mb-2 text-sm font-bold uppercase tracking-[0.25em] text-arena-gold">Winners so far</h3>
          <ul className="space-y-1.5">
            {winners.map((w) => (
              <li key={w.position} className="flex items-center justify-between gap-3 text-sm">
                <span className="font-semibold text-white/70">{prizeLabel(w.position)}</span>
                <span className="truncate font-bold text-white">#{padTicket(w.ticket)} · {w.name}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!connected && loaded && (
        <p className="mt-4 text-center text-xs text-arena-yellow/80">Reconnecting… your ticket is safe.</p>
      )}
    </div>
  );
}

function Centered({ children }) {
  return <div className="mx-auto flex max-w-sm flex-col items-center px-2 text-center">{children}</div>;
}
