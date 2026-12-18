import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { subscribe, settle } from '../lib/dialog';

// One modal for the whole app: centred card on desktop, slides up from the bottom on phones.
export default function DialogHost() {
  const [cur, setCur] = useState(null);
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const okRef = useRef(null);

  useEffect(() => subscribe((c) => {
    setCur(c);
    setText(c && c.kind === 'prompt' ? (c.opts.defaultValue || '') : '');
  }), []);

  useEffect(() => {
    if (!cur) return undefined;
    const t = setTimeout(() => {
      if (inputRef.current) inputRef.current.focus();
      else if (okRef.current) okRef.current.focus();
    }, 60);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(t); window.removeEventListener('keydown', onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur && cur.id]);

  const kind = cur && cur.kind;
  const o = (cur && cur.opts) || {};
  const cancel = () => settle(kind === 'prompt' ? null : false);
  const ok = () => {
    if (kind === 'prompt') {
      const v = text.trim();
      if (!v && !o.allowEmpty) return;
      settle(v);
    } else settle(true);
  };

  return (
    <AnimatePresence>
      {cur && (
        <motion.div key={cur.id} className="fixed inset-0 z-[300] flex items-end justify-center p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}
          role="dialog" aria-modal="true" aria-label={o.title || 'Dialog'}>
          <div className="absolute inset-0 bg-[#030816]/75 backdrop-blur-sm" onClick={kind === 'alert' ? ok : cancel} />
          <motion.div className="glass-gold relative w-full max-w-md overflow-hidden rounded-3xl p-5 text-left sm:p-7"
            style={{ background: 'linear-gradient(180deg, rgba(24,38,74,0.98), rgba(9,18,42,0.98))' }}
            initial={{ y: 40, scale: 0.96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 24, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
            <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-arena-gold/20 blur-2xl" />
            <div className="relative">
              <div className="mb-3 flex items-center gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xl ${o.danger ? 'bg-arena-red/20' : 'bg-arena-gold/20'}`}>
                  {o.icon || (kind === 'prompt' ? '✏️' : o.danger ? '⚠️' : kind === 'alert' ? '✅' : '❓')}
                </span>
                <h2 className="font-display text-2xl font-bold leading-tight text-white">{o.title || (kind === 'alert' ? 'Done' : 'Please confirm')}</h2>
              </div>
              {o.message && <p className="mb-4 whitespace-pre-line break-words text-sm leading-relaxed text-white/70 sm:text-base">{o.message}</p>}
              {kind === 'prompt' && (
                <div className="mb-5">
                  {o.label && <label className="mb-1.5 block text-xs font-bold tracking-[0.2em] text-white/55">{String(o.label).toUpperCase()}</label>}
                  <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} maxLength={o.maxLength || 60}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } }}
                    placeholder={o.placeholder || ''} className="field px-4 py-3 text-lg font-semibold" autoComplete="off" />
                </div>
              )}
              <div className={`flex gap-3 ${kind === 'alert' ? '' : 'flex-col-reverse sm:flex-row sm:justify-end'}`}>
                {kind !== 'alert' && (
                  <button type="button" onClick={cancel} className="btn-ghost min-h-[48px] px-5 py-3 text-base sm:min-w-[110px]">{o.cancelText || 'Cancel'}</button>
                )}
                <button type="button" ref={okRef} onClick={ok} disabled={kind === 'prompt' && !o.allowEmpty && !text.trim()}
                  className={`btn-3d ${o.danger ? 'btn-red' : ''} min-h-[48px] flex-1 px-6 py-3 text-base sm:flex-none sm:min-w-[130px]`}>
                  {o.confirmText || (kind === 'alert' ? 'OK' : 'Confirm')}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
