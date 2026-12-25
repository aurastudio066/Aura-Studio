/* Talks to the private backend. Each browser owns a key that cannot be copied out of it
   (Web Crypto, extractable: false) and signs every request with it. Nothing secret is in localStorage. */
declare global { interface Window { HUB?: { api: string }; SITE?: { whatsapp: string; phoneDisplay: string } } }
export const API = (window.HUB?.api || '').trim().replace(/\/+$/, '');
export const configured = /^https:\/\/[^/]+$|^http:\/\/localhost:\d+$/.test(API) && !API.includes('YOUR-NAME');

export class ApiError extends Error {
  code: string; info: any; status: number;
  constructor(code: string, message: string, info: any = {}, status = 0) { super(message || code); this.code = code; this.info = info; this.status = status; }
}

/* ---------- Key store (IndexedDB) ---------- */
export interface Saved { id: string; key: CryptoKeyPair; device?: string; tokenHash?: string; state?: 'pending' | 'active'; reference?: string; title?: string; at: number; session?: string; expiresAt?: number }
let dbp: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  return dbp ||= new Promise((ok, no) => { const r = indexedDB.open('aura-hub', 1); r.onupgradeneeded = () => r.result.createObjectStore('keys', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(new Error('blocked')); });
}
async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db(); return new Promise((ok, no) => { const t = d.transaction('keys', mode), r = f(t.objectStore('keys')); t.oncomplete = () => ok(r.result as T); t.onabort = t.onerror = () => no(t.error || r.error); });
}
export const saved = {
  all: () => store<Saved[]>('readonly', s => s.getAll()), get: (id: string) => store<Saved | undefined>('readonly', s => s.get(id)),
  put: (v: Saved) => store('readwrite', s => s.put(v)), drop: (id: string) => store('readwrite', s => s.delete(id)),
};

/* ---------- Signing ---------- */
const enc = new TextEncoder();
export const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async (v: string | Uint8Array | ArrayBuffer) => hex(await crypto.subtle.digest('SHA-256', (typeof v === 'string' ? enc.encode(v) : v) as BufferSource));
export const newKey = () => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']) as Promise<CryptoKeyPair>;
export async function publicKey(k: CryptoKeyPair) { const j = await crypto.subtle.exportKey('jwk', k.publicKey); return { kty: j.kty, crv: j.crv, x: j.x, y: j.y }; }
export function unb64(s: string) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
export function b64(u: Uint8Array) { let s = ''; for (let i = 0; i < u.length; i += 32766) s += btoa(String.fromCharCode(...u.subarray(i, i + 32766))); return enc.encode(s); }
/* The password never leaves the browser: only this slow one-way result is sent. */
export async function stretch(password: string, salt: string) { const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 600000 }, k, 256)); }
export const newSalt = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let offset = 0;                                                       // the server's clock decides, not the phone's

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
export async function send(path: string, data: object, key: CryptoKeyPair | null, session?: string, file?: Uint8Array | null, want: 'json' | 'blob' = 'json', tries = 0): Promise<any> {
  const d = JSON.stringify(data), t = Date.now() + offset;
  let s = '';
  if (key) s = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, enc.encode(`${path}\n${t}\n${await sha(d)}\n${file?.length ? await sha(file) : ''}`))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const head = enc.encode(JSON.stringify({ a: { i: session, t, s }, d })), len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, head.length);
  let r: Response;
  try { r = await fetch(API + path, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: file ? new Blob([len, head, file as BlobPart], { type: 'text/plain' }) : head as BodyInit, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch { throw new ApiError('offline', 'No connection to the server. Check your internet and try again.'); }
  if (r.ok && want === 'blob') { if (!(r.headers.get('content-type') || '').startsWith('text/plain')) return r.blob(); const s = await r.text(); if (!s.startsWith('B64:')) throw new ApiError('busy', 'Google Drive is busy. Please try again in a moment.'); return new Blob([unb64(s.slice(4)) as BlobPart]); }
  let j: any = {}; try { j = await r.json(); } catch { /* not JSON */ }
  if (r.ok) return j;
  if (j.error === 'clock' && tries < 2 && j.now) { offset = j.now - Date.now(); return send(path, data, key, session, file, want, tries + 1); }
  throw new ApiError(j.error || 'server', j.message || 'The server did not answer correctly. Please try again.', j, r.status);
}
/* Tries again after network drops and short server problems. */
export async function patient<T>(f: () => Promise<T>, times = 4): Promise<T> {
  for (let i = 0; ; i++) try { return await f(); } catch (e) { const a = e as ApiError; if (i >= times - 1 || !['offline', 'server', 'busy'].includes(a.code)) throw e; await wait(700 * 2 ** i); }
}

/* ---------- Customer session ---------- */
export class Reader {
  me: Saved; onEnd: (code: string) => void; private starting?: Promise<void>;
  constructor(me: Saved, onEnd: (code: string) => void) { this.me = me; this.onEnd = onEnd; }
  start() { return this.starting ||= (async () => { try { const r = await send('/v1/session', { device: this.me.device }, this.me.key); this.me = { ...this.me, session: r.session, state: 'active' }; } finally { this.starting = undefined; } })(); }
  async call(op: string, data: object = {}, want: 'json' | 'blob' = 'json'): Promise<any> {
    for (let i = 0; ; i++) try { if (!this.me.session) await this.start(); return await send('/v1/' + op, data, this.me.key, this.me.session, null, want); } catch (e) {
      const a = e as ApiError;
      if (a.code === 'session' && i < 2) { this.me.session = undefined; continue; }
      if (['expired', 'revoked', 'suspended', 'removed', 'rejected', 'signature'].includes(a.code)) this.onEnd(a.code);
      throw e;
    }
  }
}
