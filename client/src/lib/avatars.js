// Player avatars: a game-style badge (gradient disc + hero icon), stable for each player id.
export const AVATAR_ICONS = ['👾', '🤖', '🛡️', '⚔️', '🏹', '🔥', '💎', '🚀', '⚡', '🦁', '🐲', '🦅', '🎯', '🕹️', '🦾', '🧭'];
const PALETTES = [
  ['#ff7b77', '#b71c1c'], ['#5aa2ff', '#1553b8'], ['#7bd47f', '#2e7d32'], ['#ffd75e', '#e08a00'],
  ['#c58bff', '#6a2c91'], ['#ffa24d', '#c75a00'], ['#4fe0d0', '#00796b'], ['#ff8bc7', '#b0236f'],
];

export function hashStr(s) {
  let h = 0;
  const str = String(s ?? '');
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function avatarFor(id) {
  const h = hashStr(id);
  const [from, to] = PALETTES[(h >> 3) % PALETTES.length];
  return { icon: AVATAR_ICONS[h % AVATAR_ICONS.length], from, to };
}
