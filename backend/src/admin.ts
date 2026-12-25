/* Administrator API. Every operation except state, setup and login needs a signed admin session. */
import { BACKUP_TABLES } from './schema.ts';
import { HttpError, bad, base32, checkSignature, describeBrowser, forgetSettings, hashPassword, id, ids, int, limit, logStmt, mac, newId, open, pick, publicKey, safeEqual, seal, secret, settings, sha, shortCode, str, totpOk, type Call } from './core.ts';
import { inspect } from './jpeg.ts';
import { colombo, markActivated } from './reader.ts';
import { type WatermarkSettings } from './stamp.ts';
import { SCRIPT_URL, beginOriginal, cleanPage, driveJson, driveLink, finishOriginal, forgetFiles, hasThumb, mode, original, orphans, partSize, saveDriveLink, savePage, savePart, sweepDrive } from './store.ts';
import type { D1Stmt, Env } from './types.ts';

const HOUR = 36e5, DAY = 864e5, MAX_PDF = 100 * 1024 * 1024;
export interface Admin { id: string; name: string; email: string; session: string; totp_on: number }
type Op = (c: Call, a: Admin) => Promise<unknown>;

const adminLog = (c: Call, a: Admin, type: string, detail = '', x: { customer?: string | null; link?: string | null; document?: string | null } = {}) => logStmt(c.env, c.now, { type, actor: a.name, detail, ...x });
const IN = 'IN (SELECT value FROM json_each(?))';

/* ---------- Sign in ---------- */
async function newSession(c: Call, adminId: string, pub: string) {
  const s = secret(), until = c.now + (await settings(c.env)).security.adminHours * HOUR, b = describeBrowser(c.req.headers.get('user-agent') || '');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<?').bind(c.now),
    c.env.DB.prepare('INSERT INTO admin_sessions VALUES(?,?,?,?,?,?,?)').bind(await sha(s), adminId, pub, b.browser + ' on ' + b.os, c.now, c.now, until),
    c.env.DB.prepare('UPDATE admins SET last_login=? WHERE id=?').bind(c.now, adminId),
  ]);
  return { session: s, expiresAt: until };
}
const email = (v: unknown, need = true) => { const e = str(v, 200, 'Email', need ? 3 : 0).toLowerCase(); if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw bad('Enter a valid email address.'); return e; };
const saltOf = (v: unknown) => { if (typeof v !== 'string' || !/^[\w-]{22}$/.test(v)) throw bad('The password could not be read.'); return v; };

export const open_ops: Record<string, (c: Call) => Promise<unknown>> = {
  async state(c) { return { needsSetup: !await c.env.DB.prepare('SELECT 1 x FROM admins LIMIT 1').first() }; },
  async setup(c) {
    const pub = publicKey(c.data.key); await checkSignature(c, pub);
    await limit(c.env, 'setup:' + c.net, 10, HOUR, c.now); await limit(c.env, 'setup:all', 40, HOUR, c.now);
    if (typeof c.data.secret !== 'string' || await sha('s' + c.data.secret.trim()) !== await sha('s' + c.env.APP_SECRET)) throw new HttpError(403, 'setup_secret', 'The setup key does not match the APP_SECRET saved in Cloudflare.');
    const a = { id: newId(), email: email(c.data.email), name: str(c.data.name, 80, 'Name', 1) }, salt = saltOf(c.data.salt), hash = await hashPassword(c.env, c.data.password);
    const r = await c.env.DB.prepare('INSERT INTO admins(id,email,name,pw_salt,pw_hash,created_at) SELECT ?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM admins)').bind(a.id, a.email, a.name, salt, hash, c.now).run();
    if (r.meta.changes !== 1) throw new HttpError(403, 'setup_done', 'Setup is already complete. Please sign in.');
    await logStmt(c.env, c.now, { type: 'admin_setup', actor: a.name }).run();
    return newSession(c, a.id, pub);
  },
  /* The salt is not secret. An unknown email gets a made-up one, so this does not show who is an administrator. */
  async salt(c) { const e = email(c.data.email); await limit(c.env, 'salt:' + c.net, 60, 15 * 6e4, c.now); const a = await c.env.DB.prepare('SELECT pw_salt FROM admins WHERE email=?').bind(e).first(); return { salt: a ? a.pw_salt : (await mac(c.env, 'salt:' + e)).slice(0, 22) }; },
  async login(c) {
    const pub = publicKey(c.data.key); await checkSignature(c, pub);
    const e = email(c.data.email);
    await limit(c.env, 'login:' + c.net, 12, 15 * 6e4, c.now); await limit(c.env, 'login:' + (await sha(e)).slice(0, 20) + c.net, 6, 15 * 6e4, c.now);
    const a = await c.env.DB.prepare('SELECT * FROM admins WHERE email=?').bind(e).first();
    const given = await hashPassword(c.env, c.data.password);
    if (!a || !safeEqual(given, a.pw_hash)) { await logStmt(c.env, c.now, { type: 'admin_login_failed', actor: 'unknown', detail: e }).run(); throw new HttpError(403, 'login', 'The email or password is not correct.'); }
    if (a.totp_on) {
      if (!c.data.code) throw new HttpError(403, 'totp', 'Enter the 6-digit code from your authenticator app.');
      const s = await open(c.env, a.totp);
      if (!s || !await totpOk(s, String(c.data.code), c.now)) throw new HttpError(403, 'totp', 'That code is not correct. Check the time on your phone and try again.');
    }
    await logStmt(c.env, c.now, { type: 'admin_login', actor: a.name }).run();
    return newSession(c, a.id, pub);
  },
};
export async function adminGuard(c: Call): Promise<Admin> {
  if (typeof c.auth.i !== 'string') throw new HttpError(401, 'session');
  const h = await sha(c.auth.i), s = await c.env.DB.prepare('SELECT s.pubkey,s.expires_at,s.last_seen,a.id,a.name,a.email,a.totp_on FROM admin_sessions s JOIN admins a ON a.id=s.admin_id WHERE s.id_hash=?').bind(h).first();
  if (!s || s.expires_at <= c.now) throw new HttpError(401, 'session');
  await checkSignature(c, s.pubkey);
  if (s.last_seen < c.now - 6e4) c.ctx.waitUntil(c.env.DB.prepare('UPDATE admin_sessions SET last_seen=? WHERE id_hash=?').bind(c.now, h).run());
  return { id: s.id, name: s.name, email: s.email, session: h, totp_on: s.totp_on };
}
async function confirmPassword(c: Call, a: Admin) {
  await limit(c.env, 'confirm:' + a.id, 8, 15 * 6e4, c.now);
  const r = await c.env.DB.prepare('SELECT pw_hash FROM admins WHERE id=?').bind(a.id).first();
  if (!safeEqual(await hashPassword(c.env, c.data.password), r!.pw_hash)) throw new HttpError(403, 'password', 'Your password is not correct.');
}

/* ---------- Links ---------- */
const LINKS = `SELECT l.id,l.ref,l.title,l.status,l.mode,l.max_devices,l.max_views,l.expires_from,l.duration,l.expires_at,l.first_activated_at,l.last_active_at,l.created_at,c.id customer_id,c.name customer,c.code,c.whatsapp,c.status customer_status,
 (SELECT COUNT(*) FROM link_access a WHERE a.link_id=l.id) docs,(SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='active') devices,(SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='pending') pending,
 (SELECT COUNT(*) FROM views v WHERE v.link_id=l.id) views,(SELECT group_concat(p.name,', ') FROM link_packages lp JOIN packages p ON p.id=lp.package_id WHERE lp.link_id=l.id) packages
 FROM links l JOIN customers c ON c.id=l.customer_id`;
export function linkState(l: any, now: number): string {
  if (l.status === 'revoked') return 'revoked';
  if (l.status === 'suspended' || l.customer_status === 'suspended') return 'suspended';
  if (l.expires_at && l.expires_at <= now) return 'expired';
  if (l.devices) return 'active';
  if (l.pending) return 'pending';
  return 'not_activated';
}
const withState = (rows: any[], now: number) => rows.map(l => ({ ...l, state: linkState(l, now) }));
const oneLink = async (c: Call, link: string) => { const l = await c.env.DB.prepare(LINKS + ' WHERE l.id=?').bind(link).first(); if (!l) throw new HttpError(404, 'not_found', 'This link was not found.'); return withState([l], c.now)[0]; };
function linkFields(c: Call) {
  const d = c.data, from = pick(d.expiresFrom, ['creation', 'activation'] as const, 'Expiry'), duration = d.duration == null ? null : int(d.duration, 6e4, 50 * 366 * DAY, 'Access time');
  const fixed = d.expiresAt == null ? null : int(d.expiresAt, c.now - 1000, c.now + 50 * 366 * DAY, 'Expiry date');
  return { title: str(d.title, 120, 'Title', 1), mode: pick(d.mode, ['auto', 'approval'] as const, 'Activation'), devices: int(d.maxDevices, 0, 20, 'Browser limit'), views: int(d.maxViews, 0, 10000, 'View limit'), from: fixed ? 'creation' as const : from, duration: fixed ? null : duration, fixed };
}
function linkSets(env: Env, link: string, c: Call): D1Stmt[] {
  const s = [env.DB.prepare('DELETE FROM link_packages WHERE link_id=?').bind(link), env.DB.prepare('DELETE FROM link_documents WHERE link_id=?').bind(link), env.DB.prepare('DELETE FROM link_excluded WHERE link_id=?').bind(link)];
  for (const [t, col, v] of [['link_packages', 'packages', c.data.packages], ['link_documents', 'documents', c.data.documents], ['link_excluded', 'documents', c.data.excluded || []]] as const)
    s.push(env.DB.prepare(`INSERT INTO ${t} SELECT ?,id FROM ${col} WHERE id ${IN}`).bind(link, JSON.stringify(ids(v))));
  return s;
}
const endSessions = (env: Env, link: string) => env.DB.prepare('DELETE FROM sessions WHERE link_id=?').bind(link);

/* ---------- Files ---------- */
const start = (b: Uint8Array, n: number) => { try { return Uint8Array.from(atob(new TextDecoder().decode(b.subarray(0, n))), x => x.charCodeAt(0)); } catch { throw bad('Damaged upload.'); } };   // the first bytes of a base64 file
async function versionOf(c: Call): Promise<any> {
  const v = await c.env.DB.prepare('SELECT * FROM document_versions WHERE id=? AND ready=0').bind(id(c.data.version)).first();
  if (!v) throw new HttpError(404, 'not_found', 'This upload was not found. Start it again.');
  return v;
}
function customerFields(d: any) {
  return { name: str(d.name, 120, 'Name', 1), email: email(d.email, false), whatsapp: phone(d.whatsapp), notes: str(d.notes, 2000, 'Notes'), payment: pick(d.payment_status || 'unpaid', ['unpaid', 'partial', 'paid', 'free'] as const, 'Payment status') };
}
/* 077..., 77..., +94 77... and 0094 77... all become 9477... */
export function phone(v: unknown): string {
  let d = str(v, 40, 'WhatsApp number').replace(/\D/g, ''); if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2); if (d.length === 10 && d[0] === '0') d = '94' + d.slice(1); if (d.length === 9 && d[0] === '7') d = '94' + d;
  if (d.length < 9 || d.length > 15) throw bad('Enter a valid WhatsApp number, such as 077 123 4567.');
  return d;
}
async function addCustomer(c: Call, d: any): Promise<{ id: string; code: string; name: string }> {
  const f = customerFields(d), n = (await c.env.DB.prepare("UPDATE counters SET value=value+1 WHERE name='customer' RETURNING value").first<{ value: number }>())!.value;
  const row = { id: newId(), code: 'AS-' + String(n).padStart(4, '0'), name: f.name };                             // numbers are never used twice
  const s = [c.env.DB.prepare('INSERT INTO customers(id,code,name,email,whatsapp,payment_status,notes,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(row.id, row.code, f.name, f.email, f.whatsapp, f.payment, f.notes, c.now)];
  const paid = d.amount ? int(d.amount, 0, 1e8, 'Amount') : 0;
  if (paid) s.push(c.env.DB.prepare('INSERT INTO payments VALUES(?,?,?,?,?,?)').bind(newId(), row.id, paid, str(d.method, 60, 'Method'), '', c.now));
  await c.env.DB.batch(s);
  return row;
}
const COLOR = /^#[0-9a-fA-F]{6}$/;
const num = (v: unknown, min: number, max: number, n: string) => { if (typeof v !== 'number' || !(v >= min && v <= max)) throw bad(n + ' is not valid.'); return v; };
function watermark(d: any): WatermarkSettings {
  if (typeof d?.color !== 'string' || !COLOR.test(d.color)) throw bad('Choose a valid colour.');
  const b = (k: string) => d[k] === true;
  return { brand: str(d.brand, 40, 'Brand'), note: str(d.note, 60, 'Note'), showBrand: b('showBrand'), showName: b('showName'), showId: b('showId'), showPhone: b('showPhone'), showEmail: b('showEmail'), showDate: b('showDate'), showAccessId: b('showAccessId'), showNote: b('showNote'),
    opacity: num(d.opacity, 0.04, 0.5, 'Opacity'), size: num(d.size, 0.5, 2.5, 'Size'), rotation: num(d.rotation, -90, 90, 'Rotation'), density: num(d.density, 1, 5, 'Density'), color: d.color, center: b('center'), footer: b('footer') };
}

export const ops: Record<string, Op> = {
  /* ----- account ----- */
  async me(c, a) { const f = mode(c.env); return { files: f, drive: f === 'drive' && !!await driveLink(c.env), salt: (await c.env.DB.prepare('SELECT pw_salt FROM admins WHERE id=?').bind(a.id).first())!.pw_salt, name: a.name, email: a.email, totp: !!a.totp_on, settings: await settings(c.env, true), site: c.env.SITE_URL.replace(/\/+$/, '') }; },
  async logout(c, a) { await c.env.DB.prepare('DELETE FROM admin_sessions WHERE id_hash=?').bind(a.session).run(); return {}; },
  async 'account.password'(c, a) {
    await confirmPassword(c, a);
    await c.env.DB.batch([c.env.DB.prepare('UPDATE admins SET pw_salt=?,pw_hash=? WHERE id=?').bind(saltOf(c.data.nextSalt), await hashPassword(c.env, c.data.next), a.id), c.env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id=? AND id_hash<>?').bind(a.id, a.session), adminLog(c, a, 'admin_password')]);
    return {};
  },
  async 'account.totp'(c, a) {
    if (c.data.step === 'begin') { const s = base32(crypto.getRandomValues(new Uint8Array(20))); await c.env.DB.prepare('UPDATE admins SET totp=? WHERE id=? AND totp_on=0').bind(await seal(c.env, s), a.id).run(); return { secret: s, uri: `otpauth://totp/Aura%20Studio:${encodeURIComponent(a.email)}?secret=${s}&issuer=Aura%20Studio` }; }
    if (c.data.step === 'enable') {
      await limit(c.env, 'totp:' + a.id, 10, 15 * 6e4, c.now);
      const r = await c.env.DB.prepare('SELECT totp FROM admins WHERE id=?').bind(a.id).first(), s = r?.totp && await open(c.env, r.totp);
      if (!s || !await totpOk(s, String(c.data.code), c.now)) throw bad('That code is not correct. Check the time on your phone and try again.');
      await c.env.DB.batch([c.env.DB.prepare('UPDATE admins SET totp_on=1 WHERE id=?').bind(a.id), adminLog(c, a, 'admin_two_step', 'on')]); return {};
    }
    await confirmPassword(c, a); await c.env.DB.batch([c.env.DB.prepare('UPDATE admins SET totp=NULL,totp_on=0 WHERE id=?').bind(a.id), adminLog(c, a, 'admin_two_step', 'off')]); return {};
  },
  async 'admins.list'(c, a) {
    const [x, s] = await c.env.DB.batch([c.env.DB.prepare('SELECT id,name,email,totp_on,last_login,created_at FROM admins ORDER BY created_at'), c.env.DB.prepare('SELECT id_hash,browser,created_at,last_seen FROM admin_sessions WHERE admin_id=? AND expires_at>? ORDER BY last_seen DESC').bind(a.id, c.now)]);
    return { me: a.id, admins: x.results, sessions: s.results.map(r => ({ browser: r.browser, created_at: r.created_at, last_seen: r.last_seen, current: r.id_hash === a.session })) };
  },
  async 'admins.add'(c, a) {
    await confirmPassword(c, a); const e = email(c.data.email);
    if (await c.env.DB.prepare('SELECT 1 x FROM admins WHERE email=?').bind(e).first()) throw bad('That email already has an administrator account.');
    await c.env.DB.batch([c.env.DB.prepare('INSERT INTO admins(id,email,name,pw_salt,pw_hash,created_at) VALUES(?,?,?,?,?,?)').bind(newId(), e, str(c.data.name, 80, 'Name', 1), saltOf(c.data.nextSalt), await hashPassword(c.env, c.data.next), c.now), adminLog(c, a, 'admin_added', e)]); return {};
  },
  async 'admins.remove'(c, a) { await confirmPassword(c, a); if (id(c.data.id) === a.id) throw bad('You cannot remove your own account.'); await c.env.DB.batch([c.env.DB.prepare('DELETE FROM admins WHERE id=?').bind(c.data.id), adminLog(c, a, 'admin_removed')]); return {}; },
  async 'admins.signout'(c, a) { await c.env.DB.prepare('DELETE FROM admin_sessions WHERE admin_id=? AND id_hash<>?').bind(a.id, a.session).run(); return {}; },

  /* ----- dashboard ----- */
  async dashboard(c) {
    const db = c.env.DB, now = c.now, month = colombo(now).slice(0, 7), since = now - 14 * DAY;
    const r = await db.batch([
      db.prepare("SELECT COUNT(*) docs, SUM(status='active') active FROM documents WHERE status<>'uploading'"),
      db.prepare("SELECT COUNT(*) all_, SUM(status='active') active FROM customers"),
      db.prepare("SELECT SUM(l.status='revoked') revoked, SUM(l.status='active' AND l.expires_at IS NOT NULL AND l.expires_at<=?1) expired, SUM(l.status='active' AND c.status='active' AND (l.expires_at IS NULL OR l.expires_at>?1)) active FROM links l JOIN customers c ON c.id=l.customer_id").bind(now),
      db.prepare('SELECT COUNT(*) views FROM views'),
      db.prepare('SELECT COALESCE(SUM(size),0) originals, COALESCE(SUM(image_bytes),0) images FROM document_versions'),
      db.prepare('SELECT pages,bytes FROM usage WHERE month=?').bind(month),
      db.prepare("SELECT d.id,d.title,v.pages,d.created_at FROM documents d JOIN document_versions v ON v.id=d.version_id ORDER BY d.created_at DESC LIMIT 5"),
      db.prepare('SELECT a.id,a.at,a.type,a.detail,c.name customer,c.code,d.title document FROM activity a LEFT JOIN customers c ON c.id=a.customer_id LEFT JOIN documents d ON d.id=a.document_id WHERE a.customer_id IS NOT NULL AND a.actor=\'customer\' ORDER BY a.id DESC LIMIT 8'),
      db.prepare("SELECT date((started_at+19800000)/1000,'unixepoch') day, COUNT(*) n FROM views WHERE started_at>? GROUP BY day").bind(since),
      db.prepare(LINKS + " WHERE l.status='active' AND l.expires_at>?1 AND l.expires_at<?2 ORDER BY l.expires_at LIMIT 6").bind(now, now + 7 * DAY),
      db.prepare(`SELECT d.id,d.browser,d.os,d.reference,d.created_at,l.id link_id,l.ref,c.name customer,c.code FROM devices d JOIN links l ON l.id=d.link_id JOIN customers c ON c.id=l.customer_id WHERE d.status='pending' AND l.status='active' ORDER BY d.created_at LIMIT 20`),
    ]);
    const x = r.map(q => q.results);
    return { documents: x[0][0].docs, activeDocuments: x[0][0].active || 0, customers: x[1][0].all_, activeCustomers: x[1][0].active || 0, links: { active: x[2][0].active || 0, expired: x[2][0].expired || 0, revoked: x[2][0].revoked || 0 }, views: x[3][0].views, storage: x[4][0], usage: x[5][0] || { pages: 0, bytes: 0 }, recentDocuments: x[6], activity: x[7], daily: x[8], expiring: withState(x[9], now), pending: x[10] };
  },
  async analytics(c) {
    const from = int(c.data.from, 0, 1e14, 'Date'), to = int(c.data.to, 0, 1e14, 'Date'), db = c.env.DB, W = 'started_at>=?1 AND started_at<?2';
    const r = await db.batch([
      db.prepare(`SELECT date((started_at+19800000)/1000,'unixepoch') day, COUNT(*) views, COUNT(DISTINCT customer_id) customers, SUM(seconds) seconds FROM views WHERE ${W} GROUP BY day ORDER BY day`).bind(from, to),
      db.prepare(`SELECT d.title,COUNT(*) views,SUM(v.seconds) seconds,COUNT(DISTINCT v.customer_id) customers FROM views v JOIN documents d ON d.id=v.document_id WHERE v.${W.replace('AND ', 'AND v.')} GROUP BY d.id ORDER BY views DESC LIMIT 10`).bind(from, to),
      db.prepare(`SELECT c.name,c.code,COUNT(*) views,SUM(v.seconds) seconds FROM views v JOIN customers c ON c.id=v.customer_id WHERE v.${W.replace('AND ', 'AND v.')} GROUP BY c.id ORDER BY views DESC LIMIT 10`).bind(from, to),
      db.prepare(`SELECT CAST(strftime('%H',(started_at+19800000)/1000,'unixepoch') AS INTEGER) hour, COUNT(*) views FROM views WHERE ${W} GROUP BY hour`).bind(from, to),
      db.prepare("SELECT type,COUNT(*) n FROM activity WHERE at>=? AND at<? AND (type LIKE 'denied_%' OR type IN ('print_attempt','save_attempt','fast_reading','simultaneous')) GROUP BY type ORDER BY n DESC").bind(from, to),
      db.prepare(`SELECT COUNT(*) views,COUNT(DISTINCT customer_id) customers,COALESCE(SUM(seconds),0) seconds,COUNT(DISTINCT document_id) documents FROM views WHERE ${W}`).bind(from, to),
      db.prepare('SELECT month,pages,bytes FROM usage ORDER BY month DESC LIMIT 12'),
    ]);
    return { daily: r[0].results, documents: r[1].results, customers: r[2].results, hours: r[3].results, blocked: r[4].results, total: r[5].results[0], usage: r[6].results.reverse() };
  },

  /* ----- categories ----- */
  async 'categories.list'(c) { return { categories: (await c.env.DB.prepare('SELECT g.id,g.parent_id,g.name,g.sort,(SELECT COUNT(*) FROM documents d WHERE d.category_id=g.id) docs FROM categories g ORDER BY g.sort,g.name').all()).results }; },
  async 'categories.save'(c, a) {
    const name = str(c.data.name, 80, 'Name', 1), parent = c.data.parent ? id(c.data.parent) : null, db = c.env.DB;
    if (c.data.id) {
      const me = id(c.data.id);
      for (let p = parent, i = 0; p && i < 50; i++) { if (p === me) throw bad('A category cannot be inside itself.'); p = (await db.prepare('SELECT parent_id FROM categories WHERE id=?').bind(p).first())?.parent_id || null; }
      await db.prepare('UPDATE categories SET name=?,parent_id=? WHERE id=?').bind(name, parent, me).run(); return { id: me };
    }
    const n = newId(); await db.batch([db.prepare('INSERT INTO categories SELECT ?,?,?,COALESCE(MAX(sort),0)+1 FROM categories').bind(n, parent, name), adminLog(c, a, 'category_added', name)]); return { id: n };
  },
  async 'categories.order'(c) { await c.env.DB.prepare(`UPDATE categories SET sort=(SELECT j.key+1 FROM json_each(?1) j WHERE j.value=categories.id) WHERE id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify(ids(c.data.ids))).run(); return {}; },
  async 'categories.delete'(c, a) { const x = id(c.data.id); await c.env.DB.batch([c.env.DB.prepare('UPDATE categories SET parent_id=(SELECT parent_id FROM categories WHERE id=?1) WHERE parent_id=?1').bind(x), c.env.DB.prepare('DELETE FROM categories WHERE id=?').bind(x), adminLog(c, a, 'category_deleted')]); return {}; },

  /* ----- documents ----- */
  async 'documents.list'(c) {
    const r = await c.env.DB.prepare(`SELECT d.id,d.title,d.description,d.category_id,d.status,d.created_at,d.updated_at,v.id version,v.number,v.pages,v.size,v.image_bytes,v.filename,(SELECT COUNT(*) FROM document_versions x WHERE x.document_id=d.id AND x.ready=1) versions,(SELECT COUNT(*) FROM views w WHERE w.document_id=d.id) views
      FROM documents d LEFT JOIN document_versions v ON v.id=d.version_id WHERE d.status<>'uploading' ORDER BY d.created_at DESC,d.title`).all();
    return { documents: r.results };
  },
  async 'documents.check'(c) {
    const list = c.data.hashes; if (!Array.isArray(list) || list.length > 500 || list.some(h => !/^[0-9a-f]{64}$/.test(h))) throw bad('The files could not be checked.');
    return { found: (await c.env.DB.prepare(`SELECT v.sha256,d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.ready=1 AND v.sha256 ${IN} GROUP BY v.sha256`).bind(JSON.stringify(list)).all()).results };
  },
  async 'upload.begin'(c, a) {
    const d = c.data, db = c.env.DB, size = int(d.size, 100, MAX_PDF, 'File size'), pages = int(d.pages, 1, 500, 'Page count'), file = str(d.filename, 200, 'File name', 1), hash = String(d.sha256);
    if (!/^[0-9a-f]{64}$/.test(hash)) throw bad('The file could not be checked.');
    const v = newId(), doc = d.replace ? id(d.replace) : newId(), publish = pick(d.publish, ['active', 'draft', 'inactive'] as const, 'Status');
    if (d.replace) { if (!await db.prepare('SELECT 1 x FROM documents WHERE id=?').bind(doc).first()) throw new HttpError(404, 'not_found', 'This document was not found.'); }
    else if (!d.allowDuplicate) { const same = await db.prepare('SELECT d.title FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.sha256=? AND v.ready=1').bind(hash).first(); if (same) throw new HttpError(409, 'duplicate', `This file is already uploaded as "${same.title}".`); }
    if (mode(c.env) === 'drive' && !await driveLink(c.env)) throw new HttpError(409, 'drive_missing', 'Connect Google Drive first, in Storage Management.');
    const multi = await beginOriginal(c.env, v, size);
    await db.batch([
      ...(d.replace ? [] : [db.prepare("INSERT INTO documents(id,title,description,category_id,status,created_at,updated_at) VALUES(?,?,?,?,'uploading',?,?)").bind(doc, str(d.title, 200, 'Title', 1), str(d.description, 2000, 'Description'), d.category ? id(d.category) : null, c.now, c.now)]),
      db.prepare('INSERT INTO document_versions(id,document_id,number,filename,sha256,size,pages,upload_id,publish,created_at) SELECT ?1,?2,COALESCE(MAX(number),0)+1,?3,?4,?5,?6,?7,?8,?9 FROM document_versions WHERE document_id=?2').bind(v, doc, file, hash, size, pages, multi, publish, c.now),
    ]);
    return { version: v, document: doc, partSize: partSize(c.env) };
  },
  async 'upload.part'(c) {
    const v = await versionOf(c), P = partSize(c.env), part = int(c.data.part, 1, 200, 'Part'), last = Math.ceil(v.size / P), raw = part < last ? P : v.size - P * (last - 1), b64 = mode(c.env) === 'drive', want = b64 ? Math.ceil(raw / 3) * 4 : raw;
    if (part > last || c.bytes.length !== want) throw bad('This part of the file is not complete. Try again.');
    if (part === 1 && !new TextDecoder('latin1').decode(b64 ? start(c.bytes, 1024) : c.bytes.subarray(0, 1024)).includes('%PDF-')) throw bad('This file is not a PDF.');
    const etag = await savePart(c.env, v, part, c.bytes);
    await c.env.DB.prepare('INSERT OR REPLACE INTO upload_parts VALUES(?,?,?,?)').bind(v.id, part, etag, c.bytes.length).run();
    return {};
  },
  async 'upload.page'(c) {
    const v = await versionOf(c), n = int(c.data.n, 0, v.pages, 'Page');
    if (c.bytes.length > 6e6) throw bad('This page image is too large.');
    let s; try { s = inspect(mode(c.env) === 'drive' ? start(c.bytes, 16384) : c.bytes); } catch { throw bad('This page image is not valid.'); }
    if (s.width < 40 || s.height < 40 || s.width * s.height > 9e6) throw bad('This page has an unusual size.');
    if (!n && c.bytes.length > 9e4) throw bad('This cover is too large.');
    await savePage(c.env, v.id, n, c.bytes);
    if (n) await c.env.DB.prepare('INSERT OR REPLACE INTO document_pages VALUES(?,?,?,?,?)').bind(v.id, n, s.width, s.height, mode(c.env) === 'drive' ? Math.floor(c.bytes.length * 0.75) : c.bytes.length).run();
    return {};
  },
  async 'upload.finish'(c, a) {
    const v = await versionOf(c), db = c.env.DB, last = Math.ceil(v.size / partSize(c.env));
    const [p, parts] = await db.batch([db.prepare('SELECT COUNT(*) n,SUM(bytes) bytes FROM document_pages WHERE version_id=?').bind(v.id), db.prepare('SELECT part,etag,size FROM upload_parts WHERE version_id=? ORDER BY part').bind(v.id)]);
    if (p.results[0].n !== v.pages || parts.results.length !== last || !await hasThumb(c.env, v.id)) throw new HttpError(409, 'incomplete', 'Some parts are missing. Press Retry.');
    await finishOriginal(c.env, v, parts.results);
    await db.batch([
      db.prepare('UPDATE document_versions SET ready=1,upload_id=NULL,image_bytes=? WHERE id=?').bind(p.results[0].bytes, v.id),
      db.prepare("UPDATE documents SET version_id=?,status=CASE WHEN status='uploading' THEN ? ELSE status END,updated_at=? WHERE id=?").bind(v.id, v.publish, c.now, v.document_id),
      db.prepare('DELETE FROM upload_parts WHERE version_id=?').bind(v.id),
      adminLog(c, a, v.number > 1 ? 'document_replaced' : 'document_uploaded', v.filename, { document: v.document_id }),
    ]);
    return { document: v.document_id };
  },
  async 'upload.cancel'(c) {
    const v = await versionOf(c); await forgetFiles(c.env, [v]);
    await c.env.DB.batch([c.env.DB.prepare('DELETE FROM document_versions WHERE id=?').bind(v.id), c.env.DB.prepare("DELETE FROM documents WHERE id=? AND status='uploading'").bind(v.document_id)]); return {};
  },
  async 'documents.update'(c, a) {
    const list = ids(c.data.ids), d = c.data, sets: string[] = [], vals: unknown[] = [];
    if (d.title !== undefined && list.length === 1) { sets.push('title=?'); vals.push(str(d.title, 200, 'Title', 1)); }
    if (d.description !== undefined && list.length === 1) { sets.push('description=?'); vals.push(str(d.description, 2000, 'Description')); }
    if (d.category !== undefined) { sets.push('category_id=?'); vals.push(d.category ? id(d.category) : null); }
    if (d.status !== undefined) { sets.push('status=?'); vals.push(pick(d.status, ['draft', 'active', 'inactive', 'archived'] as const, 'Status')); }
    if (!sets.length || !list.length) return {};
    await c.env.DB.batch([c.env.DB.prepare(`UPDATE documents SET ${sets.join(',')},updated_at=? WHERE status<>'uploading' AND id ${IN}`).bind(...vals, c.now, JSON.stringify(list)), adminLog(c, a, 'document_edited', `${list.length} document(s)${d.status ? ': ' + d.status : ''}`, { document: list.length === 1 ? list[0] : null })]);
    return {};
  },
  async 'documents.delete'(c, a) {
    const list = ids(c.data.ids, 10), v = await c.env.DB.prepare(`SELECT id,pages,upload_id,ready FROM document_versions WHERE document_id ${IN}`).bind(JSON.stringify(list)).all();
    await c.env.DB.batch([c.env.DB.prepare(`DELETE FROM documents WHERE id ${IN}`).bind(JSON.stringify(list)), adminLog(c, a, 'document_deleted', `${list.length} document(s)`)]);
    await forgetFiles(c.env, v.results); c.ctx.waitUntil(sweepDrive(c.env).catch(() => {})); return {};
  },
  async 'versions.list'(c) { return { versions: (await c.env.DB.prepare('SELECT v.id,v.number,v.filename,v.size,v.pages,v.created_at,(d.version_id=v.id) current FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.document_id=? AND v.ready=1 ORDER BY v.number DESC').bind(id(c.data.document)).all()).results }; },
  async 'versions.use'(c, a) {
    const r = await c.env.DB.prepare('UPDATE documents SET version_id=?1,updated_at=?2 WHERE id=(SELECT document_id FROM document_versions WHERE id=?1 AND ready=1) RETURNING id').bind(id(c.data.version), c.now).first();
    if (!r) throw new HttpError(404, 'not_found', 'This version was not found.'); await adminLog(c, a, 'version_changed', '', { document: r.id }).run(); return {};
  },
  async 'versions.delete'(c, a) {
    const v = await c.env.DB.prepare('SELECT v.* FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=? AND d.version_id<>v.id').bind(id(c.data.version)).first();
    if (!v) throw bad('The version in use cannot be deleted.'); await c.env.DB.batch([c.env.DB.prepare('DELETE FROM document_versions WHERE id=?').bind(v.id), adminLog(c, a, 'version_deleted', 'Version ' + v.number, { document: v.document_id })]); await forgetFiles(c.env, [v]); c.ctx.waitUntil(sweepDrive(c.env).catch(() => {})); return {};
  },
  async 'documents.image'(c) {                                             // clean preview, administrators only
    return cleanPage(c.env, id(c.data.version), int(c.data.n, 0, 500, 'Page'));
  },
  async 'documents.original'(c, a) {
    const v = await c.env.DB.prepare('SELECT id,document_id FROM document_versions WHERE id=? AND ready=1').bind(id(c.data.version)).first(), part = int(c.data.part ?? 0, 0, 200, 'Part');
    if (!v) throw new HttpError(404, 'not_found', 'The original file is missing.'); if (!part) await adminLog(c, a, 'original_downloaded', '', { document: v.document_id }).run(); return original(c.env, v.id, part);
  },

  /* ----- packages ----- */
  async 'packages.list'(c) {
    const [p, d] = await c.env.DB.batch([c.env.DB.prepare('SELECT p.*,(SELECT COUNT(*) FROM link_packages l WHERE l.package_id=p.id) links FROM packages p ORDER BY p.created_at DESC'), c.env.DB.prepare('SELECT package_id,document_id FROM package_documents ORDER BY sort')]);
    const by: Record<string, string[]> = {}; for (const x of d.results) (by[x.package_id] ||= []).push(x.document_id);
    return { packages: p.results.map(x => ({ ...x, documents: by[x.id] || [] })) };
  },
  async 'packages.save'(c, a) {
    const d = c.data, db = c.env.DB, name = str(d.name, 120, 'Package name', 1), docs = ids(d.documents), p = d.id ? id(d.id) : newId(), exp = d.expiresAt ? int(d.expiresAt, 0, 1e14, 'Expiry date') : null, desc = str(d.description, 1000, 'Description'), st = pick(d.status || 'active', ['active', 'revoked'] as const, 'Status');
    await db.batch([
      db.prepare('INSERT INTO packages(id,name,description,status,expires_at,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?6) ON CONFLICT(id) DO UPDATE SET name=?2,description=?3,status=?4,expires_at=?5,updated_at=?6').bind(p, name, desc, st, exp, c.now),
      db.prepare('DELETE FROM package_documents WHERE package_id=?').bind(p),
      db.prepare(`INSERT INTO package_documents SELECT ?1,d.id,j.key FROM json_each(?2) j JOIN documents d ON d.id=j.value`).bind(p, JSON.stringify(docs)),
      adminLog(c, a, d.id ? 'package_edited' : 'package_created', `${name}: ${docs.length} document(s)`),
    ]);
    return { id: p };
  },
  async 'packages.add'(c, a) {                                             // adds chosen documents to an existing package
    const p = id(c.data.id); await c.env.DB.batch([c.env.DB.prepare(`INSERT OR IGNORE INTO package_documents SELECT ?1,d.id,1000+j.key FROM json_each(?2) j JOIN documents d ON d.id=j.value WHERE EXISTS(SELECT 1 FROM packages WHERE id=?1)`).bind(p, JSON.stringify(ids(c.data.documents))), adminLog(c, a, 'package_edited', `Added ${c.data.documents.length} document(s)`)]); return {};
  },
  async 'packages.status'(c, a) { const s = pick(c.data.status, ['active', 'revoked'] as const, 'Status'); await c.env.DB.batch([c.env.DB.prepare('UPDATE packages SET status=?,updated_at=? WHERE id=?').bind(s, c.now, id(c.data.id)), adminLog(c, a, 'package_' + s)]); return {}; },
  async 'packages.delete'(c, a) { await c.env.DB.batch([c.env.DB.prepare('DELETE FROM packages WHERE id=?').bind(id(c.data.id)), adminLog(c, a, 'package_deleted')]); return {}; },

  /* ----- customers and payments ----- */
  async 'customers.list'(c) {
    return { customers: (await c.env.DB.prepare(`SELECT c.*,(SELECT COALESCE(SUM(amount),0) FROM payments p WHERE p.customer_id=c.id) paid,(SELECT COUNT(*) FROM links l WHERE l.customer_id=c.id) links,(SELECT COUNT(*) FROM views v WHERE v.customer_id=c.id) views,
      (SELECT COUNT(DISTINCT a.document_id) FROM link_access a JOIN links l ON l.id=a.link_id WHERE l.customer_id=c.id AND l.status='active') docs,(SELECT group_concat(DISTINCT p.name) FROM links l JOIN link_packages lp ON lp.link_id=l.id JOIN packages p ON p.id=lp.package_id WHERE l.customer_id=c.id) packages,
      (SELECT MAX(COALESCE(l.expires_at,9e15)) FROM links l WHERE l.customer_id=c.id AND l.status='active') expires_at,(SELECT MAX(last_active_at) FROM links l WHERE l.customer_id=c.id) last_active FROM customers c ORDER BY c.created_at DESC,c.code DESC`).all()).results };
  },
  async 'customers.save'(c, a) {
    if (!c.data.id) { const r = await addCustomer(c, c.data); await adminLog(c, a, 'customer_added', r.name, { customer: r.id }).run(); return r; }
    const f = customerFields(c.data), x = id(c.data.id);
    await c.env.DB.batch([c.env.DB.prepare('UPDATE customers SET name=?,email=?,whatsapp=?,payment_status=?,notes=? WHERE id=?').bind(f.name, f.email, f.whatsapp, f.payment, f.notes, x), adminLog(c, a, 'customer_edited', f.name, { customer: x })]); return { id: x };
  },
  async 'customers.import'(c, a) {
    const rows = c.data.rows; if (!Array.isArray(rows) || rows.length > 10) throw bad('Import up to 10 customers at a time.');
    const errors: string[] = []; let n = 0;
    for (const [i, r] of rows.entries()) try { await addCustomer(c, r || {}); n++; } catch (e) { if (!(e instanceof HttpError)) throw e; errors.push(`Row ${i + 1}: ${e.message}`); }
    await adminLog(c, a, 'customers_imported', n + ' customer(s)').run(); return { added: n, errors };
  },
  async 'customers.status'(c, a) {
    const s = pick(c.data.status, ['active', 'suspended'] as const, 'Status'), x = id(c.data.id);
    await c.env.DB.batch([c.env.DB.prepare('UPDATE customers SET status=? WHERE id=?').bind(s, x), ...(s === 'suspended' ? [c.env.DB.prepare('DELETE FROM sessions WHERE link_id IN (SELECT id FROM links WHERE customer_id=?)').bind(x)] : []), adminLog(c, a, 'customer_' + s, '', { customer: x })]); return {};
  },
  async 'customers.delete'(c, a) { const x = id(c.data.id), r = await c.env.DB.prepare('SELECT name,code FROM customers WHERE id=?').bind(x).first(); await c.env.DB.batch([c.env.DB.prepare('DELETE FROM views WHERE customer_id=?').bind(x), c.env.DB.prepare('UPDATE activity SET customer_id=NULL WHERE customer_id=?').bind(x), c.env.DB.prepare('DELETE FROM customers WHERE id=?').bind(x), adminLog(c, a, 'customer_deleted', r ? r.code : '')]); return {}; },
  async 'payments.list'(c) { return { payments: (await c.env.DB.prepare('SELECT p.*,c.name customer,c.code,c.payment_status FROM payments p JOIN customers c ON c.id=p.customer_id ORDER BY p.paid_at DESC').all()).results }; },
  async 'payments.save'(c, a) {
    const d = c.data, x = id(d.customer), amount = int(d.amount, 1, 1e8, 'Amount');
    await c.env.DB.batch([c.env.DB.prepare('INSERT INTO payments SELECT ?,id,?,?,?,? FROM customers WHERE id=?').bind(newId(), amount, str(d.method, 60, 'Method'), str(d.note, 300, 'Note'), int(d.paidAt ?? c.now, 0, c.now + DAY, 'Date'), x),
      ...(d.status ? [c.env.DB.prepare('UPDATE customers SET payment_status=? WHERE id=?').bind(pick(d.status, ['unpaid', 'partial', 'paid', 'free'] as const, 'Payment status'), x)] : []), adminLog(c, a, 'payment_added', 'Rs. ' + amount, { customer: x })]); return {};
  },
  async 'payments.delete'(c, a) { const r = await c.env.DB.prepare('DELETE FROM payments WHERE id=? RETURNING amount,customer_id').bind(id(c.data.id)).first(); if (r) await adminLog(c, a, 'payment_deleted', 'Rs. ' + r.amount, { customer: r.customer_id }).run(); return {}; },

  /* ----- links and browsers ----- */
  async 'links.list'(c) { return { links: withState((await c.env.DB.prepare(LINKS + ' ORDER BY l.created_at DESC').all()).results, c.now) }; },
  async 'links.get'(c) {
    const l = await oneLink(c, id(c.data.id)), db = c.env.DB;
    const r = await db.batch([db.prepare('SELECT package_id x FROM link_packages WHERE link_id=?').bind(l.id), db.prepare('SELECT document_id x FROM link_documents WHERE link_id=?').bind(l.id), db.prepare('SELECT document_id x FROM link_excluded WHERE link_id=?').bind(l.id),
      db.prepare("SELECT d.id,d.status,d.browser,d.os,d.reference,d.created_at,d.activated_at,d.last_active_at,d.rekeyed_at,(SELECT COUNT(*) FROM sessions s WHERE s.device_id=d.id AND s.expires_at>?2 AND s.last_seen>?2-7200000) sessions FROM devices d WHERE d.link_id=?1 ORDER BY d.created_at DESC LIMIT 50").bind(l.id, c.now)]);
    const x = r.map(q => q.results.map(y => y.x)); return { link: l, packages: x[0], documents: x[1], excluded: x[2], devices: r[3].results };
  },
  async 'links.create'(c, a) {
    const f = linkFields(c), db = c.env.DB; let who = c.data.customer ? id(c.data.customer) : '';
    if (!ids(c.data.documents).length && !ids(c.data.packages).length) throw bad('Choose at least one document or package.');
    if (who) { if (!await db.prepare('SELECT 1 x FROM customers WHERE id=?').bind(who).first()) throw bad('Choose a customer.'); } else who = (await addCustomer(c, c.data.newCustomer || {})).id;
    const token = secret(), l = newId(), ref = shortCode(4) + '-' + shortCode(4), exp = f.fixed ?? (f.duration && f.from === 'creation' ? c.now + f.duration : null);
    await db.batch([db.prepare('INSERT INTO links(id,ref,customer_id,token_hash,token_enc,title,mode,max_devices,max_views,expires_from,duration,expires_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(l, ref, who, await sha(token), await seal(c.env, token), f.title, f.mode, f.devices, f.views, f.from, f.duration, exp, c.now), ...linkSets(c.env, l, c), adminLog(c, a, 'link_created', 'Link ' + ref, { customer: who, link: l })]);
    return { link: await oneLink(c, l), token };
  },
  async 'links.update'(c, a) {                                             // the customer's link stays the same
    const l = await oneLink(c, id(c.data.id)), f = linkFields(c), db = c.env.DB; let exp = l.expires_at;
    if (c.data.changeExpiry) exp = f.fixed ?? (f.duration == null ? null : f.from === 'activation' ? (l.first_activated_at ? l.first_activated_at + f.duration : null) : c.now + f.duration);
    await db.batch([db.prepare('UPDATE links SET title=?,mode=?,max_devices=?,max_views=?,expires_at=?' + (c.data.changeExpiry ? ',duration=?,expires_from=?' : '') + ' WHERE id=?').bind(f.title, f.mode, f.devices, f.views, exp, ...(c.data.changeExpiry ? [f.duration, f.from] : []), l.id), ...linkSets(c.env, l.id, c), adminLog(c, a, 'link_edited', 'Link ' + l.ref, { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id) };
  },
  async 'links.token'(c) {
    const r = await c.env.DB.prepare('SELECT token_enc FROM links WHERE id=?').bind(id(c.data.id)).first(), t = r && await open(c.env, r.token_enc);
    if (!t) throw new HttpError(410, 'token_lost', 'The original link cannot be read any more. Use Reissue link to make a new one.'); return { token: t, link: await oneLink(c, c.data.id) };
  },
  async 'links.reissue'(c, a) {
    const l = await oneLink(c, id(c.data.id)), token = secret(), keep = c.data.keepBrowsers === true, db = c.env.DB;
    await db.batch([db.prepare('UPDATE links SET token_hash=?,token_enc=? WHERE id=?').bind(await sha(token), await seal(c.env, token), l.id), ...(keep ? [] : [db.prepare("UPDATE devices SET status='removed',secret_hash=NULL WHERE link_id=?").bind(l.id), endSessions(c.env, l.id)]), adminLog(c, a, 'link_reissued', 'Link ' + l.ref, { customer: l.customer_id, link: l.id })]);
    return { link: await oneLink(c, l.id), token };
  },
  async 'links.status'(c, a) {
    const l = await oneLink(c, id(c.data.id)), s = pick(c.data.status, ['active', 'suspended', 'revoked'] as const, 'Status');
    await c.env.DB.batch([c.env.DB.prepare('UPDATE links SET status=? WHERE id=?').bind(s, l.id), ...(s === 'active' ? [] : [endSessions(c.env, l.id)]), adminLog(c, a, 'link_' + s, 'Link ' + l.ref, { customer: l.customer_id, link: l.id })]); return { link: await oneLink(c, l.id) };
  },
  async 'links.extend'(c, a) {
    const l = await oneLink(c, id(c.data.id)), exp = c.data.until === null ? null : c.data.until != null ? int(c.data.until, c.now, c.now + 50 * 366 * DAY, 'Expiry date') : Math.max(c.now, l.expires_at || c.now) + int(c.data.add, 6e4, 10 * 366 * DAY, 'Extra time');
    await c.env.DB.batch([c.env.DB.prepare('UPDATE links SET expires_at=?1,duration=CASE WHEN ?1 IS NULL THEN NULL ELSE duration END WHERE id=?2').bind(exp, l.id), adminLog(c, a, 'link_extended', exp ? 'Until ' + colombo(exp) : 'Lifetime', { customer: l.customer_id, link: l.id })]); return { link: await oneLink(c, l.id) };
  },
  async 'links.reset'(c, a) {
    const l = await oneLink(c, id(c.data.id));
    await c.env.DB.batch([c.env.DB.prepare("UPDATE devices SET status='removed',secret_hash=NULL WHERE link_id=? AND status<>'removed'").bind(l.id), endSessions(c.env, l.id), adminLog(c, a, 'browsers_reset', 'Link ' + l.ref, { customer: l.customer_id, link: l.id })]); return { link: await oneLink(c, l.id) };
  },
  async 'links.signout'(c, a) { const l = await oneLink(c, id(c.data.id)); await c.env.DB.batch([endSessions(c.env, l.id), adminLog(c, a, 'sessions_ended', 'Link ' + l.ref, { customer: l.customer_id, link: l.id })]); return {}; },
  async 'links.delete'(c, a) { const l = await oneLink(c, id(c.data.id)); await c.env.DB.batch([c.env.DB.prepare('DELETE FROM links WHERE id=?').bind(l.id), adminLog(c, a, 'link_deleted', 'Link ' + l.ref, { customer: l.customer_id })]); return {}; },
  async 'devices.list'(c) {
    return { devices: (await c.env.DB.prepare(`SELECT d.id,d.status,d.browser,d.os,d.reference,d.created_at,d.activated_at,d.last_active_at,l.id link_id,l.ref,l.title,cu.name customer,cu.code,(SELECT COUNT(*) FROM sessions s WHERE s.device_id=d.id AND s.expires_at>?1 AND s.last_seen>?1-7200000) sessions
      FROM devices d JOIN links l ON l.id=d.link_id JOIN customers cu ON cu.id=l.customer_id WHERE d.status<>'removed' ORDER BY d.status='pending' DESC,d.last_active_at DESC LIMIT 1000`).bind(c.now).all()).results };
  },
  async 'devices.approve'(c, a) {
    const d = await c.env.DB.prepare('SELECT id,link_id,browser,os,reference FROM devices WHERE id=?').bind(id(c.data.id)).first(); if (!d) throw new HttpError(404, 'not_found', 'This browser was not found.');
    const r = await c.env.DB.prepare("UPDATE devices SET status='active',activated_at=?1,last_active_at=?1 WHERE id=?2 AND status IN ('pending','rejected') AND (SELECT max_devices=0 OR (SELECT COUNT(*) FROM devices x WHERE x.link_id=l.id AND x.status='active')<l.max_devices FROM links l WHERE l.id=?3)").bind(c.now, d.id, d.link_id).run();
    if (r.meta.changes !== 1) throw new HttpError(409, 'full', 'This link already has its maximum number of browsers. Reset or remove one first.');
    const l = await oneLink(c, d.link_id); await c.env.DB.batch([markActivated(c.env, d.link_id, c.now), adminLog(c, a, 'browser_approved', `${d.browser} on ${d.os}, reference ${d.reference}`, { customer: l.customer_id, link: l.id })]); return {};
  },
  async 'devices.reject'(c, a) { const r = await c.env.DB.prepare("UPDATE devices SET status='rejected' WHERE id=? AND status='pending' RETURNING link_id,reference").bind(id(c.data.id)).first(); if (r) await adminLog(c, a, 'browser_rejected', 'Reference ' + r.reference, { link: r.link_id }).run(); return {}; },
  async 'devices.remove'(c, a) { const x = id(c.data.id), r = await c.env.DB.prepare("UPDATE devices SET status='removed',secret_hash=NULL WHERE id=? RETURNING link_id,browser,os").bind(x).first(); await c.env.DB.prepare('DELETE FROM sessions WHERE device_id=?').bind(x).run(); if (r) await adminLog(c, a, 'browser_removed', `${r.browser} on ${r.os}`, { link: r.link_id }).run(); return {}; },

  /* ----- activity ----- */
  async 'activity.list'(c) {
    const d = c.data, w = ['a.at>=? AND a.at<?'], v: unknown[] = [int(d.from ?? 0, 0, 1e14, 'Date'), int(d.to ?? 1e14, 0, 1e14, 'Date')];
    if (d.customer) { w.push('a.customer_id=?'); v.push(id(d.customer)); } if (d.link) { w.push('a.link_id=?'); v.push(id(d.link)); }
    if (d.group) w.push({ denied: "(a.type LIKE 'denied_%' OR a.type IN ('fast_reading','simultaneous','print_attempt','save_attempt'))", reading: "a.type IN ('open','session','activated','activation_requested','browser_restored')", admin: "a.actor<>'customer'" }[pick(d.group, ['denied', 'reading', 'admin'] as const)]);
    if (d.search) { w.push("instr(lower(a.detail||'|'||COALESCE(c.name,'')||'|'||COALESCE(c.code,'')||'|'||COALESCE(d.title,'')||'|'||COALESCE(l.ref,'')),lower(?))>0"); v.push(str(d.search, 80)); }
    if (d.before) { w.push('a.id<?'); v.push(int(d.before, 1, 1e15)); }
    return { rows: (await c.env.DB.prepare(`SELECT a.id,a.at,a.type,a.actor,a.detail,a.customer_id,c.name customer,c.code,d.title document,l.ref,v.browser,v.os FROM activity a LEFT JOIN customers c ON c.id=a.customer_id LEFT JOIN documents d ON d.id=a.document_id LEFT JOIN links l ON l.id=a.link_id LEFT JOIN devices v ON v.id=a.device_id WHERE ${w.join(' AND ')} ORDER BY a.id DESC LIMIT ${int(d.limit ?? 100, 1, 1000)}`).bind(...v).all()).results };
  },
  async 'views.list'(c) { return { views: (await c.env.DB.prepare('SELECT v.code,v.started_at,v.last_seen,v.seconds,v.last_page,d.title,dv.pages,x.browser,x.os FROM views v JOIN documents d ON d.id=v.document_id LEFT JOIN document_versions dv ON dv.id=d.version_id LEFT JOIN devices x ON x.id=v.device_id WHERE v.customer_id=? ORDER BY v.started_at DESC LIMIT 200').bind(id(c.data.customer)).all()).results }; },

  /* ----- settings, storage and backup ----- */
  async 'settings.save'(c, a) {
    const k = pick(c.data.key, ['general', 'security', 'watermark'] as const), d = c.data.value || {}; let v: unknown;
    if (k === 'watermark') v = watermark(d);
    else if (k === 'security') v = { perMinute: int(d.perMinute, 10, 600, 'Pages a minute'), perHour: int(d.perHour, 50, 20000, 'Pages an hour'), perDay: int(d.perDay, 100, 100000, 'Pages a day'), sessionHours: int(d.sessionHours, 1, 168, 'Session length'), adminHours: int(d.adminHours, 1, 168, 'Admin session length'), logDays: int(d.logDays, 7, 1095, 'Days to keep the log'), hideOnBlur: d.hideOnBlur === true, allowRestore: d.allowRestore === true };
    else v = { brand: str(d.brand, 40, 'Brand name', 1), whatsapp: phone(d.whatsapp), welcome: str(d.welcome, 600, 'Welcome message', 1), template: str(d.template, 2000, 'WhatsApp message', 1), duration: d.duration == null ? null : int(d.duration, 6e4, 50 * 366 * DAY, 'Access time'), devices: int(d.devices, 0, 20, 'Browser limit'), mode: pick(d.mode, ['auto', 'approval'] as const), expiresFrom: pick(d.expiresFrom, ['creation', 'activation'] as const) };
    if (k === 'general' && !(v as any).template.includes('{link}')) throw bad('The WhatsApp message must contain {link}.');
    await c.env.DB.batch([c.env.DB.prepare('INSERT INTO settings VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=?2').bind(k, JSON.stringify(v)), adminLog(c, a, 'settings_changed', k)]); forgetSettings(); return { settings: await settings(c.env, true) };
  },
  async 'strips.save'(c) {                                                 // Sinhala and Tamil names, drawn by the admin browser
    const w = int(c.data.w, 1, 3000), h = int(c.data.h, 1, 80), b = atob(str(c.data.data, 400000)); if (b.length !== w * h) throw bad('The name image is not valid.');
    await c.env.DB.prepare('INSERT OR REPLACE INTO strips VALUES(?,?,?,?)').bind(str(c.data.text, 120, 'Text', 1), w, h, btoa(b)).run(); return {};
  },
  async 'strips.missing'(c) { const t = c.data.texts; if (!Array.isArray(t) || t.length > 1000 || t.some(x => typeof x !== 'string')) throw bad('Damaged request.'); const have = new Set((await c.env.DB.prepare(`SELECT text FROM strips WHERE text ${IN}`).bind(JSON.stringify(t)).all()).results.map(r => r.text)); return { missing: t.filter(x => !have.has(x)) }; },
  async storage(c) {
    const r = await c.env.DB.batch([c.env.DB.prepare('SELECT COUNT(*) files,COALESCE(SUM(size),0) originals,COALESCE(SUM(image_bytes),0) images,COALESCE(SUM(pages),0) pages FROM document_versions WHERE ready=1'), c.env.DB.prepare("SELECT COALESCE(SUM(v.size+v.image_bytes),0) bytes,COUNT(*) n FROM document_versions v JOIN documents d ON d.id=v.document_id WHERE v.ready=1 AND d.version_id<>v.id"),
      c.env.DB.prepare("SELECT COUNT(*) n FROM document_versions WHERE ready=0"), c.env.DB.prepare('SELECT month,pages,bytes FROM usage ORDER BY month DESC LIMIT 12'), c.env.DB.prepare('SELECT d.title,v.size,v.image_bytes,v.pages FROM documents d JOIN document_versions v ON v.document_id=d.id AND v.ready=1 ORDER BY v.size+v.image_bytes DESC LIMIT 10')]);
    return { total: r[0].results[0], old: r[1].results[0], unfinished: r[2].results[0].n, usage: r[3].results, largest: r[4].results };
  },
  /* Connects the owner's Google Drive script. The key is stored encrypted. */
  async 'drive.connect'(c, a) {
    const url = str(c.data.url, 400, 'Web app address', 1), key = str(c.data.key, 200, 'Connection key', 20); if (!SCRIPT_URL.test(url)) throw bad('The address must start with https://script.google.com/macros/s/ and end with /exec');
    const r = await driveJson(c.env, { op: 'info' }, undefined, { url, key }); await saveDriveLink(c.env, { url, key }); await adminLog(c, a, 'drive_connected').run(); return { used: r.used, limit: r.limit };
  },
  async 'drive.info'(c) { if (mode(c.env) !== 'drive' || !await driveLink(c.env)) return { connected: false }; const r = await driveJson(c.env, { op: 'info' }); return { connected: true, used: r.used, limit: r.limit, waiting: (await c.env.DB.prepare('SELECT COUNT(*) n FROM drive_files WHERE gone=1').first())!.n }; },
  async 'storage.clean'(c, a) { const n = await clean(c.env, c.now, c.data.cursor); if (!n.cursor) await adminLog(c, a, 'storage_cleaned').run(); return n; },
  async 'backup.tables'(c, a) { await confirmPassword(c, a); await adminLog(c, a, 'backup_made').run(); return { tables: BACKUP_TABLES, version: 1 }; },
  async 'backup.read'(c) { const t = pick(c.data.table, BACKUP_TABLES, 'Table'); return { rows: (await c.env.DB.prepare(`SELECT * FROM "${t}" LIMIT ? OFFSET ?`).bind(t === 'thumbs' ? 40 : 500, int(c.data.offset, 0, 1e9)).all()).results }; },
  async 'backup.clear'(c, a) {
    await confirmPassword(c, a);
    await c.env.DB.batch([...[...BACKUP_TABLES].reverse().map(t => c.env.DB.prepare(`DELETE FROM "${t}"`)), adminLog(c, a, 'restore_started')]); forgetSettings(); return {};
  },
  async 'backup.write'(c) {
    const t = pick(c.data.table, BACKUP_TABLES, 'Table'), rows = c.data.rows; if (!Array.isArray(rows) || rows.length > 100) throw bad('The backup file is not valid.');
    const cols = new Set((await c.env.DB.prepare(`SELECT name FROM pragma_table_info('${t}')`).all()).results.map(r => r.name)); if (!rows.length) return {};
    const k = Object.keys(rows[0] || {}); if (!k.length || rows.some(r => !r || Object.keys(r).length !== k.length || k.some(x => !cols.has(x) || !Object.hasOwn(r, x) || (r[x] !== null && typeof r[x] !== 'string' && typeof r[x] !== 'number')))) throw bad('The backup file is not valid.');
    await c.env.DB.prepare(`INSERT OR REPLACE INTO "${t}"(${k.map(x => `"${x}"`).join(',')}) SELECT ${k.map(x => `json_extract(value,'$.${x}')`).join(',')} FROM json_each(?)`).bind(JSON.stringify(rows)).run(); forgetSettings(); return {};
  },
};

/* Removes files that no document uses, such as uploads that were abandoned more than a day ago. */
export async function clean(env: Env, now: number, cursor?: string): Promise<{ removed: number; cursor?: string }> {
  if (!cursor) {
    const old = (await env.DB.prepare('SELECT * FROM document_versions WHERE ready=0 AND created_at<? LIMIT 8').bind(now - DAY).all()).results;
    await forgetFiles(env, old);
    for (const v of old) await env.DB.batch([env.DB.prepare('DELETE FROM document_versions WHERE id=?').bind(v.id), env.DB.prepare("DELETE FROM documents WHERE id=? AND status='uploading'").bind(v.document_id)]);
  }
  return orphans(env, cursor);
}
