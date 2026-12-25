/* Turns a PDF into page pictures in the administrator's browser, then uploads them.
   This keeps server costs low. The original PDF goes to private storage in 8 MB parts. */
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import { inspect, encodePixels } from '../../backend/src/jpeg.ts';
import { ApiError, b64, patient, sha } from './api.ts';
import { WATERMARK_DEFAULTS, isPlain, stampPage, type Strips } from '../../backend/src/stamp.ts';
import { call } from './store.ts';

const base = new URL('../secure/pdfjs/', location.href).href;
pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
export interface Item { key: string; file: File; title: string; state: 'waiting' | 'checking' | 'uploading' | 'done' | 'failed' | 'duplicate'; note: string; percent: number; pages: number; cover?: string; hash?: string; version?: string; document?: string; doneParts: Set<number>; donePages: Set<number>; coverSent?: boolean; allowDuplicate?: boolean; replace?: string; cancel?: boolean }
export const MAX = 100 * 1024 * 1024;
export const niceTitle = (f: string) => f.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) || 'Document';

export async function openPdf(data: ArrayBuffer) {
  try { return await pdfjs.getDocument({ data, isEvalSupported: false, enableXfa: false, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', iccUrl: base + 'iccs/' } as any).promise; }
  catch (e: any) { throw new Error(e?.name === 'PasswordException' ? 'This PDF has a password. Remove the password and try again.' : 'This file is damaged or is not a PDF.'); }
}
export async function drawPage(pdf: any, n: number, target = 1600): Promise<{ jpeg: Uint8Array; canvas: HTMLCanvasElement }> {
  const p = await pdf.getPage(n), v = p.getViewport({ scale: 1 }), scale = Math.min(target / Math.min(v.width, v.height), target * 1.55 / Math.max(v.width, v.height)), view = p.getViewport({ scale });
  const canvas = document.createElement('canvas'); canvas.width = Math.max(40, Math.round(view.width)); canvas.height = Math.max(40, Math.round(view.height));
  const x = canvas.getContext('2d', { alpha: false })!; x.fillStyle = '#fff'; x.fillRect(0, 0, canvas.width, canvas.height);
  /* "print" also draws while another browser tab is in front. The normal way stops until the owner comes back. */
  await p.render({ canvas, canvasContext: x, viewport: view, intent: 'print' }).promise; p.cleanup();
  return { jpeg: await toJpeg(canvas), canvas };
}
export async function toJpeg(c: HTMLCanvasElement, q = 0.82): Promise<Uint8Array> {
  const b = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', q));
  if (b && b.type === 'image/jpeg') { const u = new Uint8Array(await b.arrayBuffer()); try { inspect(u); return u; } catch { /* this browser made a type the server cannot mark: use our own encoder */ } }
  return encodePixels(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, c.width, c.height, Math.round(q * 100));
}
function shrink(c: HTMLCanvasElement, w: number) { const o = document.createElement('canvas'); o.width = w; o.height = Math.max(40, Math.round(c.height * w / c.width)); const x = o.getContext('2d', { alpha: false })!; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, o.width, o.height); return o; }

/* Google needs about 5 seconds to save one page, so many are saved side by side, across all files.
   Google allows 30 at once. 12 leaves room for customers who are reading. */
const lanes = { busy: 0, waiting: [] as (() => void)[] };
async function lane(max: number) { while (lanes.busy >= max) await new Promise<void>(r => lanes.waiting.push(r)); lanes.busy++; }
const leave = () => { lanes.busy--; lanes.waiting.shift()?.(); };
const now = new Set<string>();                                                           // files being uploaded at this moment

/* Processes one file. If it fails half way, calling it again continues from the last finished part. */
export async function process(it: Item, o: { category: string; publish: string; drive: boolean }, tell: () => void) {
  const step = (state: Item['state'], note: string, percent = it.percent) => { it.state = state; it.note = note; it.percent = percent; tell(); }, stop = () => { if (it.cancel) throw new Error('Cancelled'); };
  step('checking', 'Reading the PDF', 1);
  if (it.file.size > MAX) throw new Error('This file is over 100 MB. Compress it and try again.');
  let buf: ArrayBuffer | null = await it.file.arrayBuffer(); it.hash ||= await sha(buf); const mine = it.hash;
  if (now.has(mine) && !it.allowDuplicate) { step('duplicate', 'The same file is already in this list.', 0); return; }
  now.add(mine);
  let pdf: any; try { pdf = await openPdf(buf); } catch (e) { now.delete(mine); throw e; } buf = null;
  try {
    it.pages = pdf.numPages; if (it.pages > 500) throw new Error('This PDF has over 500 pages. Split it into smaller files.');
    stop();
    if (!it.version) { const r = await patient(() => call('upload.begin', { title: it.title, filename: it.file.name.slice(0, 200), size: it.file.size, sha256: it.hash, pages: it.pages, publish: o.publish, category: o.category || null, allowDuplicate: it.allowDuplicate, replace: it.replace })); it.version = r.version; it.document = r.document; (it as any).part = r.partSize; }
    const part = (it as any).part as number, parts = Math.ceil(it.file.size / part), total = parts * 2 + it.pages, at = () => 2 + 96 * (it.doneParts.size * 2 + it.donePages.size) / total;
    const send = (op: string, d: object, b: Uint8Array) => { const w = o.drive ? b64(b) : b; return patient(() => call(op, { version: it.version, ...d }, w), 6); };
    const running = new Set<Promise<unknown>>(); let bad: unknown;
    const add = async (f: () => Promise<unknown>) => { await lane(o.drive ? 12 : 4); if (bad || it.cancel) { leave(); throw bad || new Error('Cancelled'); } const p = f().catch(e => { bad ||= e; }).finally(() => { leave(); running.delete(p); }); running.add(p); };
    for (let n = 1; n <= it.pages; n++) {
      if (it.donePages.has(n) && !(n === 1 && !it.coverSent)) continue; stop(); if (bad) throw bad;
      const { jpeg, canvas } = await drawPage(pdf, n);
      if (n === 1) { let t = await toJpeg(shrink(canvas, o.drive ? 250 : 360), 0.72); it.cover = URL.createObjectURL(new Blob([t as BlobPart], { type: 'image/jpeg' })); if (o.drive) t = await stampPage(t, { ...WATERMARK_DEFAULTS, size: 2.4, density: 4, footer: false, showName: false, showId: false, showAccessId: false, showNote: false }, { name: '', code: '', phone: '', email: '', accessId: '', date: '' }, new Map()); const cover = t; await add(async () => { await send('upload.page', { n: 0 }, cover); it.coverSent = true; }); }
      canvas.width = canvas.height = 0;
      await add(async () => { await send('upload.page', { n }, jpeg); it.donePages.add(n); step('uploading', `Page ${it.donePages.size} of ${it.pages}`, at()); });
    }
    for (let p = 1; p <= parts; p++) { if (it.doneParts.has(p)) continue; stop(); await add(async () => { await send('upload.part', { part: p }, new Uint8Array(await it.file.slice((p - 1) * part, p * part).arrayBuffer())); it.doneParts.add(p); step('uploading', 'Saving the original', at()); }); }
    await Promise.all(running); if (bad) throw bad; stop();
    await patient(() => call('upload.finish', { version: it.version })); step('done', `${it.pages} page${it.pages === 1 ? '' : 's'}`, 100);
  } catch (e) {
    if (e instanceof ApiError && e.code === 'duplicate') { step('duplicate', e.message, 0); return; }
    if (e instanceof ApiError && e.code === 'not_found') { it.version = undefined; it.doneParts.clear(); it.donePages.clear(); it.coverSent = false; }
    throw e;
  } finally { now.delete(mine); pdf.loadingTask.destroy().catch(() => {}); }
}

/* Sinhala and Tamil text for the watermark: drawn here, because the server has no Sinhala letters. */
const drawn: Strips = new Map();
export async function strip(text: string) {
  if (drawn.has(text)) return drawn.get(text)!;
  const font = '600 38px Inter,Manrope,"Noto Sans Sinhala","Noto Sans Tamil","Sinhala Sangam MN","Tamil Sangam MN","Nirmala UI","Iskoola Pota",sans-serif'; await document.fonts?.load(font, text).catch(() => {});
  const c = document.createElement('canvas'), m = c.getContext('2d')!; m.font = font; const w = Math.min(2400, Math.ceil(m.measureText(text).width) + 4), h = 54; c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true })!; x.font = font; x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.fillText(text, 2, 40, w - 4);
  const d = x.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h); for (let k = 0; k < data.length; k++) data[k] = d[k * 4 + 3]; const s = { width: w, height: h, data }; drawn.set(text, s); return s;
}
const special = (texts: string[]) => [...new Set(texts.map(x => x.trim()).filter(x => x && !isPlain(x)))];
export async function strips(texts: string[]): Promise<Strips> { const m: Strips = new Map(); for (const t of special(texts)) m.set(t, await strip(t)); return m; }
export async function saveStrips(texts: string[]) {
  const t = special(texts);
  for (let i = 0; i < t.length; i += 500) for (const text of (await call('strips.missing', { texts: t.slice(i, i + 500) })).missing as string[]) { const s = await strip(text); await call('strips.save', { text, w: s.width, h: s.height, data: new TextDecoder().decode(b64(s.data)) }); }
}
export async function originalFile(version: string, drive: boolean): Promise<Blob> {
  if (!drive) return call('documents.original', { version }, null, 'blob');
  const { parts } = await call('documents.original', { version }), out: Blob[] = []; let next = 1; await Promise.all(Array.from({ length: 4 }, async () => { for (let part; (part = next++) <= parts;) { const n = part; out[n - 1] = await patient(() => call('documents.original', { version, part: n }, null, 'blob')); } })); return new Blob(out, { type: 'application/pdf' });
}
