/* Shared building blocks: errors, input checks, crypto, signed requests, rate limits, settings, log. */
import type { Ctx, D1Stmt, Env } from './types.ts';
import { MIGRATIONS } from './schema.ts';
import { WATERMARK_DEFAULTS, type WatermarkSettings } from './stamp.ts';

export class HttpError extends Error {
  status: number; code: string; extra: object;
  constructor(status: number, code: string, message = '', extra: object = {}) { super(message || code); this.status = status; this.code = code; this.extra = extra; }
}
export const bad = (m: string) => new HttpError(400, 'bad_request', m);

/* ---------- Input checks ---------- */
export const str = (v: unknown, max: number, name = 'Text', min = 0): string => {
  if (v == null) v = '';
  if (typeof v !== 'string') throw bad(name + ' is not valid.');
  const s = v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (s.length < min) throw bad(name + ' is required.');
  if (s.length > max) throw bad(`${name} is too long (up to ${max} characters).`);
  return s;
};
export const int = (v: unknown, min: number, max: number, name = 'Number'): number => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max) throw bad(name + ' is not valid.');
  return v;
};
export const pick = <T extends string>(v: unknown, list: readonly T[], name = 'Choice'): T => { if (!list.includes(v as T)) throw bad(name + ' is not valid.'); return v as T; };
export const id = (v: unknown): string => { if (typeof v !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) throw bad('That item was not found.'); return v; };
export const ids = (v: unknown, max = 1000): string[] => { if (!Array.isArray(v) || v.length > max) throw bad('The selection is not valid.'); return [...new Set(v.map(id))]; };

/* ---------- Bytes and crypto ---------- */
const enc = new TextEncoder(), dec = new TextDecoder();
export const b64u = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unb64u = (s: string) => { try { return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); } catch { throw bad('Damaged request.'); } };
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async (v: string | Uint8Array) => hex(await crypto.subtle.digest('SHA-256', (typeof v === 'string' ? enc.encode(v) : v) as BufferSource));
export const secret = (bytes = 32) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));          // 256 bits by default
export const newId = () => secret(12);
export const shortCode = (n: number) => { const a = '23456789ABCDEFGHJKMNPQRSTVWXYZ', out: string[] = []; while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < 240 && out.length < n) out.push(a[b % 30]); return out.join(''); };
export const safeEqual = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };

const keys = new Map<string, Promise<CryptoKey>>();
function subKey(env: Env, use: 'aes' | 'mac'): Promise<CryptoKey> {
  const k = use + env.APP_SECRET;
  if (!keys.has(k)) keys.set(k, (async () => {
    const base = await crypto.subtle.importKey('raw', enc.encode(env.APP_SECRET), 'HKDF', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('aura-hub-' + use) }, base,
      use === 'aes' ? { name: 'AES-GCM', length: 256 } : { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, use === 'aes' ? ['encrypt', 'decrypt'] : ['sign']);
  })());
  return keys.get(k)!;
}
export async function seal(env: Env, text: string) { const iv = crypto.getRandomValues(new Uint8Array(12)); return b64u(iv) + '.' + b64u(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await subKey(env, 'aes'), enc.encode(text)))); }
export async function open(env: Env, sealed: string) { const [iv, ct] = sealed.split('.'); try { return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, await subKey(env, 'aes'), unb64u(ct))); } catch { return null; } }
export const mac = async (env: Env, text: string) => hex(await crypto.subtle.sign('HMAC', await subKey(env, 'mac'), enc.encode(text)));

/* The browser stretches the password (PBKDF2, 600,000 rounds) and sends only the result, which keeps this
   Worker inside the free plan. The result is keyed with APP_SECRET, so a leaked database is not enough to sign in. */
export async function hashPassword(env: Env, stretched: unknown): Promise<string> { if (typeof stretched !== 'string' || !/^[0-9a-f]{64}$/.test(stretched)) throw bad('The password could not be read.'); return mac(env, 'pw:' + stretched); }

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const base32 = (b: Uint8Array) => { let bits = 0, v = 0, s = ''; for (const x of b) { v = ((v << 8) | x) & 0xffff; bits += 8; while (bits >= 5) { s += B32[(v >> (bits - 5)) & 31]; bits -= 5; } } return bits ? s + B32[(v << (5 - bits)) & 31] : s; };
export async function totpOk(secret32: string, code: string, now = Date.now()): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const raw: number[] = []; let bits = 0, v = 0;
  for (const c of secret32) { v = ((v << 5) | B32.indexOf(c)) & 0xffff; bits += 5; if (bits >= 8) { raw.push((v >> (bits - 8)) & 255); bits -= 8; } }
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(raw), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  let ok = false;
  for (let d = -1; d <= 1; d++) {
    const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(4, Math.floor(now / 30000) + d);
    const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg.buffer)), o = h[19] & 15;
    const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6;
    if (safeEqual(String(n).padStart(6, '0'), code)) ok = true;
  }
  return ok;
}

/* ---------- Signed requests ----------
   The browser holds an ECDSA P-256 key that JavaScript cannot export. It signs every
   request, so a copied link, session number or network log is useless elsewhere. */
export interface Call { path: string; data: any; bytes: Uint8Array; auth: { i?: string; t?: number; s?: string }; signed: string; req: Request; env: Env; ctx: Ctx; ip: string; net: string; now: number }
export async function readCall(req: Request, env: Env, ctx: Ctx, path: string, maxBytes: number): Promise<Call> {
  if (Number(req.headers.get('content-length') || 0) > maxBytes) throw new HttpError(413, 'too_large', 'The upload is too large.');
  const raw = new Uint8Array(await req.arrayBuffer());
  if (raw.length > maxBytes) throw new HttpError(413, 'too_large', 'The upload is too large.');
  let head: any, bytes = new Uint8Array(0), text: string;
  try {
    if (raw[0] === 0) { const n = new DataView(raw.buffer).getUint32(0); text = dec.decode(raw.subarray(4, 4 + n)); bytes = raw.subarray(4 + n); }   // JSON header, then a file
    else text = dec.decode(raw);
    head = JSON.parse(text);
  } catch { throw bad('Damaged request.'); }
  if (!head || typeof head !== 'object' || typeof head.d !== 'string') throw bad('Damaged request.');
  let data: any; try { data = JSON.parse(head.d); } catch { throw bad('Damaged request.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw bad('Damaged request.');
  const ip = req.headers.get('cf-connecting-ip') || '0.0.0.0', prefix = ip.includes(':') ? ip.split(':').slice(0, 3).join(':') : ip.split('.').slice(0, 3).join('.');
  const auth = head.a && typeof head.a === 'object' ? head.a : {};
  return { path, data, bytes, auth, signed: `${path}\n${auth.t}\n${await sha(head.d)}\n${bytes.length ? await sha(bytes) : ''}`, req, env, ctx, ip, net: (await mac(env, 'net:' + prefix)).slice(0, 16), now: Date.now() };
}
export function publicKey(v: unknown): string {
  const k: any = v; if (!k || k.kty !== 'EC' || k.crv !== 'P-256' || !/^[\w-]{43}$/.test(k.x) || !/^[\w-]{43}$/.test(k.y)) throw bad('This browser did not send a valid key.');
  return JSON.stringify({ kty: 'EC', crv: 'P-256', x: k.x, y: k.y });
}
export async function checkSignature(c: Call, pubkey: string) {
  if (typeof c.auth.t !== 'number' || typeof c.auth.s !== 'string') throw new HttpError(401, 'signature');
  if (Math.abs(c.now - c.auth.t) > 90000) throw new HttpError(401, 'clock');                        // the client reads "now" from the reply and tries again
  let ok = false;
  try {
    const key = await crypto.subtle.importKey('jwk', JSON.parse(pubkey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(c.auth.s), enc.encode(c.signed));
  } catch { /* wrong key or signature */ }
  if (!ok) throw new HttpError(401, 'signature');
}

/* ---------- Rate limits ---------- */
export async function hits(env: Env, key: string, windowMs: number, now: number): Promise<number> {
  const r = await env.DB.prepare('INSERT INTO rate(key,n,reset_at) VALUES(?1,1,?2) ON CONFLICT(key) DO UPDATE SET n=CASE WHEN reset_at<=?3 THEN 1 ELSE n+1 END, reset_at=CASE WHEN reset_at<=?3 THEN ?2 ELSE reset_at END RETURNING n').bind(key, now + windowMs, now).first<{ n: number }>();
  return r!.n;
}
export async function limit(env: Env, key: string, max: number, windowMs: number, now: number) { if (await hits(env, key, windowMs, now) > max) throw new HttpError(429, 'rate', 'Too many attempts. Please wait a few minutes and try again.', { retry: windowMs }); }

/* ---------- Settings ---------- */
export interface General { brand: string; whatsapp: string; welcome: string; template: string; duration: number | null; devices: number; mode: 'auto' | 'approval'; expiresFrom: 'creation' | 'activation' }
export interface Security { perMinute: number; perHour: number; perDay: number; sessionHours: number; adminHours: number; hideOnBlur: boolean; logDays: number; allowRestore: boolean }
export interface Settings { general: General; security: Security; watermark: WatermarkSettings }
export const DEFAULTS: Settings = {
  general: {
    brand: 'AURA STUDIO', whatsapp: '94743679781', duration: 30 * 864e5, devices: 1, mode: 'auto', expiresFrom: 'creation',
    welcome: 'This private document collection will be linked to this browser. Please continue using your preferred personal device.',
    template: 'Hello {name},\n\nYour educational documents are ready.\n\nPackage: {package}\nDocuments: {count}\nValid until: {expiry}\n\nAccess your documents here:\n{link}\n\nOpen the link in Chrome or Safari on your own phone or computer, then tap Activate Access. It will work only in that browser.\n\nThis access is for personal use only.\n\nAURA STUDIO',
  },
  security: { perMinute: 40, perHour: 500, perDay: 2500, sessionHours: 12, adminHours: 12, hideOnBlur: false, logDays: 180, allowRestore: true },
  watermark: WATERMARK_DEFAULTS,
};
let cached: { env: unknown; at: number; v: Settings } | null = null;
export async function settings(env: Env, fresh = false): Promise<Settings> {
  if (!fresh && cached && cached.env === env.DB && Date.now() - cached.at < 20000) return cached.v;
  const v: Settings = structuredClone(DEFAULTS);
  for (const r of (await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('general','security','watermark')").all()).results) Object.assign((v as any)[r.key], JSON.parse(r.value));
  cached = { env: env.DB, at: Date.now(), v };
  return v;
}
export const forgetSettings = () => { cached = null; };

/* ---------- Activity log ---------- */
export interface LogRow { type: string; actor?: string; customer?: string | null; link?: string | null; document?: string | null; device?: string | null; detail?: string }
export const logStmt = (env: Env, now: number, r: LogRow): D1Stmt => env.DB.prepare('INSERT INTO activity(at,type,actor,customer_id,link_id,document_id,device_id,detail) VALUES(?,?,?,?,?,?,?,?)').bind(now, r.type, r.actor || 'customer', r.customer ?? null, r.link ?? null, r.document ?? null, r.device ?? null, (r.detail || '').slice(0, 300));
export const log = (c: Call, r: LogRow) => logStmt(c.env, c.now, r).run();
/* For events a stranger can repeat: at most 10 rows an hour for each link and network. */
export async function logDenied(c: Call, r: LogRow) { if (await hits(c.env, `log:${r.type}:${r.link || ''}:${c.net}`, 36e5, c.now) <= 10) await log(c, r); }

export function describeBrowser(ua: string): { browser: string; os: string } {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown';
  const browser = /EdgA?\/|EdgiOS\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser';
  return { browser, os };
}

/* ---------- Database set-up ---------- */
const ready = new WeakSet<object>();
export async function migrate(env: Env): Promise<void> {
  if (ready.has(env.DB as object)) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS schema_version (v INTEGER PRIMARY KEY)').run();
  const now = async () => (await env.DB.prepare('SELECT COALESCE(MAX(v),0) v FROM schema_version').first<{ v: number }>())!.v; let v = await now();
  if (v < MIGRATIONS.length) {                                            // one step for each request: the free plan limits database calls
    const parts = MIGRATIONS[v].split(/;\s*\n/).map(s => s.trim()).filter(Boolean);
    try { await env.DB.batch([env.DB.prepare('INSERT INTO schema_version VALUES(?)').bind(v + 1), ...parts.map(s => env.DB.prepare(s))]); }   // one transaction
    catch (e) { if (await now() <= v) throw e; }                          // another request got there first
    v = await now();
  }
  if (v < MIGRATIONS.length) throw new HttpError(503, 'server', 'The database is being prepared. Please try again now.');
  ready.add(env.DB as object);
}
