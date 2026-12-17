// Tiny dependency-free PDF writer for the raffle report (A4, Helvetica). Text only, tables drawn with text and shaded rows.
const W = 595; const H = 842; const M = 40;

// PDF strings are Latin-1: anything outside it becomes "?" so a name never breaks the file.
const clean = (s) => String(s ?? '').normalize('NFC').replace(/[^\x20-\xFF]/g, '?').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
const fit = (s, n) => (String(s).length > n ? `${String(s).slice(0, n - 3)}...` : String(s));

export function raffleReportPdf({ title, subtitle, summary, prizes = [], entries = [] }) {
  const pages = [];
  let ops = []; let y = H - M;
  const newPage = () => { ops = []; pages.push(ops); y = H - M; };
  const text = (x, yy, s, size = 10, bold = false, rgb = '0 0 0') => ops.push(`${rgb} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${yy} Td (${clean(s)}) Tj ET`);
  const rect = (x, yy, w, h, rgb) => ops.push(`${rgb} rg ${x} ${yy} ${w} ${h} re f`);
  const room = (need) => { if (y - need < M + 24) newPage(); };
  newPage();

  rect(0, H - 86, W, 86, '0.043 0.106 0.231');
  text(M, H - 42, title, 22, true, '1 0.722 0.11');
  text(M, H - 64, subtitle, 10, false, '0.9 0.93 1');
  y = H - 112;
  text(M, y, summary, 11, true, '0.043 0.106 0.231');
  y -= 28;

  const won = entries.filter((e) => e.draw && e.draw.startsWith('won:')).map((e) => ({ ...e, pos: Number(e.draw.slice(4)) })).sort((a, b) => a.pos - b.pos);
  if (won.length) {
    text(M, y, 'Winners', 14, true, '0.043 0.106 0.231'); y -= 18;
    const label = (p) => (prizes.find((x) => x.position === p) || {}).label || `Prize ${p}`;
    won.forEach((e, i) => {
      room(20);
      if (i % 2 === 0) rect(M, y - 5, W - 2 * M, 18, '1 0.96 0.85');
      text(M + 8, y, `${e.pos}.`, 11, true);
      text(M + 36, y, fit(label(e.pos), 24), 11, true);
      text(M + 210, y, `#${e.ticket}`, 11, true, '0.7 0.45 0');
      text(M + 280, y, fit(e.name, 40), 11);
      y -= 20;
    });
    y -= 14;
  }

  room(60);
  text(M, y, 'All entries', 14, true, '0.043 0.106 0.231'); y -= 20;
  const head = () => {
    rect(M, y - 5, W - 2 * M, 18, '0.043 0.106 0.231');
    text(M + 8, y, 'Ticket', 10, true, '1 1 1'); text(M + 80, y, 'Name', 10, true, '1 1 1'); text(M + 380, y, 'Status', 10, true, '1 1 1');
    y -= 20;
  };
  head();
  const sorted = [...entries].sort((a, b) => a.ticket - b.ticket);
  sorted.forEach((e, i) => {
    if (y - 18 < M + 24) { newPage(); head(); }
    if (i % 2 === 0) rect(M, y - 5, W - 2 * M, 16, '0.94 0.95 0.98');
    const status = e.removed ? 'Removed' : e.draw && e.draw.startsWith('won:') ? 'WON' : e.draw === 'absent' ? 'Absent' : 'Entered';
    text(M + 8, y, String(e.ticket), 10, true);
    text(M + 80, y, fit(e.name, 52), 10);
    text(M + 380, y, status, 10, status === 'WON');
    y -= 16;
  });

  // footers
  pages.forEach((p, i) => {
    p.push(`0.45 0.5 0.6 rg BT /F1 8 Tf ${M} 24 Td (${clean(`Oscar Draw - ${title}`)}) Tj ET`);
    p.push(`0.45 0.5 0.6 rg BT /F1 8 Tf ${W - M - 60} 24 Td (${clean(`Page ${i + 1} of ${pages.length}`)}) Tj ET`);
  });

  // objects: 1 catalog, 2 pages, 3 F1, 4 F2, then (page, content) pairs
  const objs = [];
  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((p, i) => {
    const stream = p.join('\n');
    objs[5 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`;
    objs[6 + i * 2] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  let out = '%PDF-1.4\n';
  const offs = [];
  for (let i = 1; i < objs.length; i++) { offs[i] = out.length; out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
  return new Blob([bytes], { type: 'application/pdf' });
}
