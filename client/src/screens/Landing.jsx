// Landing: brand entry. Choose Player (join a game) or Host (run a quiz).
import { motion } from 'framer-motion';
import Logo from '../components/Logo.jsx';
import { go } from '../App.jsx';

const CHIPS = [['🎮', 'Live quiz'], ['🎟️', 'Raffle draw'], ['📱', 'Any phone']];

export default function Landing() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-5 safe-top">
      <motion.div initial={{ scale: 0.6, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 150, damping: 13 }} className="mb-8 mt-6">
        <div className="float-y"><Logo size={120} glow /></div>
      </motion.div>

      <motion.h1 initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
        className="px-2 text-center font-display text-6xl font-bold leading-none tracking-[0.06em] text-white sm:text-8xl">
        OSCAR <span className="text-gold-grad">ARENA</span>
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }}
        className="mt-3 text-center text-base font-bold tracking-[0.2em] text-arena-gold/90 sm:text-lg">
        Royal Rangers Live Quiz
      </motion.p>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}
        className="mt-1 text-center text-sm text-white/55">
        Who will rule the arena?
      </motion.p>

      <div className="mt-10 w-full max-w-sm space-y-4">
        <motion.button whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}
          onClick={() => go('/player')}
          className="btn-3d w-full py-4 text-2xl">
          ▶ PLAY
        </motion.button>
        <motion.button whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }}
          onClick={() => go('/host')}
          className="btn-ghost w-full py-4 text-lg">
          🎛 HOST A QUIZ
        </motion.button>
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }} className="mt-9 flex flex-wrap justify-center gap-2">
        {CHIPS.map(([icon, label]) => (
          <span key={label} className="hud-pill text-xs font-semibold text-white/75"><span aria-hidden="true">{icon}</span>{label}</span>
        ))}
      </motion.div>

      <p className="absolute bottom-3 px-4 text-center text-[11px] leading-relaxed text-white/30 safe-bottom sm:bottom-6">
        Free for Royal Rangers · works on any phone
      </p>
    </div>
  );
}
