// Player entry: enter the 6-digit game PIN + nickname, tap to join.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { usePlayer } from '../store/usePlayer.js';
import Logo from '../components/Logo.jsx';
import { playRegister } from '../lib/audio.js';

const NAMES_A = ['Swift', 'Brave', 'Mighty', 'Royal', 'Blazing', 'Silent', 'Golden', 'Thunder', 'Iron', 'Bold'];
const NAMES_B = ['Eagle', 'Lion', 'Ranger', 'Falcon', 'Knight', 'Wolf', 'Titan', 'Comet', 'Hawk', 'Champion'];
const randomName = () => NAMES_A[Math.floor(Math.random() * NAMES_A.length)] + NAMES_B[Math.floor(Math.random() * NAMES_B.length)];

export default function PlayerJoin({ onBack }) {
  const { connect, joinGame, setPin, setNickname, error } = usePlayer();
  const [pin, setLocalPin] = useState('');
  const [nick, setNick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (pin.length !== 6 || !nick.trim()) {
      setErr('Enter the 6-digit PIN and your name.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const socket = usePlayer.getState().socket || connect();
      setPin(pin);
      setNickname(nick.trim());
      // Forward any stored resume token for THIS pin so the server re-attaches
      // us instead of creating a duplicate and rejecting with NAME_TAKEN.
      // (PlayerId may be null after a refresh — the token is what matters.)
      const saved = usePlayer.getState();
      const resumeToken = saved.pin === pin ? saved.resumeToken : null;
      const ack = await joinGame(pin, resumeToken);
      if (!ack.ok) throw new Error(ack.error);
      playRegister();
    } catch (ex) {
      setErr(ex.message || 'Could not join. Check the PIN.');
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-10 safe-top">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mb-5">
        <Logo size={84} glow />
      </motion.div>

      <div className="mb-7 text-center">
        <h1 className="font-display text-5xl font-bold tracking-[0.08em] text-white">OSCAR <span className="text-gold-grad">ARENA</span></h1>
        <p className="mt-1 text-sm font-semibold tracking-[0.18em] text-arena-gold">Royal Rangers Live Quiz</p>
      </div>

      <form onSubmit={submit} className="glass w-full max-w-sm space-y-5 rounded-3xl p-6">
        <div>
          <label className="mb-2 block text-xs font-bold tracking-[0.2em] text-white/55">GAME PIN</label>
          <input
            value={pin}
            onChange={(e) => { setLocalPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setErr(''); }}
            inputMode="numeric"
            placeholder="000 000"
            className="field px-4 py-3.5 text-center font-mono text-4xl tracking-[0.3em]"
          />
        </div>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="block text-xs font-bold tracking-[0.2em] text-white/55">YOUR NICKNAME</label>
            <button type="button" onClick={() => { setNick(randomName()); setErr(''); }} className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-arena-gold hover:bg-white/20">🎲 Surprise me</button>
          </div>
          <input
            value={nick}
            onChange={(e) => { setNick(e.target.value.slice(0, 24)); setErr(''); }}
            placeholder="e.g. RangerOne"
            className="field px-4 py-3.5 text-lg font-semibold"
          />
        </div>
        {(err || error) && <p role="alert" className="rounded-xl bg-arena-red/15 px-3 py-2 text-sm font-semibold text-arena-red ring-1 ring-arena-red/30">{err || error}</p>}

        <motion.button
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={busy}
          className="btn-3d w-full py-4 text-xl"
        >
          {busy ? 'Joining…' : 'Enter Arena'}
        </motion.button>
        <button type="button" onClick={onBack} className="w-full py-1 text-sm text-white/50 hover:text-white">
          ← Back
        </button>
      </form>
    </div>
  );
}
