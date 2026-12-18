// Answer tiles: vivid arcade-style keys with a shape badge (colour-blind friendly) and a 3D edge.
// Props:
//   options: [{ id, text }]
//   myChoice: number|null  (the index the current player picked)
//   revealChoice: number|null (correct choice index once revealed; null while answering)
//   myResult: { correct, ... }|null
//   disabled: bool
//   onPick: (choiceIdx) => void
import { motion } from 'framer-motion';

const TILES = [
  { c1: '#ff6b66', c2: '#d32f2f', edge: '#7a1212', label: '◆' }, // red    - diamond
  { c1: '#4d9bff', c2: '#1565d8', edge: '#0b3a85', label: '▲' }, // blue   - triangle
  { c1: '#5fcf66', c2: '#2e8b34', edge: '#17531b', label: '■' }, // green  - square
  { c1: '#ffd34d', c2: '#f0a100', edge: '#9a6500', label: '●' }, // yellow - circle
  { c1: '#b36bff', c2: '#7b2fb0', edge: '#45146b', label: '⬠' }, // purple - pentagon
  { c1: '#ffa04d', c2: '#e0630a', edge: '#8a3a00', label: '⬢' }, // orange - hexagon
];

export default function AnswerTiles({
  options,
  myChoice = null,
  revealChoice = null,
  myResult = null,
  disabled = false,
  onPick,
}) {
  const revealed = revealChoice != null;

  return (
    <div className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:gap-4">
      {options.map((opt, i) => {
        const t = TILES[i] || { c1: '#9aa5a6', c2: '#66706f', edge: '#333', label: '?' };
        const isMyPick = myChoice === opt.id;
        const isRight = revealed && opt.id === revealChoice;
        const iWasWrong = isMyPick && myResult && !myResult.correct;

        let cls = '';
        let extra = null;
        if (revealed) {
          if (isRight) {
            cls = 'z-10 scale-[1.04] ring-4 ring-white glow-correct';
            extra = <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white text-xl font-black text-arena-green">✓</span>;
          } else if (iWasWrong) {
            cls = 'ring-4 ring-white/70 opacity-90 grayscale-[30%]';
            extra = <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-white text-xl font-black text-arena-red">✗</span>;
          } else {
            cls = 'opacity-35';
          }
        } else if (isMyPick) {
          // Locked in: QUIET state. Anything eye-catching on the player's own pick reads as a
          // verdict and leaks a hint while others are still answering. A subtle outline only.
          cls = 'z-10 ring-2 ring-white/50';
        }

        return (
          <motion.button
            key={opt.id}
            whileHover={!disabled && !revealed ? { scale: 1.03 } : undefined}
            whileTap={!disabled && !revealed ? { scale: 0.94, y: 3 } : undefined}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06, type: 'spring', stiffness: 300, damping: 18 }}
            onClick={() => !disabled && !revealed && onPick?.(opt.id)}
            className={`relative flex min-h-24 items-center gap-2.5 overflow-hidden rounded-2xl px-3 py-3 text-left text-white transition-all sm:min-h-28 sm:gap-3 sm:px-4 ${cls} ${revealed ? '' : 'cursor-pointer active:brightness-90'}`}
            style={{
              background: `linear-gradient(180deg, ${t.c1} 0%, ${t.c2} 100%)`,
              boxShadow: `0 6px 0 ${t.edge}, 0 14px 26px rgba(0,0,0,0.32), inset 0 1px 0 rgba(255,255,255,0.45)`,
            }}
            aria-label={opt.text}
          >
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-black/20 text-2xl text-white/95 shadow-inner sm:h-11 sm:w-11" aria-hidden="true">{t.label}</span>
            <span className="min-w-0 flex-1 break-words text-base font-extrabold leading-snug drop-shadow sm:text-lg">{opt.text}</span>
            {extra}
          </motion.button>
        );
      })}
    </div>
  );
}
