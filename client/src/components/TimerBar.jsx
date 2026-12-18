// Server-authoritative countdown: derives remaining time from the server's
// `deadline` timestamp, so a bad phone clock can't skew the game.
// `serverOffset` (serverTime - clientTime, captured when the question payload
// arrived) is subtracted from the client clock so even a phone whose clock is
// seconds behind the server shows the exact same remaining time as everyone
// else — and never sees the ✓/✗ reveal before its own timer hits zero.
import { useEffect, useRef, useState } from 'react';

export default function TimerBar({ deadline, totalMs, serverOffset = 0, onExpire }) {
  const now = () => Date.now() + serverOffset;
  const [remaining, setRemaining] = useState(() => Math.max(0, deadline - now()));
  const fired = useRef(false);

  useEffect(() => {
    const id = setInterval(() => {
      const r = Math.max(0, deadline - now());
      setRemaining(r);
      if (r <= 0 && !fired.current) {
        fired.current = true;
        onExpire?.();
      }
    }, 100);
    return () => clearInterval(id);
  }, [deadline, serverOffset]);

  const frac = totalMs > 0 ? Math.min(remaining / totalMs, 1) : 0;
  const secs = Math.ceil(remaining / 1000);
  const danger = frac < 0.25;

  return (
    <div className="w-full max-w-2xl">
      <div className="flex items-center gap-3">
        <div className={`flex h-12 w-12 flex-none items-center justify-center rounded-full border-2 font-display text-2xl font-bold leading-none shadow-lg ${danger ? 'border-arena-red bg-arena-red/25 text-white animate-pulse' : 'border-arena-gold/70 bg-arena-gold/15 text-arena-gold'}`}>
          {secs > 0 ? secs : '0'}
        </div>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-black/30 p-[3px] ring-1 ring-white/15">
          <div
            className={`h-full rounded-full transition-all duration-100 ease-linear ${danger ? 'bg-gradient-to-r from-red-500 to-orange-400' : 'bg-gradient-to-r from-arena-gold to-yellow-200'}`}
            style={{ width: `${frac * 100}%`, boxShadow: danger ? '0 0 14px rgba(229,57,53,0.8)' : '0 0 14px rgba(255,184,28,0.65)' }}
          />
        </div>
      </div>
    </div>
  );
}