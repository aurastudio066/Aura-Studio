/* Draws a bill as a picture (JPG) and as a PDF. Everything happens in this browser. */
import { date } from './ui.tsx';

export interface Bill { id: string; number: string; name: string; whatsapp: string; kind: string; items: string; discount: number; total: number; issued_at: number; due_at: number | null; note: string; void: number; paid: number; quote?: { until: number | null } }
export interface Quote { id: string; number: string; name: string; whatsapp: string; kind: string; items: string; discount: number; total: number; issued_at: number; valid_until: number | null; note: string; status: 'open' | 'accepted' | 'declined'; bill_id: string | null }
/* A quotation is drawn like a bill, without a seal, payments or bank details. */
export const asBill = (q: Quote): Bill => ({ ...q, due_at: null, void: 0, paid: 0, quote: { until: q.valid_until } });
export interface Pay { id: string; bill_id: string; amount: number; method: string; paid_at: number }
export interface Setup { rates?: Partial<Record<Lang, number>>; name: string; line: string; phone: string; email: string; bank: string; footer: string }
/* Typing is counted in pages for each language. The line on the bill is "Sinhala typing" or "Sinhala typing, Chemistry paper". */
export type Lang = 'sinhala' | 'english' | 'tamil';
export const LANGS: Record<Lang, string> = { sinhala: 'Sinhala', english: 'English', tamil: 'Tamil' };
const TYPED = /^(Sinhala|English|Tamil) typing(?:, (.+))?$/;
export const typed = (i: Item) => { const m = i.d.match(TYPED); return m && { lang: m[1].toLowerCase() as Lang, title: m[2] || '' }; };
export interface Item { d: string; q: number; p: number }
export const itemsOf = (b: Bill): Item[] => { try { return JSON.parse(b.items); } catch { return []; } };
export const rs = (n: number) => 'Rs. ' + n.toLocaleString('en');
export const balance = (b: Bill) => b.void ? 0 : b.total - b.paid;
/* What the seal says */
export const seal = (b: Bill): string => b.void || b.quote ? '' : settled(b) ? 'PAID' : b.paid ? 'PART PAID' : 'NOT PAID';
export const settled = (b: Bill) => !b.void && !b.quote && b.total <= b.paid;

const SI = '"Noto Sans Sinhala","Noto Sans Tamil","Iskoola Pota","Nirmala UI",sans-serif', HEAD = `Jost,${SI}`, BODY = `Manrope,${SI}`;
const INK = '#10002B', SOFT = '#5C4A73', RULE = '#D9C8EA', DEEP = '#5A189A', W = 1240, M = 90, R = W - M;
let logo: Promise<HTMLImageElement | null> | undefined;
const getLogo = () => logo ||= new Promise(y => { const i = new Image(); i.onload = () => y(i); i.onerror = () => { logo = undefined; y(null); }; i.src = '../images/logo/aura-studio-primary-ink.svg'; });

/* The round PAID seal: a toothed edge, the business name and THANK YOU around it, the bill number and the day of the payment inside.
   It is drawn alone, twice as large, so that the worn places can be cut out of the ink. The same bill always gets the same seal. */
function paidSeal(name: string, number: string, day: string): HTMLCanvasElement {
  const c = document.createElement('canvas'), x = c.getContext('2d')!, line = (r: number, w: number) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); };
  c.width = c.height = 700; x.scale(2, 2); x.translate(175, 175); x.fillStyle = x.strokeStyle = '#E00A1C'; x.textAlign = 'center'; x.lineJoin = 'round';
  x.beginPath(); for (let i = 0; i <= 720; i++) { const t = i * Math.PI / 360, r = 160 + 8 * Math.cos(36 * t); x.lineTo(r * Math.sin(t), -r * Math.cos(t)); } x.closePath(); x.arc(0, 0, 141, 0, Math.PI * 2, true); x.fill(); line(134, 4.5); line(92, 4);
  /* Words on the ring. The rest of the ring gets dots, but not where PAID crosses it. */
  const ring = (text: string, mid: number, dir: 1 | -1) => { let px = 24; const wide = () => { x.font = `700 ${px}px ${BODY}`; return [...text].map(k => (x.measureText(k).width + 2.5) / 112); }; let step = wide(); const sum = () => step.reduce((a, k) => a + k, 0); while (sum() > 2.1 && px > 11) { px--; step = wide(); }
    const all = sum(); let at = mid - dir * all / 2; [...text].forEach((k, i) => { at += dir * step[i] / 2; x.save(); x.rotate(dir === 1 ? at : at - Math.PI); x.fillText(k, 0, dir === 1 ? -113 + px * .36 : 113 + px * .36); x.restore(); at += dir * step[i] / 2; });
    for (const side of [-1, 1]) for (let a = all / 2 + .17; a < 1.17; a += .17) { const t = mid + side * a; x.beginPath(); x.arc(113 * Math.sin(t), -113 * Math.cos(t), 3.6, 0, 7); x.fill(); } };
  ring(name.toUpperCase(), 0, 1); ring('THANK YOU', Math.PI, -1);
  x.globalCompositeOperation = 'destination-out'; x.fillRect(-126, -46, 252, 92); x.globalCompositeOperation = 'source-over';
  x.font = `700 100px ${BODY}`; const w = x.measureText('PAID').width; x.save(); x.scale(232 / w, 1); x.lineWidth = 5; x.fillText('PAID', 0, 36); x.strokeText('PAID', 0, 36); x.restore();
  x.font = `700 17px ${BODY}`; x.fillText(number, 0, -56); if (day) x.fillText(day, 0, 68);
  /* Worn ink */
  let n = [...number].reduce((h, k) => Math.imul(h ^ k.charCodeAt(0), 16777619), 2166136261); const rnd = () => { n = Math.imul(n ^ n >>> 15, n | 1); n ^= n + Math.imul(n ^ n >>> 7, n | 61); return ((n ^ n >>> 14) >>> 0) / 4294967296; };
  x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 150; i++) { const X = rnd() * 340 - 170, Y = Math.round(rnd() * 9) * 36 - 162 + rnd() * 16, L = 5 + rnd() * 24, H = .5 + rnd() * 1.7; if (Math.abs(X) < 75 && Math.abs(Y) > 46 && Math.abs(Y) < 78) continue; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + L * .4, Y - H); x.lineTo(X + L, Y + H * .3); x.lineTo(X + L * .55, Y + H); x.fill(); }
  return c;
}

export async function drawBill(b: Bill, pays: Pay[], s: Setup): Promise<HTMLCanvasElement> {
  const items = itemsOf(b), all = [b.name, b.note, s.name, s.line, s.bank, s.footer, ...items.map(i => i.d)].join(' ') + 'Rs. 0123456789';
  await Promise.race([Promise.allSettled([[600, HEAD], [500, HEAD], [400, BODY], [500, BODY], [700, BODY]].map(([w, f]) => document.fonts.load(`${w} 30px ${f}`, all))), new Promise(r => setTimeout(r, 4000))]);
  const pic = await getLogo(), c = document.createElement('canvas'); c.width = W; c.height = 10;
  const paint = (x: CanvasRenderingContext2D, H: number) => {
    const font = (w: number, px: number, f = BODY) => { x.font = `${w} ${px}px ${f}`; };
    const put = (t: string, X: number, Y: number, color = INK, align: CanvasTextAlign = 'left') => { x.fillStyle = color; x.textAlign = align; x.fillText(t, X, Y); };
    const wrap = (t: string, max: number) => { const out: string[] = []; for (const para of t.split('\n')) { let line = ''; for (let w of para.split(/\s+/)) { while (x.measureText(w).width > max) { let k = w.length; while (k > 1 && x.measureText(w.slice(0, k)).width > max) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); } const n = line ? line + ' ' + w : w; if (x.measureText(n).width > max) { out.push(line); line = w; } else line = n; } out.push(line); } return out; };
    const rule = (Y: number, color = RULE, h = 2) => { x.fillStyle = color; x.fillRect(M, Y, R - M, h); };
    x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = DEEP; x.fillRect(0, 0, W, 14);

    /* Heading */
    let y = 92; if (pic) x.drawImage(pic, M - 12, y - 12, 118 * pic.width / pic.height, 118); else { font(600, 48, HEAD); put(s.name, M, y + 60); }
    font(600, 66, HEAD); put(b.quote ? 'Quotation' : settled(b) ? 'Receipt' : 'Invoice', R, y + 52, INK, 'right'); font(500, 30); put(b.number, R, y + 98, SOFT, 'right');
    y += 158; rule(y); y += 54;

    /* Who and when */
    font(500, 26); put(b.quote ? 'Prepared for' : 'Bill to', M, y, SOFT); const facts: [string, string][] = [['Date', date(b.issued_at)], ...(b.quote?.until ? [['Valid until', date(b.quote.until)] as [string, string]] : []), ...(b.due_at && balance(b) > 0 ? [['Pay before', date(b.due_at)] as [string, string]] : [])]; let fy = y;
    for (const [k, v] of facts) { font(500, 26); put(k, 760, fy, SOFT); font(700, 28); put(v, R, fy, INK, 'right'); fy += 44; }
    font(700, 36); let ny = y + 48; for (const l of wrap(b.name, 600)) { put(l, M, ny); ny += 46; } if (b.whatsapp) { font(500, 26); put('+' + b.whatsapp, M, ny - 4, SOFT); ny += 38; }
    y = Math.max(ny, fy) + 26;

    /* Lines */
    const pages = items.every(typed), simple = !pages && items.every(i => i.q === 1), dw = simple ? 780 : 540; x.fillStyle = '#F6EEFF'; x.fillRect(M, y, R - M, 60); font(700, 25); put('Description', M + 24, y + 40, SOFT); if (!simple) { put(pages ? 'Pages' : 'Qty', 760, y + 40, SOFT, 'right'); put(pages ? 'Per page' : 'Price', 930, y + 40, SOFT, 'right'); } put('Amount', R - 24, y + 40, SOFT, 'right'); y += 60;
    for (const i of items) { font(500, 29); const l = wrap(i.d, dw); let ly = y + 48; for (const t of l) { put(t, M + 24, ly); ly += 40; } if (!simple) { put(i.q.toLocaleString('en'), 760, y + 48, INK, 'right'); put(i.p.toLocaleString('en'), 930, y + 48, INK, 'right'); } font(700, 29); put((i.q * i.p).toLocaleString('en'), R - 24, y + 48, INK, 'right'); y = ly - 12; rule(y); y += 2; }
    y += 50;

    /* Sums */
    const top = y;
    const sum = (k: string, v: string, strong = false) => { font(strong ? 700 : 500, strong ? 32 : 28); put(k, 700, y, strong ? INK : SOFT); put(v, R - 24, y, INK, 'right'); y += strong ? 54 : 46; };
    if (b.discount) { sum('Subtotal', (b.total + b.discount).toLocaleString('en')); sum('Discount', '-' + b.discount.toLocaleString('en')); } if (!b.quote) sum('Total', rs(b.total), true); if (b.paid && !settled(b)) sum('Paid', rs(b.paid));
    x.fillStyle = b.void ? SOFT : settled(b) ? '#14693C' : DEEP; x.beginPath(); x.roundRect(660, y - 20, R - 660, 92, 14); x.fill(); font(600, 34, HEAD);
    if (b.void) put('Cancelled', (660 + R) / 2, y + 38, '#fff', 'center'); else if (settled(b)) put('Paid in full', (660 + R) / 2, y + 38, '#fff', 'center'); else { put(b.quote ? 'Total price' : 'To pay', 692, y + 38, '#fff'); put(rs(balance(b)), R - 28, y + 38, '#fff', 'right'); } const after = Math.max(y + 72, b.void || b.quote ? 0 : top + (settled(b) ? 296 : 262));

    /* Payments, bank and note, on the left where there is room */
    let py = after - (b.void || b.quote ? 0 : 150); py = Math.max(py, after + 60);
    if (pays.length) { font(700, 27); put('Payments received', M, py); py += 42; font(500, 27); for (const p of pays) { put(`${date(p.paid_at)}${p.method ? ', ' + p.method : ''}`, M, py, SOFT); put(rs(p.amount), 660, py, INK, 'right'); py += 40; } py += 26; }
    if (s.bank && !b.quote && balance(b) > 0) { font(500, 27); const l = wrap(s.bank, R - M - 60), h = 74 + l.length * 40; x.fillStyle = '#F6EEFF'; x.beginPath(); x.roundRect(M, py - 26, R - M, h, 14); x.fill(); font(700, 27); put('Pay to', M + 30, py + 18); font(500, 27); let by = py + 60; for (const t of l) { put(t, M + 30, by); by += 40; } py += h + 22; }
    if (b.note) { font(500, 27); for (const t of wrap(b.note, R - M)) { put(t, M, py + 6, SOFT); py += 40; } py += 16; }

    /* The seal, like a rubber stamp on paper, in the empty space beside the sums */
    const word = seal(b); if (word) {
      const last = pays.reduce((t, p) => Math.max(t, p.paid_at), 0);
      x.save(); x.globalCompositeOperation = 'multiply'; x.translate(352, top + (word === 'PAID' ? 126 : 104));
      if (word === 'PAID') { x.globalAlpha = 0.92; x.rotate(-0.24); x.drawImage(paidSeal(s.name, b.number, last ? date(last) : ''), -175, -175, 350, 350); }
      else { x.globalAlpha = 0.82; x.rotate(-0.17); x.strokeStyle = x.fillStyle = word === 'NOT PAID' ? '#C0182F' : '#B45309'; x.textAlign = 'center';
        font(700, 68, HEAD); const w = x.measureText(word).width + 64; x.lineWidth = 9; x.beginPath(); x.roundRect(-w / 2, -60, w, 120, 14); x.stroke(); x.lineWidth = 3; x.beginPath(); x.roundRect(-w / 2 + 12, -48, w - 24, 96, 8); x.stroke(); x.fillText(word, 0, 24); }
      x.restore();
    }

    /* Foot */
    y = Math.max(py, after + 40) + 10; rule(y); y += 52; font(700, 27); if (s.footer) { for (const t of wrap(s.footer, R - M)) { put(t, W / 2, y, INK, 'center'); y += 40; } }
    font(500, 25); const contact = [s.name, s.line].filter(Boolean).join(', '), reach = [s.phone, s.email].filter(Boolean).join('   '); for (const t of [...wrap(contact, R - M), ...(reach ? wrap(reach, R - M) : [])]) { put(t, W / 2, y, SOFT, 'center'); y += 36; } return y + 34;
  };
  const x = c.getContext('2d')!, H = Math.ceil(paint(x, 10)); c.height = H; paint(c.getContext('2d')!, H); return c;
}
export const picture = (c: HTMLCanvasElement, type: 'image/jpeg' | 'image/png') => new Promise<Blob>((y, n) => c.toBlob(b => b ? y(b) : n(new Error('The picture could not be made.')), type, 0.93));

/* One A4 page with the picture on it. A very long bill gets a longer page. */
export async function billPdf(jpg: Blob, w: number, h: number): Promise<Blob> {
  const e = new TextEncoder(), parts: (Uint8Array | string)[] = [], at: number[] = []; let n = 0; const add = (p: Uint8Array | string) => { const u = typeof p === 'string' ? e.encode(p) : p; parts.push(u); n += u.length; }, ih = 595.28 * h / w, ph = Math.max(841.89, ih), draw = `q 595.28 0 0 ${ih.toFixed(2)} 0 ${(ph - ih).toFixed(2)} cm /I Do Q`;
  const obj = (s: string) => { at.push(n); add(`${at.length} 0 obj\n${s}`); };
  add('%PDF-1.4\n'); obj('<</Type/Catalog/Pages 2 0 R>>\nendobj\n'); obj('<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n'); obj(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 ${ph.toFixed(2)}]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>\nendobj\n`); obj(`<</Length ${draw.length}>>\nstream\n${draw}\nendstream\nendobj\n`);
  obj(`<</Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.size}>>\nstream\n`); add(new Uint8Array(await jpg.arrayBuffer())); add('\nendstream\nendobj\n');
  const x = n; add(`xref\n0 6\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`); return new Blob(parts as BlobPart[], { type: 'application/pdf' });
}
/* "files": a sample goes with the bill, the original goes with the receipt */
export const quoteText = (b: Bill, s: Setup) => [`Hello ${b.name},`, '', `Here is the price for your work, quotation ${b.number} from ${s.name}.`, `Total price: ${rs(b.total)}`, ...(b.quote?.until ? [`Valid until: ${date(b.quote.until)}`] : []), '', 'Reply to this message if you agree, and we start the work.', '', s.footer || s.name].join('\n');
export const billText = (b: Bill, s: Setup, files = 0) => b.quote ? quoteText(b, s) : [`Hello ${b.name},`, '', settled(b) ? `Thank you. We received your payment for ${b.number}. Here is your receipt${files ? ' and your original document' : ''}.` : files ? `Here is your sample, with the invoice ${b.number}. We send the full original after the payment.` : `Here is your invoice ${b.number} from ${s.name}.`, `Total: ${rs(b.total)}`, ...(settled(b) ? [] : [...(b.paid ? [`Paid: ${rs(b.paid)}`] : []), `To pay: ${rs(balance(b))}`, ...(b.due_at ? [`Pay before: ${date(b.due_at)}`] : []), ...(s.bank ? ['', s.bank] : [])]), '', s.footer || s.name].join('\n');
