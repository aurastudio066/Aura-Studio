/* Builds the personalised watermark as an 8-bit mask, then blends it into a page.
   Latin letters and digits come from atlas.ts. Text in Sinhala or Tamil needs a real
   text engine, so the admin browser draws it once and saves it as a small strip. */
import { ATLAS } from './atlas.ts';
import { blend, decode, encode, type Mask } from './jpeg.ts';

export interface WatermarkSettings {
  brand: string; note: string;
  showBrand: boolean; showName: boolean; showId: boolean; showPhone: boolean; showEmail: boolean; showDate: boolean; showAccessId: boolean; showNote: boolean;
  opacity: number;   // 0.04 to 0.5
  size: number;      // 0.5 to 2.5
  rotation: number;  // -90 to 90 degrees
  density: number;   // 1 to 5
  color: string;     // #RRGGBB
  center: boolean; footer: boolean;
}
export const WATERMARK_DEFAULTS: WatermarkSettings = {
  brand: 'AURA STUDIO', note: 'For Personal Use Only',
  showBrand: true, showName: true, showId: true, showPhone: false, showEmail: false, showDate: false, showAccessId: true, showNote: true,
  opacity: 0.15, size: 1, rotation: -28, density: 3, color: '#3C096C', center: false, footer: true,
};
export interface Who { name: string; code: string; phone: string; email: string; accessId: string; date: string }
export type Strips = Map<string, Mask>;

let atlas: Uint8Array | null = null;
export const useAtlas = (b: Uint8Array) => { atlas = b; };               // Google's script unpacks it in its own way
export async function loadAtlas(): Promise<void> {
  if (!atlas) {
    const raw = Uint8Array.from(atob(ATLAS.gz), c => c.charCodeAt(0));
    atlas = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }
}
export const isPlain = (s: string) => /^[\x20-\x7e]*$/.test(s);
export const maskPhone = (p: string) => { const d = p.replace(/\D/g, ''); return d.length < 6 ? '' : '+' + d.slice(0, 4) + '*'.repeat(d.length - 7) + d.slice(-3); };

export function lines(w: WatermarkSettings, who: Who): { text: string; scale: number }[] {
  const out: { text: string; scale: number }[] = [];
  if (w.showBrand && w.brand) out.push({ text: w.brand, scale: 1.25 });
  if (w.showName && who.name) out.push({ text: 'Licensed to: ' + who.name, scale: 1 });
  if (w.showId && who.code) out.push({ text: 'Customer ID: ' + who.code, scale: 1 });
  if (w.showPhone && maskPhone(who.phone)) out.push({ text: maskPhone(who.phone), scale: 1 });
  if (w.showEmail && who.email) out.push({ text: who.email, scale: 1 });
  if (w.showDate && who.date) out.push({ text: who.date, scale: 0.85 });
  if (w.showAccessId && who.accessId) out.push({ text: 'Access ' + who.accessId, scale: 0.85 });
  if (w.showNote && w.note) out.push({ text: w.note, scale: 0.85 });
  if (!out.length) out.push({ text: who.code || 'AURA STUDIO', scale: 1 });   // a page is never sent unmarked
  return out;
}

/* One line of text at the size of the atlas. Unknown letters use a saved strip, or are left out. */
function drawLine(a: Uint8Array, text: string, strips: Strips): Mask {
  const parts: { w: number; h: number; stride: number; x: number; data: Uint8Array }[] = [];
  const plain = (s: string) => { for (const ch of s) { const g = ATLAS.glyphs[ch.charCodeAt(0) - 32]; if (g) parts.push({ x: g[0], w: g[1], h: ATLAS.height, stride: ATLAS.width, data: a }); } };
  if (isPlain(text)) plain(text);
  else {
    const at = text.search(/[^\x20-\x7e]/), label = text.startsWith('Licensed to: ') ? 13 : 0, body = text.slice(label), strip = strips.get(body);
    plain(text.slice(0, label));
    if (strip) parts.push({ x: 0, w: strip.width, h: strip.height, stride: strip.width, data: strip.data });
    else plain(at > label ? text.slice(label).replace(/[^\x20-\x7e]/g, '') : '');
  }
  const width = Math.max(1, parts.reduce((s, p) => s + p.w, 0)), out = new Uint8Array(width * ATLAS.height);
  let x = 0;
  for (const p of parts) { for (let y = 0; y < Math.min(p.h, ATLAS.height); y++) out.set(p.data.subarray(y * p.stride + p.x, y * p.stride + p.x + p.w), y * width + x); x += p.w; }
  return { width, height: ATLAS.height, data: out };
}

export function makeStamp(rows: { text: string; scale: number }[], strips: Strips): Mask {
  const a = atlas!, imgs = rows.map(r => ({ m: drawLine(a, r.text, strips), s: r.scale }));
  const width = Math.ceil(Math.max(...imgs.map(i => i.m.width * i.s))) + 4, height = Math.ceil(imgs.reduce((s, i) => s + i.m.height * i.s, 0)) + 4;
  const out = new Uint8Array(width * height);
  let y0 = 2;
  for (const { m, s } of imgs) {
    const w = Math.floor(m.width * s), h = Math.floor(m.height * s), x0 = (width - w) >> 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[(y0 + y) * width + x0 + x] = sample(m, x / s, y / s);
    y0 += Math.ceil(m.height * s);
  }
  return { width, height, data: out };
}
function sample(m: Mask, u: number, v: number): number {
  const x = u | 0, y = v | 0; if (x < 0 || y < 0 || x + 1 >= m.width || y + 1 >= m.height) return 0;
  const fx = u - x, fy = v - y, i = y * m.width + x, d = m.data;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + m.width] * (1 - fx) + d[i + m.width + 1] * fx) * fy;
}

export function pageMask(stamp: Mask, footer: Mask | null, w: WatermarkSettings, W: number, H: number): Mask {
  const out = new Uint8Array(W * H), base = Math.min(W, H);
  const k = ATLAS.size / (base * 0.0185 * w.size);                     // atlas pixels per page pixel
  const a = (w.rotation * Math.PI) / 180, cos = Math.cos(a) * k, sin = Math.sin(a) * k;
  const gap = [3, 2.1, 1.5, 1.05, 0.65][Math.min(5, Math.max(1, Math.round(w.density))) - 1];
  const cw = stamp.width * (1 + 0.35 * gap), ch = stamp.height * (1 + gap), sw = stamp.width, sh = stamp.height;
  for (let y = 0; y < H; y++) {
    let u = -W / 2 * cos + (y - H / 2) * sin, v = W / 2 * sin + (y - H / 2) * cos;
    for (let x = 0, i = y * W; x < W; x++, i++, u += cos, v -= sin) {
      const row = Math.floor((v + ch / 2) / ch), lv = v + ch / 2 - row * ch - (ch - sh) / 2;
      if (lv < 0 || lv >= sh) continue;
      const uu = u + cw / 2 + (row & 1 ? cw / 2 : 0), lu = uu - Math.floor(uu / cw) * cw - (cw - sw) / 2;
      if (lu >= 0 && lu < sw) out[i] = sample(stamp, lu, lv);
    }
  }
  const place = (m: Mask, scale: number, cx: number, cy: number, rot: number, strength: number) => {
    const c = Math.cos(rot) / scale, s = Math.sin(rot) / scale, rad = Math.hypot(m.width, m.height) * scale / 2;
    for (let y = Math.max(0, (cy - rad) | 0); y < Math.min(H, cy + rad); y++) for (let x = Math.max(0, (cx - rad) | 0); x < Math.min(W, cx + rad); x++) {
      const dx = x - cx, dy = y - cy, q = sample(m, dx * c + dy * s + m.width / 2, -dx * s + dy * c + m.height / 2) * strength;
      if (q > out[y * W + x]) out[y * W + x] = q;
    }
  };
  if (w.center) place(stamp, Math.min(W * 0.72 / stamp.width, H * 0.5 / stamp.height), W / 2, H / 2, a, 0.7);
  if (w.footer && footer) { const s = Math.min(base * 0.0135 / ATLAS.size, W * 0.9 / footer.width); place(footer, s, W / 2, H - footer.height * s * 0.75, 0, 1); }
  return { width: W, height: H, data: out };
}

const cache = new Map<string, Mask>();                                   // the mask is reused while a customer turns pages
export async function stampPage(jpeg: Uint8Array, w: WatermarkSettings, who: Who, strips: Strips): Promise<Uint8Array> { await loadAtlas(); return stampNow(jpeg, w, who, strips); }
export function stampNow(jpeg: Uint8Array, w: WatermarkSettings, who: Who, strips: Strips): Uint8Array {
  const j = decode(jpeg), rows = lines(w, who), key = JSON.stringify([rows, w.size, w.rotation, w.density, w.center, w.footer, j.width, j.height, strips.size]);
  let mask = cache.get(key);
  if (!mask) {
    const foot = w.footer ? makeStamp([{ text: rows.map(r => r.text).filter(isPlain).slice(0, 4).join('   |   '), scale: 1 }], strips) : null;
    mask = pageMask(makeStamp(rows, strips), foot, w, j.width, j.height);
    if (cache.size >= 3) cache.delete(cache.keys().next().value!);
    cache.set(key, mask);
  }
  const rgb = [1, 3, 5].map(i => parseInt(w.color.slice(i, i + 2), 16)) as [number, number, number];
  blend(j, mask, rgb, w.opacity);
  return encode(j);
}
