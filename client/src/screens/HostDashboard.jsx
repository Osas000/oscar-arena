// Host dashboard: quiz library + create + edit + host actions.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useHost } from '../store/useHost.js';
import Logo from '../components/Logo.jsx';
import { go } from '../App.jsx';

export default function HostDashboard({ onOpenBuilder, onHost }) {
  const { quizzes, loadQuizzes, createQuiz, deleteQuiz, logout, quizzesLoading, changePin, pinSaved, hostingQuizId, hostError } = useHost();
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinErr, setPinErr] = useState('');

  useEffect(() => { loadQuizzes().catch(() => {}); }, []);

  const create = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const q = await createQuiz(newTitle.trim());
      setNewTitle('');
      onOpenBuilder(q.id);
    } finally { setCreating(false); }
  };

  const savePin = async (e) => {
    e.preventDefault();
    setPinErr('');
    if (!/^\d{4,8}$/.test(newPin)) { setPinErr('New PIN must be 4–8 digits.'); return; }
    if (newPin !== confirmPin) { setPinErr('New PIN and confirmation do not match.'); return; }
    setPinBusy(true);
    try {
      await changePin(currentPin, newPin);
      setShowPinModal(false);
      setCurrentPin(''); setNewPin(''); setConfirmPin('');
    } catch (err) {
      setPinErr(err.message || 'Could not change PIN.');
    } finally { setPinBusy(false); }
  };

  const remove = async (id) => {
    setDeletingId(id);
    try { await deleteQuiz(id); } finally { setDeletingId(null); }
  };

  // Two-tap delete: first tap arms it ("Delete?"), second tap within 3 s deletes. Protects against stray taps.
  const [confirmId, setConfirmId] = useState(null);
  useEffect(() => {
    if (confirmId === null) return undefined;
    const t = setTimeout(() => setConfirmId(null), 3000);
    return () => clearTimeout(t);
  }, [confirmId]);
  const askRemove = (id) => {
    if (confirmId === id) { setConfirmId(null); remove(id); } else setConfirmId(id);
  };

  return (
    <div className="mx-auto min-h-screen max-w-3xl px-4 py-6 safe-top">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-3">
        <div className="flex min-w-0 items-center gap-3">
          <Logo size={48} glow />
          <div className="min-w-0">
            <h1 className="truncate font-display text-3xl font-bold leading-none text-white">Quiz Library</h1>
            <p className="mt-1 text-xs font-semibold tracking-[0.2em] text-arena-gold/80">HOST CONSOLE</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setShowPinModal(true)} className="btn-ghost px-3 py-1.5 text-xs sm:text-sm">🔒 Change PIN</button>
          <button onClick={logout} className="btn-ghost px-3 py-1.5 text-xs sm:text-sm">Sign out</button>
        </div>
      </header>

      {hostError && (
        <div className="mb-4 rounded-xl bg-arena-red/15 px-4 py-3 text-sm font-semibold text-arena-red ring-1 ring-arena-red/40">
          ⚠ Could not host: {hostError}
        </div>
      )}

      {pinSaved && (
        <div className="mb-4 rounded-xl bg-arena-green/15 px-4 py-3 text-sm font-semibold text-arena-green ring-1 ring-arena-green/40">
          ✔ Admin PIN changed successfully.
        </div>
      )}

      {/* Oscar Draw: raffle for the event */}
      <motion.button whileTap={{ scale: 0.985 }} onClick={() => go('/host/raffle')}
        className="glass-gold group mb-6 flex w-full items-center gap-4 rounded-3xl p-4 text-left transition hover:brightness-110">
        <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-gradient-to-b from-[#ffd75e] to-[#f29a00] text-3xl shadow-lg">🎟️</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-2xl font-bold leading-tight text-white">Oscar Draw <span className="text-gold-grad">· Raffle</span></span>
          <span className="block text-xs text-white/60">QR check-in, random tickets and the live prize draw</span>
        </span>
        <span className="text-2xl font-black text-arena-gold transition group-hover:translate-x-1">→</span>
      </motion.button>

      {/* create */}
      <form onSubmit={create} className="mb-6 flex gap-2">
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="New quiz title…"
          className="field min-w-0 flex-1 px-4 py-3"
        />
        <motion.button whileTap={{ scale: creating ? 1 : 0.97 }} disabled={creating || !newTitle.trim()} className="btn-3d px-5 py-3">
          {creating ? <><span className="arena-spinner" />Creating…</> : '+ Create'}
        </motion.button>
      </form>

      {quizzesLoading && <p className="text-white/50"><span className="arena-spinner" />Loading…</p>}

      {!quizzesLoading && quizzes.length === 0 && (
        <div className="rounded-3xl border-2 border-dashed border-white/15 p-10 text-center text-white/50">
          No quizzes yet. Create your first one above.
        </div>
      )}

      <div className="space-y-3">
        {quizzes.map((q, i) => (
          <motion.div key={q.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
            className="glass flex flex-wrap items-center gap-2 rounded-2xl p-4 sm:gap-3">
            <span className="hidden h-12 w-12 flex-none items-center justify-center rounded-xl bg-gradient-to-b from-arena-blue to-[#1553b8] text-2xl shadow-lg sm:flex">🎮</span>
            <div className="min-w-0 basis-full sm:flex-1 sm:basis-40">
              <div className="break-words font-extrabold leading-snug text-white">{q.title}</div>
              <div className="text-xs text-white/50">{q.questionCount} question{q.questionCount === 1 ? '' : 's'}</div>
            </div>
            <button onClick={() => onOpenBuilder(q.id)} disabled={hostingQuizId !== null}
              className="btn-ghost px-3.5 py-2 text-sm">
              Edit
            </button>
            <motion.button whileTap={{ scale: hostingQuizId === q.id ? 1 : 0.96 }} disabled={hostingQuizId !== null}
              onClick={() => onHost(q.id)}
              className="btn-3d px-4 py-2 text-sm">
              {hostingQuizId === q.id ? <><span className="arena-spinner" />Hosting…</> : 'Host ▶'}
            </motion.button>
            <button onClick={() => askRemove(q.id)} disabled={deletingId !== null || hostingQuizId !== null}
              className={`rounded-xl px-2.5 py-2 text-sm font-bold disabled:opacity-40 ${confirmId === q.id ? 'bg-arena-red text-white' : 'bg-arena-red/20 text-arena-red hover:bg-arena-red/40'}`}
              title="Delete quiz" aria-label={confirmId === q.id ? 'Confirm delete quiz' : 'Delete quiz'}>
              {deletingId === q.id ? <span className="arena-spinner" /> : confirmId === q.id ? 'Delete?' : '✕'}
            </button>
          </motion.div>
        ))}
      </div>

      {/* ---------- Change Admin PIN modal ---------- */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm" onClick={() => setShowPinModal(false)}>
          <motion.form
            initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={savePin}
            className="glass w-full max-w-sm rounded-3xl bg-arena-navy p-6 shadow-2xl"
            style={{ background: 'linear-gradient(180deg, #14306b, #0B1B3B)' }}
          >
            <h2 className="mb-2 font-display text-3xl font-bold text-white">Change Admin PIN</h2>
            <p className="mb-4 text-sm text-white/60">Enter your current PIN and choose a new one (4–8 digits). This protects the host console from the default.</p>

            <label className="mb-1 block text-xs font-bold tracking-[0.2em] text-white/55">CURRENT PIN</label>
            <input value={currentPin} onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 8))} type="password" inputMode="numeric" placeholder="••••••"
              className="field mb-3 px-4 py-2.5 text-center font-mono text-2xl tracking-widest" />

            <label className="mb-1 block text-xs font-bold tracking-[0.2em] text-white/55">NEW PIN</label>
            <input value={newPin} onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 8))} type="password" inputMode="numeric" placeholder="••••••"
              className="field mb-3 px-4 py-2.5 text-center font-mono text-2xl tracking-widest" />

            <label className="mb-1 block text-xs font-bold tracking-[0.2em] text-white/55">CONFIRM NEW PIN</label>
            <input value={confirmPin} onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 8))} type="password" inputMode="numeric" placeholder="••••••"
              className="field mb-4 px-4 py-2.5 text-center font-mono text-2xl tracking-widest" />

            {pinErr && <p className="mb-3 text-sm font-medium text-arena-red">{pinErr}</p>}

            <div className="flex gap-2">
              <button type="button" onClick={() => setShowPinModal(false)} className="btn-ghost flex-1 py-3">
                Cancel
              </button>
              <motion.button whileTap={{ scale: 0.97 }} type="submit" disabled={pinBusy}
                className="btn-3d flex-1 py-3">
                {pinBusy ? 'Saving…' : 'Save'}
              </motion.button>
            </div>
          </motion.form>
        </div>
      )}
    </div>
  );
}
