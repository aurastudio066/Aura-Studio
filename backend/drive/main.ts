/* The Google side of the document hub. Built into google-drive/Code.gs by hub-source/build.mjs.
   It keeps the files in a private Drive folder and puts the customer's name on each page.
   It answers only calls that carry the connection key, and only the Worker knows that key. */
import { ATLAS } from '../src/atlas.ts';
import { stampNow, useAtlas, type Strips } from '../src/stamp.ts';
declare const DriveApp: any, Utilities: any, PropertiesService: any, ContentService: any, Logger: any;

const bytes = (b64: string): Uint8Array => Uint8Array.from(Utilities.base64Decode(b64) as number[]);        // Google gives -128 to 127; Uint8Array makes it 0 to 255
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', PAIR: string[] = []; for (let i = 0; i < 4096; i++) PAIR.push(ABC[i >> 6] + ABC[i & 63]);
export function base64(b: Uint8Array): string {
  const out: string[] = [], n = b.length - (b.length % 3); let s = '';
  for (let i = 0; i < n; i += 3) { const v = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; s += PAIR[v >> 12] + PAIR[v & 4095]; if (s.length > 16000) { out.push(s); s = ''; } }
  if (b.length - n === 1) s += PAIR[b[n] << 4] + '=='; else if (b.length - n === 2) { const v = (b[n] << 10) | (b[n + 1] << 2); s += PAIR[v >> 6] + ABC[v & 63] + '='; }
  out.push(s); return out.join('');
}
const same = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return d === 0; };
const text = (s: string) => ContentService.createTextOutput(s), json = (o: object) => text(JSON.stringify(o));

/* Run this once by hand. It makes the folder and the key, and shows the key in the log. */
export function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('KEY')) p.setProperty('KEY', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  if (!p.getProperty('FOLDER')) p.setProperty('FOLDER', DriveApp.createFolder('Aura Studio private documents - do not share').getId());
  Logger.log('CONNECTION KEY (copy it to Storage Management):\n\n' + p.getProperty('KEY') + '\n');
}
export function doPost(e: any) {
  try {
    const p = PropertiesService.getScriptProperties().getProperties(), s: string = e.postData.contents, i = s.indexOf('\n'), h = JSON.parse(i < 0 ? s : s.slice(0, i));
    if (!p.KEY || typeof h.k !== 'string' || !same(h.k, p.KEY)) return json({ error: 'key' });
    if (h.op === 'mark') {
      useAtlas(Uint8Array.from(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(ATLAS.gz), 'application/x-gzip')).getBytes() as number[]));
      const strips: Strips = new Map(); for (const [t, w, hh, d] of h.strips || []) strips.set(t, { width: w, height: hh, data: bytes(d) });
      return text('B64:' + base64(stampNow(Uint8Array.from(DriveApp.getFileById(h.id).getBlob().getBytes() as number[]), h.w, h.who, strips)));
    }
    if (h.op === 'get') return text('B64:' + Utilities.base64Encode(DriveApp.getFileById(h.id).getBlob().getBytes()));
    if (h.op === 'put') { const f = DriveApp.getFolderById(p.FOLDER).createFile(Utilities.newBlob(Utilities.base64Decode(s.slice(i + 1)), h.type, h.name)); return json({ id: f.getId() }); }
    if (h.op === 'del') { for (const id of h.ids) try { DriveApp.getFileById(id).setTrashed(true); } catch (x) { /* already gone */ } return json({ ok: true }); }
    if (h.op === 'info') { DriveApp.getFolderById(p.FOLDER).getName(); return json({ used: DriveApp.getStorageUsed(), limit: DriveApp.getStorageLimit() }); }
    return json({ error: 'unknown request' });
  } catch (x) { return json({ error: String(x).slice(0, 200) }); }
}
