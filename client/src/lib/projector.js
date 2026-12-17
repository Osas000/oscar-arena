// Opens the audience screen as its own window and, where the browser allows it, moves it to the second display (TV/projector).
export async function openProjector(url, name = 'oscar-stage') {
  const w = window.open(url, name, 'popup=yes,left=80,top=60,width=1280,height=720');
  if (!w) return { opened: false, second: false };
  let second = false;
  try {
    if (window.getScreenDetails) {
      const d = await window.getScreenDetails();
      const s = d.screens.find((x) => x !== d.currentScreen && !x.isPrimary) || d.screens.find((x) => x !== d.currentScreen);
      if (s) {
        w.moveTo(s.availLeft, s.availTop);
        w.resizeTo(s.availWidth, s.availHeight);
        second = true;
      }
    }
  } catch { /* permission refused or not supported: the window stays where it opened */ }
  w.focus?.();
  return { opened: true, second, win: w };
}

// Laptop -> TV window commands, so nobody has to drag the mouse across to the TV.
// 'delegate' hands the laptop's click to the TV window, which lets it go full screen (Chrome and Edge).
export function sendToTv(win, command) {
  if (!win || win.closed) return;
  const options = { targetOrigin: window.location.origin };
  if (command === 'fullscreen') options.delegate = 'fullscreen';
  try { win.postMessage({ oscarTv: command }, options); } catch { win.postMessage({ oscarTv: command }, window.location.origin); }
}

// Runs inside the TV window: tells the laptop what the TV is showing, so the remote only offers buttons that make sense.
export function reportToHost(state) {
  try { window.opener?.postMessage({ oscarTvState: state }, window.location.origin); } catch { /* no opener */ }
}

// Runs on the laptop: calls back with { entered, muted } whenever the TV window reports.
export function listenForTvState(winRef, cb) {
  const on = (e) => {
    if (e.origin !== window.location.origin || !e.data?.oscarTvState || e.source !== winRef.current) return;
    cb(e.data.oscarTvState);
  };
  window.addEventListener('message', on);
  return () => window.removeEventListener('message', on);
}

// Runs inside the TV window.
export function listenForRemote(handlers) {
  const on = (e) => {
    if (e.origin !== window.location.origin || !e.data?.oscarTv) return;
    if (e.data.oscarTv === 'fullscreen') {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
      p?.catch?.(() => {});
    }
    handlers[e.data.oscarTv]?.();
  };
  window.addEventListener('message', on);
  return () => window.removeEventListener('message', on);
}
