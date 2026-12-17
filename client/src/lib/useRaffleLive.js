// Oscar Draw - live connection hook shared by the guest page, the big screen and the host remote.
// role 'guest'  -> public state + draw:won on this phone (needs the phone's token)
// role 'stage'  -> public state + draw:spin with the final ticket (big screen and host remote)
// It re-attaches after every reconnect and when a NEWER raffle is created, and falls back to
// polling while the socket is down (hall wifi drops).
import { useEffect, useRef, useState } from 'react';
import { createSocket } from './socket.js';
import { drawApi } from './draw.js';

export function useRaffleLive({ role = 'guest', token = null, on = {} } = {}) {
  const [state, setState] = useState(null);
  const [connected, setConnected] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const handlers = useRef(on);
  handlers.current = on;

  useEffect(() => {
    let alive = true;
    let activeId = null;
    let isConnected = false;

    const socket = createSocket();
    const attach = () => {
      socket.emit(role === 'guest' ? 'raffle:guest' : 'raffle:stage', { token }, (res) => {
        if (!alive || !res || !res.ok) return;
        activeId = res.state ? res.state.id : null;
        setState(res.state || null);
        setLoaded(true);
      });
    };

    socket.on('connect', () => { isConnected = true; setConnected(true); attach(); });
    socket.on('disconnect', () => { isConnected = false; setConnected(false); });
    // Ignore pushes about an OLD raffle (we may still be in its room).
    socket.on('raffle:state', (s) => { if (alive && s && (!activeId || s.id === activeId)) { activeId = s.id; setState(s); } });
    socket.on('raffle:new', (s) => { if (!alive) return; activeId = s ? s.id : null; if (s) setState(s); attach(); });
    socket.on('draw:spin', (p) => handlers.current.onSpin && handlers.current.onSpin(p));
    socket.on('draw:spinning', (p) => handlers.current.onSpinning && handlers.current.onSpinning(p));
    socket.on('draw:won', (p) => handlers.current.onWon && handlers.current.onWon(p));

    // First paint + safety net while the socket is down.
    const poll = async () => {
      try {
        const r = await drawApi.state(role !== 'guest');
        if (!alive) return;
        if (!isConnected) { activeId = r.state ? r.state.id : activeId; setState(r.state || null); }
        setLoaded(true);
      } catch { /* keep trying */ }
    };
    poll();
    const timer = setInterval(() => { if (!isConnected) poll(); }, 8000);

    return () => {
      alive = false;
      clearInterval(timer);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [role, token]);

  return { state, connected, loaded };
}
