// Player avatars: a drawn character (ears, eyes, mouth, accessory) in a colour, stable for each player id.
// Colours are bright and friendly: no dark reds.
const PALETTES = [
  { from: '#ffe27a', to: '#f0a800', ring: '#ffffff' }, // gold
  { from: '#8cc4ff', to: '#2f7ae0', ring: '#ffe27a' }, // sky
  { from: '#9fe6a0', to: '#3fae52', ring: '#ffffff' }, // mint
  { from: '#d9b3ff', to: '#8a4fd1', ring: '#ffe27a' }, // violet
  { from: '#ffc27a', to: '#ef8420', ring: '#ffffff' }, // tangerine
  { from: '#7fefe0', to: '#13a597', ring: '#ffe27a' }, // teal
  { from: '#ffb3d6', to: '#e0509a', ring: '#ffffff' }, // pink
  { from: '#e3f27a', to: '#9bc12a', ring: '#ffffff' }, // lime
];
const EARS = ['cat', 'bear', 'bunny', 'horns', 'none', 'cat', 'bear', 'none'];
const EYES = ['round', 'happy', 'wink', 'star', 'round', 'happy'];
const MOUTHS = ['smile', 'open', 'grin', 'tongue', 'smile'];
const EXTRAS = ['none', 'glasses', 'cap', 'bow', 'band', 'none', 'none'];

export function hashStr(s) {
  let h = 0;
  const str = String(s ?? '');
  for (let i = 0; i < str.length; i++) h = (Math.imul(h, 31) + str.charCodeAt(i)) | 0;
  // final mix so similar ids (player1, player2...) still get different faces
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return Math.abs(h);
}

export function avatarFor(id) {
  const h = hashStr(id);
  const pal = PALETTES[h % PALETTES.length];
  return {
    ...pal,
    ears: EARS[(h >> 3) % EARS.length],
    eyes: EYES[(h >> 6) % EYES.length],
    mouth: MOUTHS[(h >> 9) % MOUTHS.length],
    extra: EXTRAS[(h >> 12) % EXTRAS.length],
    seed: h,
  };
}
