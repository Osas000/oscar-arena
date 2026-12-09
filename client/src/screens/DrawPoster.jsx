// Oscar Draw - printable A4 poster with the permanent QR code:  https://<site>/#/draw/poster
// Black/navy on white so it prints well on any shop printer.
import { useEffect, useState } from 'react';
import Logo from '../components/Logo.jsx';
import QrCode from '../components/QrCode.jsx';
import { GUEST_URL, drawApi } from '../lib/draw.js';
import { go } from '../App.jsx';

const shortUrl = GUEST_URL.replace(/^https?:\/\//, '');

export default function DrawPoster() {
  const [title, setTitle] = useState('');
  useEffect(() => {
    drawApi.state().then((r) => { if (r.state) setTitle(r.state.title); }).catch(() => {});
  }, []);

  return (
    <div className="poster-wrap min-h-screen bg-slate-300 py-6 print:bg-white print:py-0">
      <div className="print-hide mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-2 px-3">
        <button onClick={() => go('/host/raffle')} className="rounded-lg bg-arena-navy px-4 py-2 text-sm font-bold text-white">← Back</button>
        <button onClick={() => window.print()} className="rounded-lg bg-arena-gold px-5 py-2 text-sm font-black text-arena-navy">🖨 Print / Save as PDF</button>
      </div>

      <div className="poster mx-auto flex w-[210mm] max-w-full flex-col items-center bg-white text-center text-[#0B1B3B] shadow-2xl print:shadow-none"
        style={{ minHeight: '297mm', padding: '14mm 12mm', boxSizing: 'border-box', border: '6mm solid #0B1B3B', outline: '1.2mm solid #FFB81C', outlineOffset: '-9mm' }}>
        <Logo size={90} />
        <h1 className="mt-3 text-[15mm] font-black leading-none tracking-tight">OSCAR <span style={{ color: '#E89B00' }}>DRAW</span></h1>
        {title && <p className="mt-2 text-[6.5mm] font-bold">{title}</p>}

        <p className="mt-5 text-[9mm] font-black uppercase tracking-wide">Scan to get your ticket</p>
        <p className="text-[5.5mm] font-semibold text-slate-600">and win a prize!</p>

        <div className="my-4 border-[1.5mm] border-[#0B1B3B] p-2" style={{ width: '104mm', height: '104mm', borderRadius: '6mm' }}>
          <QrCode className="h-full w-full !rounded-xl !p-0 !shadow-none" />
        </div>

        <ol className="space-y-2 text-left text-[6mm] font-bold">
          <li><span className="mr-3 inline-block w-[9mm] rounded-full bg-[#0B1B3B] text-center text-white">1</span>Open your phone camera and point it at the code</li>
          <li><span className="mr-3 inline-block w-[9mm] rounded-full bg-[#0B1B3B] text-center text-white">2</span>Type your name and tap Join</li>
          <li><span className="mr-3 inline-block w-[9mm] rounded-full bg-[#0B1B3B] text-center text-white">3</span>Keep your ticket number on screen</li>
        </ol>

        <div className="mt-auto pt-4">
          <p className="text-[4.6mm] font-semibold text-slate-600">Camera not scanning? Type this address in your browser:</p>
          <p className="mt-1 font-mono text-[7mm] font-black">{shortUrl}</p>
        </div>
      </div>
    </div>
  );
}
