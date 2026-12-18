// OSCAR ARENA brand mark: the official Royal Rangers logo, exactly as provided (transparent background).
// glow = a soft golden halo behind it, for hero spots.
export default function Logo({ size = 64, className = '', glow = false }) {
  const img = (
    <img
      src="/rangers-logo.png"
      alt="Royal Rangers"
      width={size}
      height={size}
      className={`relative object-contain ${glow ? '' : className}`}
      style={{ width: size, height: size, filter: 'drop-shadow(0 4px 14px rgba(0,0,0,0.35))' }}
    />
  );
  if (!glow) return img;
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`} style={{ width: size, height: size }}>
      <span className="absolute rounded-full" style={{ inset: -size * 0.35, background: 'radial-gradient(circle, rgba(255,184,28,0.42) 0%, rgba(255,184,28,0.12) 45%, transparent 70%)' }} />
      {img}
    </span>
  );
}
