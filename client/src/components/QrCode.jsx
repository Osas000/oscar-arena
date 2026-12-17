// QR code on a white card (white quiet zone is required for reliable scanning).
// Size it from outside with className, for example "h-72 w-72".
import { useEffect, useState } from 'react';
import { qrSvg, GUEST_URL } from '../lib/draw.js';

export default function QrCode({ text = GUEST_URL, className = 'h-64 w-64', label = 'QR code to join the draw' }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let on = true;
    qrSvg(text).then((s) => { if (on) setSvg(s); }).catch(() => {});
    return () => { on = false; };
  }, [text]);
  return (
    <div
      role="img"
      aria-label={label}
      className={`rounded-3xl bg-white p-3 shadow-2xl ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
