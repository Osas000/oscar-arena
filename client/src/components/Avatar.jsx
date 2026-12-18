import { avatarFor } from '../lib/avatars.js';

// Round game-style avatar. size in px. `crown` shows a small crown for the leader.
export default function Avatar({ id, size = 40, crown = false, className = '' }) {
  const a = avatarFor(id);
  return (
    <span className={`relative inline-block flex-none ${className}`} style={{ width: size, height: size }}>
      <span
        className="avatar-badge"
        style={{ width: size, height: size, fontSize: size * 0.5, background: `radial-gradient(circle at 30% 25%, ${a.from}, ${a.to})` }}
        aria-hidden="true"
      >{a.icon}</span>
      {crown && <span className="absolute left-1/2 -translate-x-1/2" style={{ top: -size * 0.42, fontSize: size * 0.5 }} aria-hidden="true">👑</span>}
    </span>
  );
}
