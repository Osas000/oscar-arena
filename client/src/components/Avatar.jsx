import { useId } from 'react';
import { motion } from 'framer-motion';
import { avatarFor } from '../lib/avatars.js';

// Character avatar: drawn face (ears + eyes + mouth + accessory) in a colour ring, unique per player id.
// size in px. `crown` shows a crown for the leader. `still` turns the idle bounce off.
export default function Avatar({ id, size = 40, crown = false, still = false, className = '' }) {
  const a = avatarFor(id);
  const uid = useId().replace(/:/g, '');
  const dark = a.to;
  const ink = '#1a1230';
  const delay = -(a.seed % 20) / 10; // players do not bounce in sync

  const ears = {
    cat: (<><path d="M20 38 L24 8 L46 24 Z" fill={a.from} stroke={dark} strokeWidth="3" strokeLinejoin="round" /><path d="M80 38 L76 8 L54 24 Z" fill={a.from} stroke={dark} strokeWidth="3" strokeLinejoin="round" /><path d="M26 30 L28 17 L38 25 Z" fill="#ffb4c8" /><path d="M74 30 L72 17 L62 25 Z" fill="#ffb4c8" /></>),
    bear: (<><circle cx="24" cy="24" r="13" fill={a.from} stroke={dark} strokeWidth="3" /><circle cx="76" cy="24" r="13" fill={a.from} stroke={dark} strokeWidth="3" /><circle cx="24" cy="24" r="6" fill="#ffb4c8" /><circle cx="76" cy="24" r="6" fill="#ffb4c8" /></>),
    bunny: (<><ellipse cx="34" cy="14" rx="8" ry="19" fill={a.from} stroke={dark} strokeWidth="3" /><ellipse cx="66" cy="14" rx="8" ry="19" fill={a.from} stroke={dark} strokeWidth="3" /><ellipse cx="34" cy="14" rx="3.5" ry="13" fill="#ffb4c8" /><ellipse cx="66" cy="14" rx="3.5" ry="13" fill="#ffb4c8" /></>),
    horns: (<><path d="M26 30 Q14 12 24 4 Q30 16 38 24 Z" fill="#fff3c4" stroke={dark} strokeWidth="3" strokeLinejoin="round" /><path d="M74 30 Q86 12 76 4 Q70 16 62 24 Z" fill="#fff3c4" stroke={dark} strokeWidth="3" strokeLinejoin="round" /></>),
    none: null,
  }[a.ears];

  const eyes = {
    round: (<><circle cx="36" cy="52" r="7" fill="#fff" /><circle cx="64" cy="52" r="7" fill="#fff" /><circle cx="37.5" cy="53" r="4" fill={ink} /><circle cx="65.5" cy="53" r="4" fill={ink} /><circle cx="39" cy="51" r="1.4" fill="#fff" /><circle cx="67" cy="51" r="1.4" fill="#fff" /></>),
    happy: (<><path d="M28 55 Q36 44 44 55" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" /><path d="M56 55 Q64 44 72 55" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" /></>),
    wink: (<><circle cx="36" cy="52" r="7" fill="#fff" /><circle cx="37.5" cy="53" r="4" fill={ink} /><circle cx="39" cy="51" r="1.4" fill="#fff" /><path d="M56 53 Q64 46 72 53" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" /></>),
    star: (<><path d="M36 44 L38.6 49.6 L44.6 50.2 L40.2 54.2 L41.4 60 L36 57 L30.6 60 L31.8 54.2 L27.4 50.2 L33.4 49.6 Z" fill="#ffd34d" stroke={ink} strokeWidth="2" strokeLinejoin="round" /><path d="M64 44 L66.6 49.6 L72.6 50.2 L68.2 54.2 L69.4 60 L64 57 L58.6 60 L59.8 54.2 L55.4 50.2 L61.4 49.6 Z" fill="#ffd34d" stroke={ink} strokeWidth="2" strokeLinejoin="round" /></>),
  }[a.eyes];

  const mouth = {
    smile: <path d="M38 70 Q50 82 62 70" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" />,
    open: (<><path d="M38 68 Q50 90 62 68 Z" fill={ink} /><path d="M43 79 Q50 74 57 79 Q50 86 43 79 Z" fill="#ff7a8a" /></>),
    grin: (<><path d="M36 67 Q50 86 64 67 Z" fill="#fff" stroke={ink} strokeWidth="3.5" strokeLinejoin="round" /><path d="M43 69 V76 M50 70 V79 M57 69 V76" stroke={ink} strokeWidth="1.6" /></>),
    tongue: (<><path d="M38 68 Q50 78 62 68" fill="none" stroke={ink} strokeWidth="4.5" strokeLinecap="round" /><path d="M46 73 Q50 86 56 74 Z" fill="#ff7a8a" stroke={ink} strokeWidth="2" strokeLinejoin="round" /></>),
  }[a.mouth];

  const extra = {
    glasses: (<><circle cx="36" cy="52" r="11" fill="rgba(255,255,255,0.12)" stroke={ink} strokeWidth="3.2" /><circle cx="64" cy="52" r="11" fill="rgba(255,255,255,0.12)" stroke={ink} strokeWidth="3.2" /><path d="M47 52 H53" stroke={ink} strokeWidth="3.2" /></>),
    cap: (<><path d="M16 38 Q18 12 50 12 Q82 12 84 38 Z" fill="#1553b8" stroke={ink} strokeWidth="3" strokeLinejoin="round" /><path d="M16 38 H66 Q70 44 60 44 H16 Z" fill="#0f3f8c" stroke={ink} strokeWidth="3" strokeLinejoin="round" /><circle cx="50" cy="12" r="3.5" fill="#ffc021" /></>),
    bow: (<><path d="M50 18 L34 8 L34 28 Z M50 18 L66 8 L66 28 Z" fill="#ffc021" stroke={ink} strokeWidth="2.6" strokeLinejoin="round" /><circle cx="50" cy="18" r="5" fill="#f08a00" stroke={ink} strokeWidth="2.6" /></>),
    band: (<><path d="M14 40 Q50 22 86 40" fill="none" stroke="#ffc021" strokeWidth="8" strokeLinecap="round" /><path d="M14 40 Q50 22 86 40" fill="none" stroke={ink} strokeWidth="1.6" strokeDasharray="4 6" strokeLinecap="round" /></>),
    none: null,
  }[a.extra];

  return (
    <motion.span
      className={`relative inline-block flex-none ${className}`}
      style={{ width: size, height: size }}
      initial={{ scale: 0.2, rotate: -14, opacity: 0 }}
      animate={{ scale: 1, rotate: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 380, damping: 14 }}
    >
      <span className={still ? '' : 'avatar-idle'} style={{ display: 'block', width: '100%', height: '100%', animationDelay: `${delay}s` }}>
        <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-hidden="true" style={{ overflow: 'visible', filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.35))' }}>
          <defs>
            <radialGradient id={`f${uid}`} cx="38%" cy="30%" r="85%"><stop offset="0%" stopColor={a.from} /><stop offset="100%" stopColor={a.to} /></radialGradient>
          </defs>
          {ears}
          <circle cx="50" cy="55" r="40" fill={`url(#f${uid})`} stroke={a.ring} strokeWidth="5" />
          <ellipse cx="36" cy="30" rx="16" ry="8" fill="#fff" opacity="0.28" transform="rotate(-22 36 30)" />
          <circle cx="26" cy="64" r="6" fill="#ff7a8a" opacity="0.35" /><circle cx="74" cy="64" r="6" fill="#ff7a8a" opacity="0.35" />
          {eyes}
          {mouth}
          {extra}
        </svg>
      </span>
      {crown && <span className="absolute left-1/2 -translate-x-1/2" style={{ top: -size * 0.42, fontSize: size * 0.5 }} aria-hidden="true">👑</span>}
    </motion.span>
  );
}
