// Opens the audience screen as its own window on the second display (TV/projector).
// The browser must be allowed to see the screens. That question is asked BEFORE any window opens,
// otherwise it waits hidden behind the new window.
let screens = null;
async function loadScreens() {
  try { screens = await window.getScreenDetails(); } catch { screens = null; }
  return screens;
}

// Call when a host page loads: if permission was given before, the button works at once.
export async function prepareProjector() {
  try {
    if (!window.getScreenDetails) return;
    const p = await navigator.permissions.query({ name: 'window-management' });
    if (p.state === 'granted') await loadScreens();
  } catch { /* not supported */ }
}

export async function openProjector(url, name = 'oscar-stage') {
  if (window.getScreenDetails && !screens) {
    let state = 'denied';
    try { state = (await navigator.permissions.query({ name: 'window-management' })).state; } catch { /* older browser */ }
    if (state === 'prompt') {
      // First time only: ask now, and let the next click open the TV (a slow answer would get the window blocked).
      if (await loadScreens()) return { opened: false, second: false, allowed: true };
    } else if (state === 'granted') await loadScreens();
  }
  const tv = screens?.screens.find((x) => x !== screens.currentScreen && !x.isPrimary) || screens?.screens.find((x) => x !== screens.currentScreen);
  const place = tv ? `left=${tv.availLeft},top=${tv.availTop},width=${tv.availWidth},height=${tv.availHeight}` : 'left=80,top=60,width=1280,height=720';
  const w = window.open(url, name, `popup=yes,${place}`);
  if (!w) return { opened: false, second: false };
  if (tv) { try { w.moveTo(tv.availLeft, tv.availTop); w.resizeTo(tv.availWidth, tv.availHeight); } catch { /* stays where it opened */ } }
  w.focus?.();
  return { opened: true, second: Boolean(tv), win: w };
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
