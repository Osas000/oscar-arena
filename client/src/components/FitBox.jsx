import { useLayoutEffect, useRef, useState } from 'react';

// Shrinks whatever is inside so all of it fits the space: a TV has nobody to scroll it.
export default function FitBox({ children, className = '' }) {
  const box = useRef(null);
  const inner = useRef(null);
  const [fit, setFit] = useState({ s: 1, top: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !inner.current) return;
      const room = box.current.clientHeight;
      const need = inner.current.offsetHeight; // not changed by the scale, so this cannot loop
      const s = need > room && need > 0 ? room / need : 1;
      const top = Math.max(0, (room - need * s) / 2);
      setFit((f) => (Math.abs(f.s - s) < 0.005 && Math.abs(f.top - top) < 1 ? f : { s, top }));
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box.current);
    ro.observe(inner.current);
    measure();
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className={`relative min-h-0 flex-1 overflow-hidden ${className}`}>
      <div ref={inner} className="absolute inset-x-0 flex flex-col items-center pb-3" style={{ top: fit.top, transform: `scale(${fit.s})`, transformOrigin: 'top center' }}>
        {children}
      </div>
    </div>
  );
}
