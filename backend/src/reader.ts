/* Everything a customer's browser can ask for. Each call checks the link, the browser and the document again. */
import { HttpError, bad, checkSignature, describeBrowser, id, ids, int, limit, log, logDenied, logStmt, newId, pick, publicKey, secret, settings, sha, shortCode, type Call } from './core.ts';
import { isPlain, type Strips } from './stamp.ts';
import { CAN_READ } from './schema.ts';
import { markedPage, mode } from './store.ts';
import type { Env } from './types.ts';

const HOUR = 36e5, IDLE = 30 * 6e4;

/* Why a link cannot be used right now, or null. */
function blocked(l: any, now: number): string | null {
  if (l.status === 'revoked') return 'revoked';
  if (l.status === 'suspended' || l.customer_status === 'suspended') return 'suspended';
  if (l.expires_at && l.expires_at <= now) return 'expired';
  return null;
}
const LINK = `SELECT l.*, c.status customer_status, c.name customer_name, c.code customer_code, c.whatsapp, c.email FROM links l JOIN customers c ON c.id=l.customer_id`;

async function linkByToken(c: Call): Promise<any> {
  const token = c.data.token;
  await limit(c.env, 'link:' + c.net, 600, 10 * 6e4, c.now);
  const l = typeof token === 'string' && /^[\w-]{43}$/.test(token) ? await c.env.DB.prepare(LINK + ' WHERE l.token_hash=?').bind(await sha(token)).first() : null;
  if (!l) { await logDenied(c, { type: 'denied_invalid' }); throw new HttpError(404, 'invalid'); }
  return l;
}
const usedSlots = (env: Env, link: string) => env.DB.prepare("SELECT COUNT(*) n FROM devices WHERE link_id=? AND status='active'").bind(link).first<{ n: number }>();

/* Read only. Opening the link, or a preview robot fetching it, never activates anything. */
export async function welcome(c: Call) {
  const l = await linkByToken(c), why = blocked(l, c.now);
  if (why) { await logDenied(c, { type: 'denied_' + why, customer: l.customer_id, link: l.id }); throw new HttpError(403, why); }
  if (l.max_devices && (await usedSlots(c.env, l.id))!.n >= l.max_devices) {
    await logDenied(c, { type: 'denied_device', customer: l.customer_id, link: l.id, detail: Object.values(describeBrowser(c.req.headers.get('user-agent') || '')).join(' on ') });
    throw new HttpError(403, 'other_browser', '', { ref: l.ref, restore: (await settings(c.env)).security.allowRestore });
  }
  const n = await c.env.DB.prepare('SELECT COUNT(*) n FROM link_access WHERE link_id=?').bind(l.id).first<{ n: number }>(), g = (await settings(c.env)).general;
  return { title: l.title, count: n!.n, expiresAt: l.expires_at, duration: l.expires_at ? null : l.duration, mode: l.mode, maxDevices: l.max_devices, brand: g.brand, notice: g.welcome };
}

const markActivated = (env: Env, link: string, now: number) => env.DB.prepare("UPDATE links SET first_activated_at=COALESCE(first_activated_at,?1), last_active_at=?1, expires_at=CASE WHEN expires_from='activation' AND expires_at IS NULL AND duration IS NOT NULL THEN ?1+duration ELSE expires_at END WHERE id=?2").bind(now, link);

export async function activate(c: Call) {
  const l = await linkByToken(c), pub = publicKey(c.data.key);
  await checkSignature(c, pub);                                          // proves this browser really holds the key
  await limit(c.env, 'act:' + l.id + c.net, 8, HOUR, c.now);
  const why = blocked(l, c.now); if (why) throw new HttpError(403, why);
  const b = describeBrowser(c.req.headers.get('user-agent') || ''), dev = newId(), sec = secret(), reference = shortCode(3) + '-' + shortCode(3), pending = l.mode === 'approval';
  /* One statement decides and registers. SQLite runs writes one at a time, so two browsers cannot both take the last place. */
  const r = await c.env.DB.prepare(`INSERT INTO devices(id,link_id,pubkey,secret_hash,status,browser,os,reference,created_at,activated_at,last_active_at)
    SELECT ?1,l.id,?2,?3,?4,?5,?6,?7,?8,?9,?8 FROM links l WHERE l.id=?10 AND l.status='active' AND l.token_hash=?11 AND (l.expires_at IS NULL OR l.expires_at>?8)
    AND (l.max_devices=0 OR (SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='active')<l.max_devices)
    AND (?4='active' OR (SELECT COUNT(*) FROM devices d WHERE d.link_id=l.id AND d.status='pending')<5)`)
    .bind(dev, pub, await sha(sec), pending ? 'pending' : 'active', b.browser, b.os, reference, c.now, pending ? null : c.now, l.id, l.token_hash).run();
  if (r.meta.changes !== 1) { await logDenied(c, { type: 'denied_device', customer: l.customer_id, link: l.id, detail: b.browser + ' on ' + b.os }); throw new HttpError(403, 'other_browser', '', { ref: l.ref, restore: false }); }
  const code = secret();
  await c.env.DB.batch([
    ...(pending ? [] : [markActivated(c.env, l.id, c.now)]),
    c.env.DB.prepare("INSERT INTO codes VALUES(?,?,'bind',?)").bind(await sha(code), dev, c.now + 12e4),
    logStmt(c.env, c.now, { type: pending ? 'activation_requested' : 'activated', customer: l.customer_id, link: l.id, device: dev, detail: `${b.browser} on ${b.os}, reference ${reference}` }),
  ]);
  return { device: dev, ref: l.ref, state: pending ? 'pending' : 'active', reference, bind: code };
}
export { markActivated };

/* The registered browser proves itself with its key and gets a short session. */
export async function startSession(c: Call) {
  await limit(c.env, 'ses:' + c.net, 1200, 10 * 6e4, c.now);
  const d = await c.env.DB.prepare(`SELECT d.*, l.status link_status, l.expires_at, l.customer_id, cu.status customer_status FROM devices d JOIN links l ON l.id=d.link_id JOIN customers cu ON cu.id=l.customer_id WHERE d.id=?`).bind(id(c.data.device)).first();
  if (!d) throw new HttpError(403, 'removed');
  await checkSignature(c, d.pubkey);
  if (d.status === 'removed') throw new HttpError(403, 'removed');
  if (d.status === 'rejected') throw new HttpError(403, 'rejected');
  const why = blocked({ status: d.link_status, customer_status: d.customer_status, expires_at: d.expires_at }, c.now);
  if (why) { await logDenied(c, { type: 'denied_' + why, customer: d.customer_id, link: d.link_id, device: d.id }); throw new HttpError(403, why); }
  if (d.status === 'pending') throw new HttpError(403, 'pending', '', { reference: d.reference });
  const s = secret(), until = Math.min(c.now + (await settings(c.env)).security.sessionHours * HOUR, d.expires_at || Infinity);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM sessions WHERE device_id=? AND (expires_at<? OR last_seen<?)').bind(d.id, c.now, c.now - 2 * HOUR),
    c.env.DB.prepare('INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?)').bind(await sha(s), d.id, d.link_id, c.net, c.req.headers.get('cf-ipcountry') || '', c.now, c.now, until),
    c.env.DB.prepare('UPDATE devices SET last_active_at=? WHERE id=?').bind(c.now, d.id),
    logStmt(c.env, c.now, { type: 'session', customer: d.customer_id, link: d.link_id, device: d.id }),
  ]);
  return { session: s, expiresAt: until };
}

/* Runs before every protected call. */
async function guard(c: Call): Promise<any> {
  if (typeof c.auth.i !== 'string') throw new HttpError(401, 'session');
  const s = await c.env.DB.prepare(`SELECT s.id_hash, s.expires_at session_expires, s.last_seen, d.id device_id, d.pubkey, d.status device_status, l.*, cu.status customer_status, cu.name customer_name, cu.code customer_code, cu.whatsapp, cu.email
    FROM sessions s JOIN devices d ON d.id=s.device_id JOIN links l ON l.id=s.link_id JOIN customers cu ON cu.id=l.customer_id WHERE s.id_hash=?`).bind(await sha(c.auth.i)).first();
  if (!s) throw new HttpError(401, 'session');
  await checkSignature(c, s.pubkey);
  if (s.device_status !== 'active') throw new HttpError(403, 'removed');
  const why = blocked(s, c.now); if (why) throw new HttpError(403, why);
  if (s.session_expires <= c.now || s.last_seen < c.now - 2 * HOUR) throw new HttpError(401, 'session');
  return s;
}
async function assigned(c: Call, link: string, doc: string) {
  if (!await c.env.DB.prepare('SELECT 1 x WHERE ' + CAN_READ('?1', '?2')).bind(link, doc).first()) throw new HttpError(404, 'not_found', 'This document is not available.');
}

export async function library(c: Call) {
  const l = await guard(c), db = c.env.DB;
  const [docs, cats, marks, pkgs] = await db.batch([
    db.prepare(`SELECT d.id,d.title,d.description,d.category_id category,v.pages,d.updated_at updated,p.last_page lastPage,p.max_page maxPage,p.favourite,p.opened_at openedAt,(SELECT COUNT(*) FROM views w WHERE w.link_id=?1 AND w.document_id=d.id) views
      FROM link_access a JOIN documents d ON d.id=a.document_id JOIN document_versions v ON v.id=d.version_id LEFT JOIN progress p ON p.document_id=d.id AND p.customer_id=?2 WHERE a.link_id=?1 ORDER BY d.title COLLATE NOCASE`).bind(l.id, l.customer_id),
    db.prepare('SELECT id,parent_id parent,name,sort FROM categories ORDER BY sort,name'),
    db.prepare('SELECT b.document_id doc,b.page FROM bookmarks b JOIN link_access a ON a.document_id=b.document_id AND a.link_id=?1 WHERE b.customer_id=?2 ORDER BY b.page').bind(l.id, l.customer_id),
    db.prepare(`SELECT p.id,p.name,(SELECT json_group_array(pd.document_id) FROM package_documents pd JOIN link_access a ON a.document_id=pd.document_id AND a.link_id=?1 WHERE pd.package_id=p.id) docs FROM link_packages lp JOIN packages p ON p.id=lp.package_id WHERE lp.link_id=?1 AND p.status='active' AND (p.expires_at IS NULL OR p.expires_at>?2)`).bind(l.id, c.now),
  ]);
  const used = new Set(docs.results.map(d => d.category)), all = new Map(cats.results.map(x => [x.id, x]));
  for (const u of [...used]) for (let x = all.get(u); x && x.parent && !used.has(x.parent); x = all.get(x.parent)) used.add(x.parent);
  const g = await settings(c.env);
  return { name: l.customer_name, code: l.customer_code, title: l.title, ref: l.ref, expiresAt: l.expires_at, maxViews: l.max_views, contact: g.general.whatsapp, hideOnBlur: g.security.hideOnBlur, files: mode(c.env),
    docs: docs.results, categories: cats.results.filter(x => used.has(x.id)), bookmarks: marks.results, packages: pkgs.results.map(p => ({ ...p, docs: JSON.parse(p.docs) })) };
}

/* A view is one opening of a document. Coming back within 30 minutes continues the same view. */
export async function openDoc(c: Call) {
  const l = await guard(c), doc = id(c.data.doc), db = c.env.DB;
  await assigned(c, l.id, doc);
  let v = await db.prepare('SELECT id,code FROM views WHERE link_id=? AND document_id=? AND device_id=? AND last_seen>? ORDER BY last_seen DESC LIMIT 1').bind(l.id, doc, l.device_id, c.now - IDLE).first();
  if (!v) {
    v = { id: newId(), code: shortCode(4) + '-' + shortCode(4) };
    const r = await db.prepare('INSERT INTO views(id,code,link_id,customer_id,device_id,document_id,started_at,last_seen) SELECT ?1,?2,?3,?4,?5,?6,?7,?7 WHERE ?8=0 OR (SELECT COUNT(*) FROM views WHERE link_id=?3 AND document_id=?6)<?8').bind(v.id, v.code, l.id, l.customer_id, l.device_id, doc, c.now, l.max_views).run();
    if (r.meta.changes !== 1) { await logDenied(c, { type: 'denied_views', customer: l.customer_id, link: l.id, document: doc, device: l.device_id }); throw new HttpError(403, 'views', 'You have used all the views for this document.'); }
    await log(c, { type: 'open', customer: l.customer_id, link: l.id, document: doc, device: l.device_id, detail: 'Access ' + v.code });
  } else await db.prepare('UPDATE views SET last_seen=? WHERE id=?').bind(c.now, v.id).run();
  await db.batch([
    db.prepare('INSERT INTO progress(customer_id,document_id,opened_at) VALUES(?1,?2,?3) ON CONFLICT DO UPDATE SET opened_at=?3').bind(l.customer_id, doc, c.now),
    db.prepare('UPDATE links SET last_active_at=? WHERE id=?').bind(c.now, l.id),
  ]);
  const pages = await db.prepare('SELECT p.w,p.h FROM documents d JOIN document_pages p ON p.version_id=d.version_id WHERE d.id=? ORDER BY p.n').bind(doc).all();
  const pr = await db.prepare('SELECT last_page,favourite FROM progress WHERE customer_id=? AND document_id=?').bind(l.customer_id, doc).first();
  return { view: v.id, pages: pages.results.map(p => [p.w, p.h]), lastPage: pr!.last_page || 1 };
}

export async function getStrips(env: Env, texts: string[]): Promise<Strips> {
  const out: Strips = new Map();
  for (const t of new Set(texts.filter(t => t && !isPlain(t)))) {
    const r = await env.DB.prepare('SELECT w,h,data FROM strips WHERE text=?').bind(t).first();
    if (r) out.set(t, { width: r.w, height: r.h, b64: r.data, data: env.FILES ? Uint8Array.from(atob(r.data), ch => ch.charCodeAt(0)) : new Uint8Array(0) });
  }
  return out;
}
export const colombo = (t: number) => new Date(t + 19800000).toISOString().slice(0, 16).replace('T', ' ');
export async function page(c: Call) {
  const l = await guard(c), db = c.env.DB, n = int(c.data.n, 1, 5000, 'Page'), view = id(c.data.view);
  /* The view must belong to this browser and link, still be open, and the document must still be assigned. */
  const p = await db.prepare(`SELECT v.code,v.started_at,v.document_id,d.version_id,p.bytes FROM views v JOIN documents d ON d.id=v.document_id JOIN document_pages p ON p.version_id=d.version_id AND p.n=?1
    WHERE v.id=?2 AND v.device_id=?3 AND v.link_id=?4 AND v.last_seen>?5 AND ${CAN_READ('v.link_id', 'v.document_id')}`).bind(n, view, l.device_id, l.id, c.now - IDLE).first();
  if (!p) throw new HttpError(403, 'view_closed', 'Open the document again to continue reading.');
  const set = await settings(c.env), S = set.security, m = Math.floor(c.now / 6e4), h = Math.floor(c.now / HOUR), day = Math.floor((c.now + 19800000) / 864e5);
  const q = await db.prepare(`INSERT INTO page_rate VALUES(?1,?2,1,?3,1,?4,1) ON CONFLICT(device_id) DO UPDATE SET mn=CASE WHEN m=?2 THEN mn+1 ELSE 1 END,m=?2,hn=CASE WHEN h=?3 THEN hn+1 ELSE 1 END,h=?3,dn=CASE WHEN d=?4 THEN dn+1 ELSE 1 END,d=?4 RETURNING mn,hn,dn`).bind(l.device_id, m, h, day).first();
  if (q!.mn > S.perMinute || q!.hn > S.perHour || q!.dn > S.perDay) {
    const slow = q!.hn > S.perHour || q!.dn > S.perDay;
    await logDenied(c, { type: 'fast_reading', customer: l.customer_id, link: l.id, document: p.document_id, device: l.device_id, detail: `${q!.mn} pages this minute, ${q!.hn} this hour, ${q!.dn} today` });
    throw new HttpError(429, 'pages', slow ? 'You have opened a very large number of pages. Please take a break and try again later.' : 'Please wait a moment.', { retry: slow ? HOUR - (c.now % HOUR) : 6e4 - (c.now % 6e4) + 500 });
  }
  const w = set.watermark, out = await markedPage(c.env, p.version_id, n, w, { name: l.customer_name, code: l.customer_code, phone: l.whatsapp, email: l.email, accessId: p.code, date: colombo(p.started_at) }, await getStrips(c.env, [l.customer_name, w.brand, w.note]));
  c.ctx.waitUntil(db.prepare('INSERT INTO usage VALUES(?1,1,?2) ON CONFLICT(month) DO UPDATE SET pages=pages+1,bytes=bytes+?2').bind(colombo(c.now).slice(0, 7), Math.round(p.bytes * 1.2)).run());   // the watermark adds about a fifth
  return out;
}

export async function thumb(c: Call) {
  const l = await guard(c), doc = id(c.data.doc);
  await assigned(c, l.id, doc);
  await limit(c.env, 'th:' + l.device_id, 1500, HOUR, c.now);
  const d = await c.env.DB.prepare('SELECT version_id FROM documents WHERE id=?').bind(doc).first(), set = await settings(c.env), w = { ...set.watermark, size: 2.2, density: 4, center: false, footer: false, showNote: false, showAccessId: false, showDate: false };
  return markedPage(c.env, d!.version_id, 0, w, { name: l.customer_name, code: l.customer_code, phone: '', email: '', accessId: '', date: '' }, await getStrips(c.env, [l.customer_name, w.brand]));
}
/* Drive mode: small covers, too small to read and marked with the brand, for many documents in one answer. */
export async function thumbs(c: Call) {
  const l = await guard(c), list = ids(c.data.docs, 60); if (mode(c.env) !== 'drive') throw new HttpError(404, 'not_found');
  const r = await c.env.DB.prepare('SELECT d.id,t.data FROM link_access a JOIN documents d ON d.id=a.document_id JOIN thumbs t ON t.version_id=d.version_id WHERE a.link_id=? AND d.id IN (SELECT value FROM json_each(?))').bind(l.id, JSON.stringify(list)).all();
  return { covers: r.results };
}

/* Sent every 30 seconds while reading. It saves progress, and it is how an open reader learns that access has ended. */
export async function beat(c: Call) {
  const l = await guard(c), db = c.env.DB, view = id(c.data.view), n = int(c.data.page, 1, 5000, 'Page'), max = int(c.data.max, 1, 5000, 'Page');
  const v = await db.prepare(`SELECT v.document_id,v.last_seen,dv.pages FROM views v JOIN documents d ON d.id=v.document_id JOIN document_versions dv ON dv.id=d.version_id WHERE v.id=? AND v.device_id=? AND v.link_id=? AND ${CAN_READ('v.link_id', 'v.document_id')}`).bind(view, l.device_id, l.id).first();
  if (!v) throw new HttpError(403, 'view_closed', 'This document is no longer available.');
  const sec = Math.max(0, Math.min(int(c.data.seconds, 0, 86400, 'Time'), 120, Math.ceil((c.now - v.last_seen) / 1000) + 5));
  await db.batch([
    db.prepare('UPDATE views SET last_seen=?,seconds=seconds+?,last_page=? WHERE id=?').bind(c.now, sec, Math.min(n, v.pages), view),
    db.prepare('UPDATE progress SET last_page=?,max_page=MAX(max_page,?),seconds=seconds+? WHERE customer_id=? AND document_id=?').bind(Math.min(n, v.pages), Math.min(max, v.pages), sec, l.customer_id, v.document_id),
    db.prepare('UPDATE sessions SET last_seen=?,net=? WHERE id_hash=?').bind(c.now, c.net, l.id_hash),
    db.prepare('UPDATE devices SET last_active_at=? WHERE id=?').bind(c.now, l.device_id),
  ]);
  const nets = await db.prepare('SELECT COUNT(DISTINCT net) n FROM sessions WHERE link_id=? AND last_seen>?').bind(l.id, c.now - 9e4).first<{ n: number }>();
  if (nets!.n > 1 && !await db.prepare("SELECT 1 x FROM activity WHERE type='simultaneous' AND link_id=? AND at>?").bind(l.id, c.now - HOUR).first())
    await log(c, { type: 'simultaneous', customer: l.customer_id, link: l.id, device: l.device_id, detail: `${nets!.n} networks reading at the same time` });
  return { ok: true };
}

/* A light check between two beats, so an open reader closes soon after access ends. */
export async function ping(c: Call) { await guard(c); return { ok: true }; }

export async function mark(c: Call) {
  const l = await guard(c), doc = id(c.data.doc), db = c.env.DB;
  await assigned(c, l.id, doc);
  if (c.data.page == null) await db.prepare('INSERT INTO progress(customer_id,document_id,favourite) VALUES(?1,?2,?3) ON CONFLICT DO UPDATE SET favourite=?3').bind(l.customer_id, doc, c.data.on ? 1 : 0).run();
  else {
    const n = int(c.data.page, 1, 5000, 'Page');
    if (c.data.on) await db.prepare('INSERT OR IGNORE INTO bookmarks SELECT ?1,?2,?3,?4 WHERE (SELECT COUNT(*) FROM bookmarks WHERE customer_id=?1)<2000').bind(l.customer_id, doc, n, c.now).run();
    else await db.prepare('DELETE FROM bookmarks WHERE customer_id=? AND document_id=? AND page=?').bind(l.customer_id, doc, n).run();
  }
  return { ok: true };
}
export async function report(c: Call) {
  const l = await guard(c);
  await logDenied(c, { type: pick(c.data.type, ['print_attempt', 'save_attempt'] as const), customer: l.customer_id, link: l.id, device: l.device_id, document: c.data.doc ? id(c.data.doc) : null });
  return { ok: true };
}

/* ---------- Safari support ----------
   Safari deletes a site's stored keys after 7 days of use without a visit. These two short
   redirects keep a first-party HttpOnly cookie on the backend, so the same browser can get a new key. */
const go = (env: Env, hash: string, cookie?: string) => new Response(null, { status: 302, headers: { location: env.SITE_URL.replace(/\/+$/, '') + '/view/#' + hash, ...(cookie ? { 'set-cookie': cookie } : {}) } });
export async function bind(req: Request, env: Env, now: number): Promise<Response> {
  const code = new URL(req.url).searchParams.get('c') || '', back = 'ready';
  if (!/^[\w-]{43}$/.test(code)) return go(env, back);
  const r = await env.DB.prepare("DELETE FROM codes WHERE code_hash=? AND purpose='bind' AND expires_at>? RETURNING device_id").bind(await sha(code), now).first();
  if (!r) return go(env, back);
  const sec = secret(), d = await env.DB.prepare('UPDATE devices SET secret_hash=? WHERE id=? RETURNING link_id').bind(await sha(sec), r.device_id).first();
  const l = await env.DB.prepare('SELECT ref FROM links WHERE id=?').bind(d!.link_id).first();
  return go(env, back, `__Host-aura_${l!.ref.replace('-', '')}=${sec}; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=Lax`);
}
export async function restore(req: Request, env: Env, now: number): Promise<Response> {
  const ref = new URL(req.url).searchParams.get('r') || '';
  if (!/^[2-9A-Z]{4}-[2-9A-Z]{4}$/.test(ref)) return go(env, 'norestore');
  const m = (req.headers.get('cookie') || '').match(new RegExp('__Host-aura_' + ref.replace('-', '') + '=([\\w-]{43})'));
  if (!m || !(await settings(env)).security.allowRestore) return go(env, 'norestore');
  const b = describeBrowser(req.headers.get('user-agent') || '');
  const d = await env.DB.prepare("SELECT d.id FROM devices d JOIN links l ON l.id=d.link_id WHERE l.ref=? AND d.secret_hash=? AND d.status='active' AND d.browser=? AND d.os=? AND COALESCE(d.rekeyed_at,0)<?").bind(ref, await sha(m[1]), b.browser, b.os, now - 3 * 864e5).first();
  if (!d) return go(env, 'norestore');
  const code = secret();
  await env.DB.prepare("INSERT INTO codes VALUES(?,?,'rekey',?)").bind(await sha(code), d.id, now + 12e4).run();
  return go(env, 'restore=' + code);
}
export async function rekey(c: Call) {
  const pub = publicKey(c.data.key); await checkSignature(c, pub);
  await limit(c.env, 'rekey:' + c.net, 10, HOUR, c.now);
  if (typeof c.data.code !== 'string') throw bad('Damaged request.');
  const r = await c.env.DB.prepare("DELETE FROM codes WHERE code_hash=? AND purpose='rekey' AND expires_at>? RETURNING device_id").bind(await sha(c.data.code), c.now).first();
  if (!r) throw new HttpError(403, 'invalid');
  /* The old key stops working, so this moves the registration. It never adds a second browser. */
  const d = await c.env.DB.prepare("UPDATE devices SET pubkey=?,rekeyed_at=? WHERE id=? AND status='active' RETURNING id,link_id").bind(pub, c.now, r.device_id).first();
  if (!d) throw new HttpError(403, 'removed');
  const l = await c.env.DB.prepare('SELECT ref,customer_id FROM links WHERE id=?').bind(d.link_id).first();
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM sessions WHERE device_id=?').bind(d.id), logStmt(c.env, c.now, { type: 'browser_restored', customer: l!.customer_id, link: d.link_id, device: d.id })]);
  return { device: d.id, ref: l!.ref, state: 'active' };
}
