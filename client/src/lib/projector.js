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
