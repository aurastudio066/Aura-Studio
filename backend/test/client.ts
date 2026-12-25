/* A test browser: it holds its own key and signs calls exactly as the website does. */
import { createHash } from 'node:crypto';
import worker from '../src/index.ts';
import { encodePixels } from '../src/jpeg.ts';
import { SCRIPT, fakeD1, fakeGoogle, fakeR2 } from './fakes.ts';

export const SITE = 'https://aurastudio066.github.io', SECRET = 'test-secret-test-secret-test-secret';
export const DRIVE = process.env.FILES_IN !== 'r2';                       // tests run twice: with Google Drive and with R2
export function makeEnv() { return { DB: fakeD1(), ...(DRIVE ? {} : { FILES: fakeR2() }), APP_SECRET: SECRET, SITE_URL: SITE + '/Aura-Studio' } as { DB: ReturnType<typeof fakeD1>; FILES?: ReturnType<typeof fakeR2>; APP_SECRET: string; SITE_URL: string }; }
export const google = DRIVE ? fakeGoogle() : null;
const b64 = (b: Uint8Array) => new TextEncoder().encode(Buffer.from(b).toString('base64')), wire = (b: Uint8Array) => DRIVE ? b64(b) : b;
export const SALT = 'AAAAAAAAAAAAAAAAAAAAAA', pw = (s: string) => createHash('sha256').update(s).digest('hex');   // the website uses PBKDF2 here
const enc = new TextEncoder(), hex = (b: ArrayBuffer) => Buffer.from(b).toString('hex'), sha = async (b: Uint8Array) => hex(await crypto.subtle.digest('SHA-256', b as BufferSource));
export const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
export const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36';

async function unpack(r: Response): Promise<any> { const t = r.headers.get('content-type'); if (t === 'image/jpeg') return new Uint8Array(await r.arrayBuffer()); const s = await r.text(); return s.startsWith('B64:') ? new Uint8Array(Buffer.from(s.slice(4), 'base64')) : t === 'text/plain' ? { status: 503, error: 'busy' } : { status: r.status, ...JSON.parse(s) }; }
export class Browser {
  env: any; ua: string; ip: string; key!: CryptoKeyPair; pub: any; sid?: string; device?: string; skew = 0; origin: string | null = SITE; cookies = new Map<string, string>(); waits: Promise<unknown>[] = [];
  constructor(env: any, ua = ANDROID, ip = '112.134.10.5') { this.env = env; this.ua = ua; this.ip = ip; }
  async init() { this.key = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']) as CryptoKeyPair; const j = await crypto.subtle.exportKey('jwk', this.key.publicKey); this.pub = { kty: j.kty, crv: j.crv, x: j.x, y: j.y }; return this; }
  async raw(path: string, data: any = {}, bytes?: Uint8Array, o: { sid?: string; sign?: CryptoKey | null; method?: string } = {}): Promise<Response> {
    const d = JSON.stringify(data), t = Date.now() + this.skew, text = `${path}\n${t}\n${await sha(enc.encode(d))}\n${bytes?.length ? await sha(bytes) : ''}`;
    const s = o.sign === null ? 'AAAA' : Buffer.from(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, o.sign || this.key.privateKey, enc.encode(text))).toString('base64url');
    const head = enc.encode(JSON.stringify({ a: { i: o.sid ?? this.sid, t, s }, d })); let body: Uint8Array = head;
    if (bytes) { body = new Uint8Array(4 + head.length + bytes.length); new DataView(body.buffer).setUint32(0, head.length); body.set(head, 4); body.set(bytes, 4 + head.length); }
    const h: Record<string, string> = { 'user-agent': this.ua, 'cf-connecting-ip': this.ip, 'content-type': 'text/plain' }; if (this.origin) h.origin = this.origin;
    const r = await worker.fetch(new Request('https://hub.example.workers.dev' + path, { method: 'POST', headers: h, body: body as BodyInit }), this.env, { waitUntil: p => { this.waits.push(p); } });
    await Promise.all(this.waits.splice(0)); return r;
  }
  async call(path: string, data: any = {}, bytes?: Uint8Array): Promise<any> { const r = await this.raw(path, data, bytes); return unpack(r); }
  async get(url: string, cookie = true) {
    const r = await worker.fetch(new Request(url, { headers: { 'user-agent': this.ua, 'cf-connecting-ip': this.ip, ...(cookie && this.cookies.size ? { cookie: [...this.cookies].map(([k, v]) => k + '=' + v).join('; ') } : {}) }, redirect: 'manual' }), this.env, { waitUntil() {} });
    const sc = r.headers.get('set-cookie'); if (sc) { const [k, v] = sc.split(';')[0].split('='); this.cookies.set(k, v); } return r;
  }
  async activate(token: string) { const r = await this.call('/v1/activate', { token, key: this.pub }); this.device = r.device; return r; }
  async session() { const r = await this.call('/v1/session', { device: this.device }); this.sid = r.session; return r; }
  async enter(token: string) { const r = await this.activate(token); if (r.status !== 200 || r.state !== 'active') return r; return this.session(); }
}

export function pageJpeg(seed: number, w = 420, h = 594): Uint8Array {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 30; y < h - 30; y += 18) for (let x = 30; x < w - 30; x++) if ((x * 7 + y * seed) % 11 < 6) for (let k = 0; k < 6; k++) { const o = ((y + k) * w + x) * 4; px[o] = px[o + 1] = px[o + 2] = 30; }
  return encodePixels(px, w, h, 80);
}
export async function upload(a: Browser, title: string, pages = 2, extra: any = {}, size = 3000): Promise<any> {
  const pdf = new Uint8Array(size); pdf.set(enc.encode('%PDF-1.7\n' + title + Math.random())); for (let i = 200; i < size; i += 997) pdf[i] = i % 251;
  const b = await a.call('/admin/upload.begin', { title, filename: title + '.pdf', size, sha256: await sha(pdf), pages, publish: 'active', ...extra }); if (b.status !== 200) return b;
  for (let p = 1, o = 0; o < size; p++, o += b.partSize) { const r = await a.call('/admin/upload.part', { version: b.version, part: p }, wire(pdf.subarray(o, o + b.partSize))); if (r.status !== 200) return r; }
  for (let n = 0; n <= pages; n++) { const r = await a.call('/admin/upload.page', { version: b.version, n }, wire(n ? pageJpeg(n) : pageJpeg(1, 200, 283))); if (r.status !== 200) return r; }
  const f = await a.call('/admin/upload.finish', { version: b.version }); return { ...f, version: b.version, pdf };
}
export async function admin(env: any, again?: Browser): Promise<Browser> { const a = again || await new Browser(env, ANDROID, '10.0.0.1').init(); const r = await a.call('/admin/setup', { key: a.pub, secret: SECRET, email: 'owner@example.com', name: 'Owner', salt: SALT, password: pw('correct horse battery') }); if (r.error === 'server') return admin(env, a); a.sid = r.session; if (!a.sid) throw new Error(JSON.stringify(r)); if (DRIVE) { const d = await a.call('/admin/drive.connect', { url: SCRIPT, key: google!.key() }); if (d.status !== 200) throw new Error(JSON.stringify(d)); } return a; }
export const linkData = (o: any = {}) => ({ title: 'Test pack', newCustomer: { name: 'Kasun Perera', whatsapp: '077 123 4567' }, documents: [], packages: [], excluded: [], expiresFrom: 'creation', duration: 864e5, expiresAt: null, maxDevices: 1, maxViews: 0, mode: 'auto', ...o });
