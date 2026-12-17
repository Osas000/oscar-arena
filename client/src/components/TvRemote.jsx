// Bar pinned to the bottom of the host's LAPTOP screen while the TV window is open.
// It repeats every button that exists on the TV, so nobody has to move the mouse over to the TV.
import { useEffect, useState } from 'react';
import { sendToTv, listenForTvState } from '../lib/projector.js';

const btn = 'rounded-xl px-4 py-3 text-sm font-black shadow-lg';
const gold = `${btn} bg-arena-gold text-arena-navy`;

// showNext = true: the raffle big screen (welcome page, Next, voice, sound). false: the quiz big screen (full screen + close only).
export default function TvRemote({ winRef, showNext = false, onClose }) {
  const raffle = showNext;
  const [tv, setTv] = useState({ entered: null, muted: false }); // what the TV last reported
  useEffect(() => listenForTvState(winRef, setTv), [winRef]);
  const onWelcome = tv.entered !== true; // unknown counts as the welcome page until the TV says otherwise
  return (
    <div className="fixed inset-x-0 bottom-0 z-50 flex flex-wrap items-center justify-center gap-2 border-t border-white/15 bg-arena-navy/95 px-3 py-3">
      <span className="mr-1 text-xs font-bold uppercase tracking-widest text-white/60">TV remote</span>
      {raffle && onWelcome && <button onClick={() => sendToTv(winRef.current, 'next')} className={gold}>Next ▶</button>}
      {raffle && onWelcome && <button onClick={() => sendToTv(winRef.current, 'speak')} className={gold}>🔊 Say welcome again</button>}
      {raffle && <button onClick={() => sendToTv(winRef.current, 'sound')} className={`${btn} bg-white/10 text-white`}>{tv.muted ? '🔇 Sound off: tap to turn on' : '🔈 Sound on: tap to mute'}</button>}
      <button onClick={() => sendToTv(winRef.current, 'fullscreen')} className={gold}>⛶ Full screen on / off</button>
      <button onClick={() => { winRef.current?.close(); onClose(); }} className={`${btn} bg-white/10 text-white`}>✕ Close TV</button>
    </div>
  );
}
