// Promise-based replacement for window.prompt / confirm / alert.
// Usage:  if (!(await dialog.confirm({ title, message, confirmText, danger }))) return;
//         const name = await dialog.prompt({ title, label, placeholder });   // null when cancelled
//         await dialog.alert({ title, message });
// <DialogHost /> (mounted once in App) renders whatever is queued.

let current = null; // { id, kind, opts, resolve }
const subs = new Set();
const queue = [];
let seq = 0;

function emit() { subs.forEach((fn) => fn(current)); }

function next() {
  current = queue.shift() || null;
  emit();
}

function open(kind, opts = {}) {
  return new Promise((resolve) => {
    queue.push({ id: ++seq, kind, opts, resolve });
    if (!current) next();
  });
}

export function settle(value) {
  if (!current) return;
  const c = current;
  current = null;
  emit();
  c.resolve(value);
  // let the exit animation breathe before showing a queued dialog
  setTimeout(next, 120);
}

export function subscribe(fn) {
  subs.add(fn);
  fn(current);
  return () => subs.delete(fn);
}

export const dialog = {
  confirm: (opts) => open('confirm', opts),
  prompt: (opts) => open('prompt', opts),
  alert: (opts) => open('alert', opts),
};
