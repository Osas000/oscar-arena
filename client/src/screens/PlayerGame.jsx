// Player game surface: everything after joining, driven by server events.
import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { usePlayer } from '../store/usePlayer.js';
import AnswerTiles from '../components/AnswerTiles.jsx';
import TimerBar from '../components/TimerBar.jsx';
import Countdown from '../components/Countdown.jsx';
import Podium from '../components/Podium.jsx';
import Logo from '../components/Logo.jsx';
import Avatar from '../components/Avatar.jsx';
import { tick } from '../lib/audio.js';

export default function PlayerGame({ onLeave }) {
  const s = usePlayer();
  const { phase, question, myChoice, myResult, total, correctCount } = s;
  const answered = myChoice != null;

  // Audible tick for the final 5 seconds of a live question.
  const deadline = question?.deadline || 0;
  useEffect(() => {
    if (phase !== 'question' || answered || !deadline) return;
    const id = setInterval(() => {
      const remain = Math.ceil((deadline - (Date.now() + s.serverOffset)) / 1000);
      if (remain <= 5 && remain > 0) tick();
    }, 1000);
    return () => clearInterval(id);
  }, [phase, answered, deadline, s.serverOffset]);

  // Hard fairness gate: the check/cross/highlight/dim may only appear once the
  // SERVER-adjusted clock has reached the question deadline. A phone whose
  // clock is behind the server would otherwise display the reveal (which the
  // server broadcasts right after the deadline) while its own timer still
  // shows seconds remaining. Until then, keep the waiting state.
  const serverNow = Date.now() + s.serverOffset;
  const revealReady = !deadline || serverNow >= deadline;
  // Belt-and-braces: the reveal may only paint for the question the result
  // actually belongs to. A stale result from a previous round (e.g. restored
  // by a reconnect snapshot) must never draw a tick over the current question.
  const sameRound = !myResult?.questionIndex || !question || myResult.questionIndex === question.index;
  const canReveal = revealReady && sameRound;

  return (
    <div className="flex min-h-screen flex-col items-center px-4 pb-6 pt-4 safe-top">
      {/* HUD */}
      <header className="glass mb-5 flex w-full max-w-2xl items-center justify-between gap-3 rounded-2xl px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar id={s.playerId || 'me'} size={42} />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-base font-extrabold text-white">{s.nickname}</div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-white/45"><Logo size={14} />Oscar Arena</div>
          </div>
        </div>
        <div className="flex flex-none flex-col items-end leading-none">
          <span className="text-[10px] font-bold tracking-[0.2em] text-white/45">SCORE</span>
          <span className="mt-1 font-display text-3xl font-bold text-gold-grad">{total.toLocaleString()}</span>
        </div>
      </header>

      <AnimatePresence mode="wait">
        {/* ---------------- LOBBY (waiting for host) ---------------- */}
        {phase === 'lobby' && (
          <motion.div key="lobby" className="flex flex-1 flex-col items-center justify-center text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="radar mb-10 flex h-28 w-28 items-center justify-center rounded-full bg-arena-gold/15 ring-2 ring-arena-gold/50">
              <Avatar id={s.playerId || 'me'} size={76} className="float-y" />
            </div>
            <h2 className="font-display text-3xl font-bold text-white">You are in!</h2>
            <p className="mt-2 text-lg font-semibold text-white/85">Waiting for the host to start…</p>
            <p className="mt-1 text-white/55">Get ready, {s.nickname}!</p>
            {s.playerCount > 0 && <span className="hud-pill mt-5 text-sm font-bold text-white/80">🎮 {s.playerCount} {s.playerCount === 1 ? 'player' : 'players'} in the lobby</span>}
          </motion.div>
        )}

        {/* ---------------- COUNTDOWN (start of game) ---------------- */}
        {phase === 'countdown' && (
          <motion.div key="countdown" className="flex flex-1 flex-col items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Countdown deadline={s.countdownDeadline} serverOffset={s.serverOffset} duration={s.countdownDuration} />
          </motion.div>
        )}

        {/* ---------------- QUESTION / ANSWER ---------------- */}
        {(phase === 'question' || (phase === 'reveal' && !myResult) || (phase === 'reveal' && myResult && !canReveal)) && question && (
          <motion.div key="q" className="flex w-full flex-1 flex-col items-center" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -24 }}>
            <div className="mb-3 flex items-center gap-2">
              <span className="hud-pill text-xs font-bold tracking-wider text-arena-gold">Question {question.index + 1} of {question.total}</span>
            </div>
            <div className="glass mb-5 w-full max-w-2xl rounded-3xl px-5 py-5">
              <h1 className="break-words text-center text-xl font-extrabold leading-snug text-white sm:text-3xl">{question.prompt}</h1>
            </div>

            {!answered && phase === 'question' ? (
              <>
                <div className="mb-6 w-full max-w-2xl"><TimerBar deadline={question.deadline} totalMs={question.timeLimit * 1000} serverOffset={s.serverOffset} /></div>
                <AnswerTiles options={question.options} onPick={(c) => s.answer(c)} myChoice={myChoice} />
              </>
            ) : (
              <motion.div className="flex flex-col items-center py-14" initial={{ scale: 0.6 }} animate={{ scale: 1 }}>
                <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="mb-4 text-6xl">⏳</motion.div>
                <p className="text-xl font-bold text-white">{myResult ? 'Checking…' : 'Answer locked in!'}</p>
                <p className="mt-1 text-white/60">Waiting for everyone else…</p>
              </motion.div>
            )}
          </motion.div>
        )}

        {/* ---------------- REVEAL (my result) ---------------- */}
        {phase === 'reveal' && myResult && canReveal && question && (
          <motion.div
            key="reveal"
            className={`flex w-full flex-1 flex-col items-center ${myResult.correct ? '' : 'game-over'}`}
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          >
            <div className="mb-3 text-xs font-bold tracking-[0.3em] text-white/50">REVEAL</div>
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 16 }}
              className={`pop-victory mb-4 flex h-28 w-28 items-center justify-center rounded-full text-6xl font-black text-white shadow-2xl ring-4 ring-white/40 ${myResult.correct ? 'bg-gradient-to-b from-[#6fdc74] to-arena-green shadow-arena-green/50' : 'bg-gradient-to-b from-[#ff7b77] to-arena-red shadow-arena-red/50'}`}
            >
              {myResult.correct ? '✓' : '✗'}
            </motion.div>
            <h2 className={`font-display text-4xl font-bold ${myResult.correct ? 'text-arena-green' : 'text-arena-red'}`}>
              {myResult.correct ? 'Correct!' : 'Not quite'}
            </h2>
            {myResult.correct && (
              <p className="mt-1 text-xl font-extrabold text-gold-grad">+{myResult.points.toLocaleString()} pts{myResult.streak > 1 ? ` · ${myResult.streak} streak!` : ''}</p>
            )}
            <div className="mt-7 w-full max-w-2xl flex justify-center">
              <AnswerTiles
                options={question.options}
                revealChoice={myResult.correctChoice}
                myChoice={myChoice}
                myResult={myResult}
                disabled
              />
            </div>
            <div className="glass mt-6 flex items-center gap-8 rounded-2xl px-8 py-3">
              <div className="text-center">
                <div className="text-[10px] font-bold tracking-[0.2em] text-white/50">TOTAL</div>
                <div className="font-display text-3xl font-bold text-gold-grad">{total.toLocaleString()}</div>
              </div>
              <div className="h-8 w-px bg-white/15" />
              <div className="text-center">
                <div className="text-[10px] font-bold tracking-[0.2em] text-white/50">CORRECT</div>
                <div className="font-display text-3xl font-bold text-white">{correctCount}</div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ---------------- SCOREBOARD ---------------- */}
        {phase === 'scoreboard' && (
          <motion.div key="sb" className="flex w-full flex-1 flex-col items-center" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h2 className="mb-6 font-display text-4xl font-bold tracking-wide text-white">Leaderboard</h2>
            <div className="w-full max-w-md space-y-2.5">
              {s.scoreboardTop.map((r, i) => (
                <motion.div
                  key={r.playerId}
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${
                    r.playerId === s.playerId ? 'glass-gold ring-2 ring-arena-gold' : 'glass'
                  }`}
                >
                  <span className={`w-7 text-center font-display text-2xl font-bold ${i === 0 ? 'text-gold-grad' : 'text-white/50'}`}>{i + 1}</span>
                  <Avatar id={r.playerId} size={38} crown={i === 0} />
                  <span className="min-w-0 flex-1 truncate font-bold text-white">
                    {r.nickname}{r.playerId === s.playerId && <span className="ml-2 text-xs font-black text-arena-gold">(you)</span>}
                  </span>
                  <span className="font-display text-xl font-bold text-arena-gold">{r.total.toLocaleString()}</span>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}

        {/* ---------------- PODIUM ---------------- */}
        {phase === 'podium' && s.podium && (
          <motion.div key="podium" className="flex flex-1 flex-col items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Podium top3={s.podium.top3} myPlayerId={s.playerId} />
          </motion.div>
        )}

        {/* ---------------- DONE ---------------- */}
        {phase === 'done' && (
          <motion.div key="done" className="flex flex-1 flex-col items-center justify-center px-2 text-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="glass w-full max-w-sm rounded-3xl px-6 py-9">
              <div className="mb-3 text-6xl">{s.kicked ? '🚫' : s.done?.reason === 'host' ? '🔚' : '🏁'}</div>
              <h2 className="font-display text-4xl font-bold text-white">
                {s.kicked ? 'You were removed' : s.done?.reason === 'host' ? 'Session Ended' : 'Game Over'}
              </h2>
              {s.done?.reason === 'host' && (
                <p className="mt-2 text-white/70">The host ended this session. Thanks for playing, {s.nickname}!</p>
              )}
              {/* Host-ended / removed sessions are NOT a conclusion: no rank, no champion crown.
                  Rank comes SERVER-COMPUTED ({rank, totalPlayers}), never the full results table. */}
              {!s.kicked && s.done?.reason !== 'host' && s.done?.rank != null && (
                <div className="mt-4">
                  <p className="text-white/70">Final score: <span className="font-display text-3xl font-bold text-gold-grad">{total.toLocaleString()}</span></p>
                  {(() => {
                    const { rank, totalPlayers } = s.done;
                    const msg = rank === 1 ? '🥇 You are the CHAMPION!'
                      : rank === 2 ? '🥈 You came 2nd!'
                      : rank === 3 ? '🥉 You came 3rd!'
                      : `You came #${rank} of ${totalPlayers}`;
                    return (
                      <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
                        className="mt-3 text-2xl font-black text-arena-gold drop-shadow">
                        {msg}
                      </motion.p>
                    );
                  })()}
                </div>
              )}
              <button onClick={onLeave} className="btn-3d mt-8 w-full py-3.5 text-lg">
                {s.kicked ? 'Back to start' : s.done?.reason === 'host' ? 'Try again' : 'Back to start'}
              </button>
            </div>
          </motion.div>
        )}

        {phase === 'join' && (
          <motion.div key="join" className="flex flex-1 items-center justify-center">
            <p className="text-white/60"><span className="arena-spinner" />Connecting…</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
