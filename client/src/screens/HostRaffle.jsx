// Oscar Draw - HOST REMOTE (works on a phone or a laptop):  https://<site>/#/host/raffle
// Set up the raffle, open/close registration, SPIN, REDRAW, remove entries, back up and restore.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Logo from '../components/Logo.jsx';
import { drawApi, downloadHostFile, autosave, padTicket, ordinalOf, GUEST_URL } from '../lib/draw.js';
import { useRaffleLive } from '../lib/useRaffleLive.js';
import { dialog } from '../lib/dialog.js';
import { raffleReportPdf } from '../lib/pdf.js';
import { openProjector } from '../lib/projector.js';
import TvRemote from '../components/TvRemote.jsx';

const ROW_LIMIT = 100;

// Opens the big screen as its OWN window and moves it to the second display (TV / projector) when the browser allows it.
// The window is opened first (a click is needed for that), then positioned once the screen list is known.
export default function HostRaffle({ onBack }) {
  const [boot, setBoot] = useState('loading'); // loading | ready | error
  const [bootErr, setBootErr] = useState('');
  const [entries, setEntries] = useState([]);
  const [history, setHistory] = useState([]);
  const [onePhone, setOnePhoneState] = useState(false);
  const tvWin = useRef(null);
  const [tvOpen, setTvOpen] = useState(false);
  useEffect(() => {
    if (!tvOpen) return undefined;
    const t = setInterval(() => { if (tvWin.current?.closed) setTvOpen(false); }, 1000);
    return () => clearInterval(t);
  }, [tvOpen]);
  const [busy, setBusy] = useState('');
  const [toast, setToast] = useState(null);
  const [peek, setPeek] = useState(null);       // the latest winner, shown to the host only AFTER the big screen reveals it
  const [locked, setLocked] = useState(false);  // true while a spin is playing on the big screen
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [showSetup, setShowSetupState] = useState(() => { try { return sessionStorage.getItem('oscar-new-draw') === '1'; } catch { return false; } });
  const setShowSetup = (v) => { setShowSetupState(v); try { if (v) sessionStorage.setItem('oscar-new-draw', '1'); else sessionStorage.removeItem('oscar-new-draw'); } catch { /* private mode */ } };
  const [savedAt, setSavedAt] = useState(() => { const a = autosave.load(); return a ? a.at : null; });
  const fileRef = useRef(null);
  const lockTimer = useRef(null);
  const peekTimer = useRef(null);

  const flash = useCallback((text, kind = 'ok') => {
    setToast({ text, kind, id: Date.now() });
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  const { state, connected, loaded } = useRaffleLive({
    role: 'stage',
    on: {
      onSpin: (p) => {
        setPeek(null);
        setLocked(true);
        clearTimeout(lockTimer.current); clearTimeout(peekTimer.current);
        lockTimer.current = setTimeout(() => setLocked(false), (p.durationMs || 7000) + 1600);
        peekTimer.current = setTimeout(() => setPeek({ label: p.label, ticket: p.ticket, name: p.name }), (p.durationMs || 7000) + 400);
      },
    },
  });
  useEffect(() => () => { clearTimeout(lockTimer.current); clearTimeout(peekTimer.current); }, []);

  // Host-only data: the entry list and the draw history.
  const refresh = useCallback(async () => {
    try {
      const r = await drawApi.active();
      setEntries(r.entries || []);
      setHistory(r.history || []);
      setOnePhoneState(Boolean(r.onePhone));
      setBoot('ready');
    } catch (e) {
      if (e.status === 401) { setBootErr('The admin PIN was not accepted. Sign out and sign in again.'); setBoot('error'); return; }
      setBootErr(e.message || 'Could not reach the server.');
      setBoot((b) => (b === 'ready' ? 'ready' : 'error'));
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  const sig = state ? `${state.id}|${state.count}|${state.status}|${(state.winners || []).length}` : 'none';
  useEffect(() => {
    const t = setTimeout(refresh, 700);
    return () => clearTimeout(t);
  }, [sig, refresh]);

  // Safety net: keep a copy of the whole raffle on THIS device every 20 s.
  useEffect(() => {
    if (!state || !state.id) return undefined;
    const save = async () => {
      try {
        const snap = await drawApi.backup(state.id);
        if (snap && snap.entries) { autosave.save(snap); setSavedAt(Date.now()); }
      } catch { /* try again next time */ }
    };
    const t = setInterval(save, 20000);
    const first = setTimeout(save, 3000);
    return () => { clearInterval(t); clearTimeout(first); };
  }, [state && state.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key, fn, okText) => {
    if (busy) return;
    setBusy(key);
    try {
      const r = await fn();
      if (okText) flash(okText);
      return r;
    } catch (e) {
      flash(e.message || 'Something went wrong.', 'err');
      return undefined;
    } finally { setBusy(''); }
  };

  const lastWon = useMemo(() => [...history].reverse().find((h) => h.status === 'won'), [history]);
  const prizeLabel = (pos) => (state && state.prizes.find((p) => p.position === pos)?.label) || `${ordinalOf(pos)} prize`;

  const doSpin = () => run('spin', () => drawApi.spin(state.id));
  const doRedraw = async () => {
    if (!lastWon) return;
    if (!(await dialog.confirm({ title: `Draw ${lastWon.label} again?`, icon: '\u{1F501}', message: `#${padTicket(lastWon.ticket)} ${lastWon.name} will be marked as NOT in the room and a new winner is drawn.`, confirmText: 'Draw again' }))) return;
    run('redraw', () => drawApi.redraw(state.id));
  };
  const toggleReg = async () => {
    const next = state.status === 'open' ? 'closed' : 'open';
    if (next === 'closed' && !(await dialog.confirm({ title: 'Close registration?', icon: '\u{1F512}', message: 'Nobody new will be able to join the raffle.', confirmText: 'Close registration' }))) return;
    run('status', () => drawApi.setStatus(state.id, next), next === 'open' ? 'Registration is open' : 'Registration closed');
  };
  const removeEntry = async (e) => {
    if (!(await dialog.confirm({ title: 'Remove this guest?', danger: true, message: `#${padTicket(e.ticket)} ${e.name} will be taken out of the draw. You can put them back later.`, confirmText: 'Remove' }))) return;
    run(`rm:${e.id}`, () => drawApi.removeEntry(state.id, e.id), 'Entry removed');
  };
  const restoreEntry = (e) => run(`rs:${e.id}`, () => drawApi.restoreEntry(state.id, e.id), 'Entry restored');

  const download = (kind) => run(`dl:${kind}`, () => (kind === 'json'
    ? downloadHostFile(`/api/raffle/${state.id}/backup`, 'oscar-draw-backup.json')
    : downloadHostFile(`/api/raffle/${state.id}/csv`, 'oscar-draw-entries.csv')), 'Downloaded');

  const toggleOnePhone = async () => {
    if (!onePhone && !(await dialog.confirm({ title: 'Block a second ticket from one phone?', icon: '\u{1F4F5}', message: 'In a big crowd this can also block different people who have similar phones. You can always add them with Add guest.', confirmText: 'Turn on' }))) return;
    run('onephone', async () => { const r = await drawApi.setOnePhone(!onePhone); setOnePhoneState(r.onePhone); });
  };

  const addGuest = async () => {
    const name = await dialog.prompt({ title: 'Add a guest', icon: '\u{2795}', label: 'Full name', placeholder: 'e.g. Grace Okafor', confirmText: 'Add guest', maxLength: 60 });
    if (!name) return;
    run('add', async () => {
      const r = await drawApi.addGuest(state.id, name);
      await refresh();
      await dialog.alert({ title: 'Guest added', icon: '\u{1F39F}\u{FE0F}', message: `${r.entry.name} is now ticket number ${r.entry.ticket}.`, confirmText: 'Great' });
    });
  };

  const downloadPdf = () => run('dl:pdf', async () => {
    const r = await drawApi.active(); // fresh list, so the report is never behind
    const list = r.entries || [];
    const blob = raffleReportPdf({
      title: state.title,
      subtitle: `Tickets ${state.rangeMin}-${state.rangeMax}  |  Report created ${new Date().toLocaleString()}`,
      summary: `${list.filter((e) => !e.removed).length} registered   |   ${(r.history || []).filter((h) => h.status === 'won').length} of ${state.prizes.length} prizes drawn`,
      prizes: state.prizes,
      entries: list,
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `oscar-draw-${state.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'report'}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'PDF downloaded');

  const restoreSnapshot = async (snap, label) => {
    if (!(await dialog.confirm({ title: 'Restore this raffle?', icon: '\u{267B}\u{FE0F}', message: `Restore from ${label}? This puts back its tickets and winners and replaces the raffle on screen.`, confirmText: 'Restore' }))) return;
    run('restore', async () => { await drawApi.restore(snap); await refresh(); }, 'Raffle restored');
  };
  const onPickFile = async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try { restoreSnapshot(JSON.parse(await f.text()), `the file "${f.name}"`); } catch { flash('That file is not a valid backup.', 'err'); }
  };

  const copy = async (text, what) => {
    try { await navigator.clipboard.writeText(text); flash(`${what} copied`); } catch { flash(`Copy this: ${text}`, 'err'); }
  };

  const stageUrl = `${window.location.origin}/#/draw/stage/tv`;
  const projectTv = async () => {
    const r = await openProjector(stageUrl);
    if (r.opened) { tvWin.current = r.win; setTvOpen(true); }
    if (r.allowed) flash('Screen access allowed. Press the button once more to open the TV.');
    else if (!r.opened) flash('The browser blocked the pop-up. Allow pop-ups for this site and press the button again.', 'err');
    else if (r.second) flash('Showing on your second screen. Use the TV remote at the bottom: Full screen, then Next.');
    else flash('No second screen found. Windows: press Win+P and choose Extend, then press this button again.', 'err');
  };
  const auto = autosave.load();
  const canRestoreAuto = auto && auto.snapshot && auto.snapshot.raffle
    && (!state || state.id !== auto.snapshot.raffle.id || state.count < auto.snapshot.entries.length);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = entries.filter((e) => !q || e.name.toLowerCase().includes(q) || String(e.ticket).includes(q));
    return { list: showAll || q ? list : list.slice(0, ROW_LIMIT), total: list.length };
  }, [entries, search, showAll]);

  // ---------------------------------------------------------------- render
  if (boot === 'loading' || !loaded) {
    return <Shell onBack={onBack}><p className="mt-16 text-center text-white/60"><span className="arena-spinner" />Loading the draw…</p></Shell>;
  }
  if (boot === 'error') {
    return (
      <Shell onBack={onBack}>
        <div className="mt-10 rounded-2xl bg-white/10 p-5 text-center ring-1 ring-white/20">
          <p className="font-bold text-red-300">{bootErr}</p>
          <button onClick={() => { setBoot('loading'); refresh(); }} className="mt-4 rounded-xl bg-white/10 px-5 py-2 font-bold text-white hover:bg-white/20">Try again</button>
        </div>
      </Shell>
    );
  }

  const noRaffle = !state;
  const open = state && state.status === 'open';
  const complete = state && state.complete;
  const spinDisabled = !state || locked || complete || busy === 'spin' || state.count < 1;

  return (
    <Shell onBack={onBack} connected={connected}>
      <Toast toast={toast} />

      {(noRaffle || showSetup) ? (
        <SetupForm
          existing={!noRaffle}
          onCancel={noRaffle ? null : () => setShowSetup(false)}
          onCreate={async (cfg) => {
            const r = await run('create', () => drawApi.create(cfg), 'Raffle created');
            if (r) { setShowSetup(false); setPeek(null); await refresh(); }
          }}
          busy={busy === 'create'}
          autoRestore={canRestoreAuto ? () => restoreSnapshot(auto.snapshot, 'the copy saved on this device') : null}
          fileRef={fileRef}
        />
      ) : (
        <>
          <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
          <div>
          {/* status card */}
          <section className="glass rounded-3xl p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-black text-white">{state.title}</h2>
                <p className="mt-0.5 text-xs text-white/50">Tickets {state.rangeMin}–{state.rangeMax}</p>
              </div>
              <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${open ? 'bg-arena-green/20 text-arena-green ring-1 ring-arena-green/40' : 'bg-white/10 text-white/60'}`}>
                {open ? '● OPEN' : '■ CLOSED'}
              </span>
            </div>
            <div className="mt-4 flex items-end justify-between">
              <div>
                <motion.div key={state.count} initial={{ scale: 1.15 }} animate={{ scale: 1 }} className="font-display text-gold-grad text-7xl font-bold leading-none">{state.count}</motion.div>
                <div className="mt-1 text-sm font-semibold text-white/55">registered</div>
              </div>
              <button onClick={toggleReg} disabled={!!busy || locked}
                className={`font-display px-5 py-3 text-lg uppercase tracking-wide ${open ? 'btn-ghost' : 'btn-3d btn-green'}`}>
                {busy === 'status' ? <span className="arena-spinner" /> : null}{open ? 'Close registration' : 'Open registration'}
              </button>
            </div>
          </section>

          {/* the draw */}
          <section className="mt-4 glass-gold rounded-3xl p-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.25em] text-arena-gold">The draw</h3>
            {complete ? (
              <>
                <p className="mt-3 text-lg font-bold text-white">🎉 All prizes have been drawn.</p>
                <button onClick={() => { setShowSetup(true); window.scrollTo(0, 0); }} className="btn-3d btn-green font-display mt-3 w-full py-3 text-xl uppercase">Start a new draw</button>
              </>
            ) : (
              <p className="mt-3 text-base font-semibold text-white/80">Next prize: <span className="font-black text-white">{state.nextPrize !== null ? prizeLabel(state.nextPrize) : '-'}</span></p>
            )}
            <motion.button whileTap={{ scale: spinDisabled ? 1 : 0.97 }} onClick={doSpin} disabled={spinDisabled}
              className="btn-3d font-display mt-4 w-full py-6 text-4xl uppercase tracking-widest">
              {locked ? <><span className="arena-spinner" />SPINNING…</> : busy === 'spin' ? <><span className="arena-spinner" />STARTING…</> : '🎰 SPIN'}
            </motion.button>
            {open && state.count > 0 && !complete && (
              <p className="mt-2 text-center text-xs text-white/50">Registration is still open. Spinning will close it.</p>
            )}

            <AnimatePresence>
              {peek && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glow-ring mt-4 rounded-2xl bg-arena-navy p-4 text-center">
                  <p className="text-xs font-bold uppercase tracking-wider text-arena-gold">{peek.label}</p>
                  <p className="font-display text-gold-grad mt-1 text-6xl font-bold">#{padTicket(peek.ticket)}</p>
                  <p className="mt-1 text-lg font-bold text-white">{peek.name}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {lastWon && (
              <button onClick={doRedraw} disabled={!!busy || locked}
                className="btn-ghost mt-4 w-full py-3 text-sm">
                🔁 Winner not in the room? Redraw {lastWon.label}
              </button>
            )}
          </section>

          {/* big screen + poster */}
          <section className="mt-4 glass rounded-3xl p-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.25em] text-white/55">Big screen and QR poster</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Btn onClick={projectTv} gold>📺 Project to TV</Btn>
              <Btn onClick={() => copy(stageUrl, 'Big-screen link')}>🔗 Copy screen link</Btn>
              <Btn onClick={() => window.open(`${window.location.origin}/#/draw/poster`, '_blank', 'noopener')}>🖨 Print poster</Btn>
              <Btn onClick={() => copy(GUEST_URL, 'Guest link')}>📋 Copy guest link</Btn>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-white/50">Plug in the TV (HDMI), press <b>Win + P</b> and choose <b>Extend</b>. Press <b>Project to TV</b>, then use the <b>TV remote</b> at the bottom of this page: <b>Full screen</b>, then <b>Next</b>. You can now work and spin here while the TV only shows the draw.</p>
            <p className="mt-2 break-all text-center font-mono text-xs text-white/40">{GUEST_URL}</p>
          </section>

          </div>
          <div className="lg:[&>section:first-child]:mt-0">
          {/* winners */}
          {history.length > 0 && (
            <section className="mt-4 glass rounded-3xl p-5">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.25em] text-white/55">Draw log</h3>
              <ul className="mt-3 space-y-2">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-semibold text-white/70">{h.label}</span>
                    <span className={`truncate font-bold ${h.status === 'won' ? 'text-white' : 'text-white/40 line-through'}`}>
                      #{padTicket(h.ticket)} · {h.name}{h.status === 'absent' ? ' (absent)' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* entries */}
          <section className="mt-4 glass rounded-3xl p-5">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.25em] text-white/55">Entries ({entries.filter((e) => !e.removed).length})</h3>
            </div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a name or ticket number…"
              className="field mt-3 px-4 py-2.5" />
            {entries.length === 0 ? (
              <p className="mt-4 rounded-xl border-2 border-dashed border-white/15 p-6 text-center text-sm text-white/50">Nobody has registered yet.</p>
            ) : (
              <ul className="mt-3 max-h-[60vh] divide-y divide-white/10 overflow-y-auto rounded-xl">
                {shown.list.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 py-2.5">
                    <span className="w-14 shrink-0 font-hud text-lg font-black text-arena-gold">{padTicket(e.ticket)}</span>
                    <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${e.removed ? 'text-white/35 line-through' : 'text-white'}`}>
                      {e.name}
                      {e.draw && e.draw.startsWith('won:') && <span className="ml-2 rounded-full bg-arena-gold px-2 py-0.5 text-[10px] font-black text-arena-navy">WON</span>}
                      {e.draw === 'absent' && <span className="ml-2 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold text-white/60">ABSENT</span>}
                    </span>
                    {e.removed
                      ? <button onClick={() => restoreEntry(e)} disabled={!!busy} className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-40">Restore</button>
                      : <button onClick={() => removeEntry(e)} disabled={!!busy} className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold text-red-300 hover:bg-white/20 disabled:opacity-40">Remove</button>}
                  </li>
                ))}
              </ul>
            )}
            {!showAll && !search && shown.total > ROW_LIMIT && (
              <button onClick={() => setShowAll(true)} className="mt-3 w-full rounded-xl bg-white/10 py-2 text-sm font-bold text-white/80 hover:bg-white/20">Show all {shown.total}</button>
            )}
          </section>

          {/* backup */}
          <section className="mt-4 glass rounded-3xl p-5">
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.25em] text-white/55">Backup</h3>
            <p className="mt-2 text-xs leading-relaxed text-white/50">
              A copy is saved on this device every 20 seconds{savedAt ? ` (last: ${new Date(savedAt).toLocaleTimeString()})` : ''}. Download a file as well before the draw, and do not redeploy the site during the event.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Btn onClick={() => download('json')} disabled={!!busy}>⬇ Backup file</Btn>
              <Btn onClick={() => download('csv')} disabled={!!busy}>⬇ List (CSV)</Btn>
              <Btn onClick={toggleOnePhone} disabled={!!busy}>📱 One-phone block: {onePhone ? 'ON' : 'OFF'}</Btn>
              <Btn onClick={addGuest} disabled={!!busy}>➕ Add guest</Btn>
              <Btn onClick={downloadPdf} disabled={!!busy} gold>⬇ List (PDF)</Btn>
              <Btn onClick={() => fileRef.current && fileRef.current.click()} disabled={!!busy}>⬆ Restore from file</Btn>
              {canRestoreAuto && <Btn onClick={() => restoreSnapshot(auto.snapshot, 'the copy saved on this device')} disabled={!!busy} gold>↩ Restore saved copy</Btn>}
            </div>
            <input ref={fileRef} type="file" accept="application/json,.json" onChange={onPickFile} className="hidden" />
          </section>

          </div>
          </div>
          <section className="mt-8 glass-gold flex flex-col items-center gap-3 rounded-3xl p-5 text-center sm:flex-row sm:justify-between sm:text-left">
            <div>
              <h3 className="font-display text-xl font-bold text-white">Ready for another event?</h3>
              <p className="mt-1 text-sm text-white/60">Create a fresh raffle with its own tickets and prizes. Download your backup first.</p>
            </div>
            <button onClick={() => { setShowSetup(true); window.scrollTo(0, 0); }} disabled={!!busy}
              className="btn-3d font-display min-h-[52px] w-full shrink-0 px-6 py-3 text-lg uppercase tracking-wide sm:w-auto">
              <span aria-hidden="true">{'\u2795'}</span> Create new raffle
            </button>
          </section>
        </>
      )}
      {/* hidden file input for the setup screen's restore button */}
      {(noRaffle || showSetup) && <input ref={fileRef} type="file" accept="application/json,.json" onChange={onPickFile} className="hidden" />}
      {tvOpen && <><div className="h-24" /><TvRemote winRef={tvWin} showNext onClose={() => setTvOpen(false)} /></>}
    </Shell>
  );
}

// ---------------------------------------------------------------- pieces
function Shell({ children, onBack, connected = true }) {
  return (
    <div className="mx-auto min-h-screen w-full max-w-xl px-4 pb-16 pt-5 lg:max-w-6xl">
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={44} />
          <div className="min-w-0">
            <h1 className="font-display truncate text-2xl font-bold uppercase tracking-[0.1em] text-white">Oscar <span className="text-gold-grad">Draw</span></h1>
            <p className="text-xs text-white/50">Host remote {connected ? '' : '· reconnecting…'}</p>
          </div>
        </div>
        <button onClick={onBack} className="btn-ghost px-3 py-1.5 text-sm">← Quizzes</button>
      </header>
      {children}
    </div>
  );
}

function Btn({ children, onClick, disabled, gold }) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`rounded-xl px-3 py-3 text-sm font-bold disabled:opacity-40 ${gold ? 'bg-arena-gold text-arena-navy hover:brightness-110' : 'bg-white/10 text-white ring-1 ring-white/15 hover:bg-white/20'}`}>
      {children}
    </button>
  );
}

function Toast({ toast }) {
  return (
    <AnimatePresence>
      {toast && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4">
          <motion.div key={toast.id} initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status"
            className={`w-full max-w-md rounded-xl px-4 py-3 text-center text-sm font-bold shadow-2xl ${toast.kind === 'err' ? 'bg-arena-red text-white' : 'bg-arena-green text-white'}`}>
            {toast.text}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function SetupForm({ onCreate, busy, existing, onCancel, autoRestore, fileRef }) {
  const [title, setTitle] = useState('Royal Rangers Launch Draw');
  const [prizes, setPrizes] = useState(['1st Prize', '2nd Prize', '3rd Prize']);
  const [lo, setLo] = useState(100);
  const [hi, setHi] = useState(999);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    const a = Number(lo); const b = Number(hi);
    if (!title.trim()) return setErr('Give the raffle a title.');
    if (!Number.isInteger(a) || !Number.isInteger(b) || b - a < 9) return setErr('The ticket range needs at least 10 numbers.');
    if (existing && !(await dialog.confirm({ title: 'Start a NEW raffle?', icon: '\u{1F39F}\u{FE0F}', message: 'The printed QR code will then lead guests to the new raffle instead of the current one.', confirmText: 'Start new raffle' }))) return;
    setErr('');
    onCreate({
      title: title.trim(),
      rangeMin: a, rangeMax: b,
      prizes: prizes.map((label, i) => ({ position: i + 1, label: label.trim() || `${ordinalOf(i + 1)} Prize` })),
      drawOrder: prizes.map((_, i) => i + 1).reverse(),
    });
  };

  return (
    <form onSubmit={submit} className="glass rounded-3xl p-5 lg:mx-auto lg:max-w-xl">
      <h2 className="text-xl font-black text-white">{existing ? 'Start a new raffle' : 'Set up the raffle'}</h2>
      <p className="mt-1 text-sm text-white/55">Check the details before creating. Prizes are drawn from the last place up to 1st.</p>

      <label className="mt-5 mb-1 block text-xs font-bold uppercase tracking-wider text-white/55">Event title</label>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80}
        className="field px-4 py-2.5 font-semibold" />

      <label className="mt-4 mb-1 block text-xs font-bold uppercase tracking-wider text-white/55">Prizes</label>
      <div className="space-y-2">
        {prizes.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-10 shrink-0 text-center text-sm font-black text-arena-gold">{ordinalOf(i + 1)}</span>
            <input value={p} maxLength={60} onChange={(e) => setPrizes((arr) => arr.map((x, j) => (j === i ? e.target.value : x)))}
              className="field min-w-0 flex-1 px-3 py-2" />
          </div>
        ))}
      </div>

      <div className="mt-2 flex gap-2">
        {prizes.length < 10 && <button type="button" onClick={() => setPrizes((a) => [...a, ''])} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20">+ Add a prize</button>}
        {prizes.length > 1 && <button type="button" onClick={() => setPrizes((a) => a.slice(0, -1))} className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white/70 hover:bg-white/20">− Remove last</button>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-white/55">First ticket</label>
          <input type="number" inputMode="numeric" value={lo} onChange={(e) => setLo(e.target.value)} className="field px-3 py-2 font-hud" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wider text-white/55">Last ticket</label>
          <input type="number" inputMode="numeric" value={hi} onChange={(e) => setHi(e.target.value)} className="field px-3 py-2 font-hud" />
        </div>
      </div>

      {err && <p role="alert" className="mt-3 text-sm font-semibold text-red-300">{err}</p>}

      <div className="mt-5 flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="flex-1 rounded-xl bg-white/10 py-3 font-bold text-white/70 hover:bg-white/20">Cancel</button>}
        <motion.button whileTap={{ scale: 0.97 }} disabled={busy} className="btn-3d font-display flex-[2] py-3 text-2xl uppercase">
          {busy ? <><span className="arena-spinner" />Creating…</> : 'Create raffle 🎟️'}
        </motion.button>
      </div>

      {(autoRestore || fileRef) && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="mb-2 text-xs text-white/45">Server restarted and lost the raffle? Put it back:</p>
          <div className="grid grid-cols-2 gap-2">
            {autoRestore && <Btn onClick={autoRestore} gold>↩ Restore saved copy</Btn>}
            <Btn onClick={() => fileRef.current && fileRef.current.click()}>⬆ Restore from file</Btn>
          </div>
        </div>
      )}
    </form>
  );
}
