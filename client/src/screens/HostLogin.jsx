// Host login gate — the admin PIN unlocks the builder + hosting.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { useHost } from '../store/useHost.js';
import Logo from '../components/Logo.jsx';

export default function HostLogin({ onBack }) {
  const { login, authLoading, authError } = useHost();
  const [pin, setPin] = useState('');

  const submit = (e) => {
    e.preventDefault();
    if (pin.length >= 4) login(pin);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-5 py-10 safe-top">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mb-5">
        <Logo size={84} glow />
      </motion.div>
      <h1 className="font-display text-5xl font-bold tracking-[0.06em] text-white">Host <span className="text-gold-grad">Console</span></h1>
      <p className="mb-8 mt-1 text-sm font-semibold tracking-[0.18em] text-arena-gold">Royal Rangers Quiz Control</p>

      <form onSubmit={submit} className="glass w-full max-w-sm space-y-5 rounded-3xl p-6">
        <div>
          <label className="mb-2 block text-xs font-bold tracking-[0.2em] text-white/55">ADMIN PIN</label>
          <input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric"
            type="password"
            placeholder="••••••"
            className="field px-4 py-3.5 text-center font-mono text-3xl tracking-[0.3em]"
          />
        </div>
        {authError && <p role="alert" className="rounded-xl bg-arena-red/15 px-3 py-2 text-sm font-semibold text-arena-red ring-1 ring-arena-red/30">{authError}</p>}
        <motion.button
          whileTap={{ scale: 0.98 }}
          type="submit"
          disabled={authLoading || pin.length < 4}
          className="btn-3d w-full py-4 text-xl"
        >
          {authLoading ? 'Checking…' : 'Unlock'}
        </motion.button>
        <button type="button" onClick={onBack} className="w-full py-1 text-sm text-white/50 hover:text-white">← Back</button>
      </form>
    </div>
  );
}
