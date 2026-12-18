// Podium renderer — top3[0] is ALWAYS the highest scorer. Layout draws the
// winner as the tall gold block in the center; the medal, height and gradient
// are tied to the player's actual rank (array index), never to the flex slot.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { confettiBurst } from '../lib/confetti.js';
import Avatar from './Avatar.jsx';

function CountUp({ value }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const dur = 1200;
    let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      setN(Math.round(value * (p < 1 ? 1 - Math.pow(1 - p, 3) : 1)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="font-mono font-black">{n.toLocaleString()}</span>;
}

const RANK = [
  { medal: '🥇', label: 'CHAMPION', tall: 'h-36 sm:h-56', grad: 'from-[#fff0b3] via-arena-gold to-[#d98200]', ink: 'text-arena-navy', slot: 'center', av: 72 },
  { medal: '🥈', label: 'RUNNER-UP', tall: 'h-28 sm:h-40', grad: 'from-slate-100 via-slate-300 to-slate-500', ink: 'text-arena-navy', slot: 'left', av: 56 },
  { medal: '🥉', label: 'THIRD', tall: 'h-24 sm:h-32', grad: 'from-[#f5c590] via-[#cd7f32] to-[#7a4313]', ink: 'text-white', slot: 'right', av: 56 },
];

export default function Podium({ top3, myPlayerId, onAction, actionLabel, actionClassName }) {
  const [burst, setBurst] = useState(false);
  // Fire confetti once the winner tile lands.
  useEffect(() => {
    if (!burst && top3?.length) {
      const t = setTimeout(() => { confettiBurst(document.body, { count: 140 }); setBurst(true); }, 900);
      return () => clearTimeout(t);
    }
  }, [top3, burst]);

  const ranked = top3.map((r, i) => ({ ...r, rank: i + 1, ...RANK[i] }));
  // Center first so the winner is the tall gold tile in the middle.
  const order = ranked.length >= 3 ? [ranked[1], ranked[0], ranked[2]] : ranked;

  return (
    <div className="flex w-full max-w-xl flex-col items-center px-2">
      <h2 className="relative z-10 mb-10 font-display text-4xl font-bold tracking-[0.12em] text-gold-grad sm:mb-14 sm:text-6xl">🏆 PODIUM</h2>
      <div className="flex w-full items-end justify-center gap-2 sm:gap-4">
        {order.map((r) => {
          const isWinner = r.rank === 1;
          const isMine = r.playerId === myPlayerId;
          return (
            <motion.div
              key={r.playerId}
              className="flex min-w-0 flex-1 flex-col items-center"
              initial={{ y: 200, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.35 + r.rank * 0.28, type: 'spring', stiffness: 170, damping: 14 }}
            >
              <motion.div
                animate={isWinner ? { y: [0, -8, 0] } : {}}
                transition={isWinner ? { duration: 2, repeat: Infinity, ease: 'easeInOut' } : {}}
                className="mb-2"
              >
                <Avatar id={r.playerId} size={r.av} crown={isWinner} />
              </motion.div>
              <div className={`mb-2 w-full truncate text-center text-sm font-extrabold sm:text-lg ${isWinner ? 'text-arena-gold' : 'text-white'}`}>{r.nickname}</div>
              <motion.div
                animate={isWinner ? { scale: [1, 1.03, 1] } : {}}
                transition={isWinner ? { duration: 1.8, repeat: Infinity, ease: 'easeInOut' } : {}}
                className={`${isWinner ? 'shimmer' : ''} relative flex ${r.tall} w-full max-w-36 flex-col items-center justify-start rounded-t-2xl bg-gradient-to-b ${r.grad} pt-2 shadow-xl sm:pt-3 ${isWinner ? 'shadow-[0_0_50px_rgba(255,184,28,0.6)]' : ''}`}
                style={{ borderTop: '2px solid rgba(255,255,255,0.7)' }}
              >
                <span className="text-2xl sm:text-4xl">{r.medal}</span>
                <span className={`font-display text-4xl font-bold leading-none sm:text-6xl ${r.ink} opacity-90`}>{r.rank}</span>
              </motion.div>
              <div className={`mt-2 text-lg sm:mt-3 sm:text-2xl ${isWinner ? 'text-arena-gold' : 'text-white'}`}>
                <CountUp value={r.total} />
              </div>
              {isMine && <div className="mt-1 rounded-full bg-arena-gold px-2 py-0.5 text-[10px] font-black text-arena-navy sm:text-xs">YOU</div>}
            </motion.div>
          );
        })}
      </div>
      {myPlayerId && (
        <p className="mt-8 text-center text-base font-bold text-white/90 sm:text-lg">
          {top3.some((r) => r.playerId === myPlayerId)
            ? 'You made the podium! 🎉'
            : 'Thanks for playing!'}
        </p>
      )}
      {onAction && (
        <motion.button whileTap={{ scale: 0.95 }} onClick={onAction} className={`mt-8 rounded-2xl px-8 py-3 text-base font-bold sm:px-10 sm:text-lg ${actionClassName || 'btn-ghost'}`}>
          {actionLabel}
        </motion.button>
      )}
    </div>
  );
}
