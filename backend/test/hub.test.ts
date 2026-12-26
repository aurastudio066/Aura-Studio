import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.ts';
import { decode } from '../src/jpeg.ts';
import { ANDROID, Browser, DRIVE, IPHONE, SALT, SECRET, SITE, admin, google, linkData, makeEnv, pageJpeg, pw, upload } from './client.ts';

const ok = (r: any, m = '') => { assert.equal(r.status, 200, m + ' ' + JSON.stringify(r).slice(0, 300)); return r; };
const no = (r: any, status: number, error: string) => { assert.equal(r.error, error, JSON.stringify(r).slice(0, 300)); assert.equal(r.status, status); return r; };
const files = () => DRIVE ? google!.count() : env.FILES!.count();
const env = makeEnv(), sql = (s: string, ...v: any[]) => env.DB.raw.prepare(s).run(...v);
const a = await admin(env);
const docs: string[] = [];
const link = async (o: any) => ok(await a.call('/admin/links.create', linkData(o)));
const fresh = (ua = ANDROID, ip = [112, ...crypto.getRandomValues(new Uint8Array(3))].join('.')) => new Browser(env, ua, ip).init();
const readable = async (b: Browser, doc: string) => { const o = await b.call('/v1/open', { doc }); if (o.status !== 200) return o; return { o, img: await b.call('/v1/page', { view: o.view, n: 1 }) }; };

test('Upload 35 documents, with duplicate detection, retry and file checks', async () => {
  for (let i = 1; i <= 35; i++) docs.push(ok(await upload(a, `Chemistry Model Paper ${String(i).padStart(2, '0')}`)).document);
  const l = ok(await a.call('/admin/documents.list')); assert.equal(l.documents.length, 35); assert.ok(l.documents.every((d: any) => d.pages === 2 && d.status === 'active'));
  const again = { title: 'Copy', filename: 'c.pdf', size: 3000, pages: 1, publish: 'active', sha256: (env.DB.raw.prepare('SELECT sha256 FROM document_versions LIMIT 1').get() as any).sha256 };
  no(await a.call('/admin/upload.begin', again), 409, 'duplicate');
  const b = ok(await a.call('/admin/upload.begin', { ...again, allowDuplicate: true }));
  no(await a.call('/admin/upload.part', { version: b.version, part: 1 }, new Uint8Array(DRIVE ? 4000 : 3000).fill(65)), 400, 'bad_request');              // not a PDF
  no(await a.call('/admin/upload.page', { version: b.version, n: 1 }, new Uint8Array(3000)), 400, 'bad_request');               // not an image
  no(await a.call('/admin/upload.finish', { version: b.version }), 409, 'incomplete');                                          // can be retried
  assert.equal(ok(await a.call('/admin/documents.list')).documents.length, 35);
  ok(await a.call('/admin/upload.cancel', { version: b.version }));
});
test('A large PDF (20 MB) is stored in parts and comes back byte for byte', async () => {
  const u = ok(await upload(a, 'Large', 1, {}, 20 * 1024 * 1024 + 77)), r = await a.raw('/admin/documents.original', { version: u.version });
  if (DRIVE) { const { parts } = await r.json() as any, out: Buffer[] = []; assert.equal(parts, 27); for (let part = 1; part <= parts; part++) out.push(Buffer.from(await a.call('/admin/documents.original', { version: u.version, part }))); assert.ok(Buffer.concat(out).equals(Buffer.from(u.pdf))); }
  else assert.deepEqual(new Uint8Array(await r.arrayBuffer()), u.pdf); ok(await a.call('/admin/documents.delete', { ids: [u.document] }));
});
test('One private link opens all 35 documents, without any login', async () => {
  const p = ok(await a.call('/admin/packages.save', { name: 'Complete pack', documents: docs, description: '' })), l = await link({ packages: [p.id] }), c = await fresh();
  const w = ok(await c.call('/v1/welcome', { token: l.token })); assert.equal(w.count, 35); assert.equal(w.customer, undefined); assert.ok(!JSON.stringify(w).includes('Kasun'));
  ok(await c.enter(l.token)); const lib = ok(await c.call('/v1/library')); assert.equal(lib.docs.length, 35);
  const { img } = await readable(c, docs[34]); assert.equal(decode(img).width, 420);
  ok(await c.session()); ok(await c.call('/v1/library'));                                                                       // the registered browser comes back
});
test('Another customer sees only their 5 documents, and cannot reach the others', async () => {
  const l = await link({ documents: docs.slice(0, 5) }), c = await fresh(); ok(await c.enter(l.token));
  assert.deepEqual(ok(await c.call('/v1/library')).docs.map((d: any) => d.id).sort(), docs.slice(0, 5).sort());
  if (DRIVE) assert.deepEqual(ok(await c.call('/v1/thumbs', { docs: [docs[0], docs[20]] })).covers.map((x: any) => x.id), [docs[0]]);
  for (const p of ['open', 'thumb', 'mark']) no(await c.call('/v1/' + p, { doc: docs[20], on: true }), 404, 'not_found');
});
test('A second browser with the same link is refused, and learns nothing', async () => {
  const l = await link({ documents: docs.slice(0, 2) }), c1 = await fresh(), c2 = await fresh(IPHONE); ok(await c1.enter(l.token));
  const r = no(await c2.call('/v1/welcome', { token: l.token }), 403, 'other_browser'); assert.equal(r.title, undefined); assert.equal(r.count, undefined);
  no(await c2.activate(l.token), 403, 'other_browser');
  no(await c2.call('/v1/library'), 401, 'session');
});
test('Twenty browsers activate at the same moment: exactly one wins', async () => {
  const l = await link({ documents: [docs[0]] }), bs = await Promise.all(Array.from({ length: 20 }, () => fresh())), r = await Promise.all(bs.map(b => b.activate(l.token)));
  assert.equal(r.filter(x => x.status === 200).length, 1); assert.equal(r.filter(x => x.error === 'other_browser').length, 19);
  const l3 = await link({ documents: [docs[0]], maxDevices: 3 }), r3 = await Promise.all(bs.map(b => b.activate(l3.token))); assert.equal(r3.filter(x => x.status === 200).length, 3);
});
test('Opening the link or a preview robot does not activate it', async () => {
  const l = await link({ documents: [docs[0]] }), bot = await fresh('WhatsApp/2.24 A'), n = () => (env.DB.raw.prepare('SELECT COUNT(*) n FROM devices WHERE link_id=?').get(l.link.id) as any).n;
  for (let i = 0; i < 5; i++) ok(await bot.call('/v1/welcome', { token: l.token }));
  for (const u of ['/', '/v1/activate', '/v1/welcome', '/bind', '/restore?r=' + l.link.ref, '/' + l.token]) await bot.get('https://hub.example.workers.dev' + u);
  assert.equal(n(), 0); assert.equal(ok(await a.call('/admin/links.get', { id: l.link.id })).link.state, 'not_activated');
});
test('A copied session number, or a stolen device number, is useless without the browser key', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(), thief = await fresh(); ok(await c.enter(l.token)); thief.sid = c.sid; thief.device = c.device;
  no(await thief.call('/v1/library'), 401, 'signature'); no(await thief.call('/v1/session', { device: c.device }), 401, 'signature');
  const o = ok(await c.call('/v1/open', { doc: docs[0] })); no(await thief.call('/v1/page', { view: o.view, n: 1 }), 401, 'signature');
  const r = await c.raw('/v1/library', {}, undefined, { sign: null }); assert.equal(r.status, 401);
  const c2 = await fresh(), l2 = await link({ documents: [docs[0]] }); ok(await c2.enter(l2.token)); no(await c2.call('/v1/page', { view: o.view, n: 1 }), 403, 'view_closed');   // someone else's view
  c.skew = -6e5; no(await c.call('/v1/library'), 401, 'clock'); c.skew = 0;                                                      // old recorded requests
});
test('Revoking, suspending and expiry stop the next page at once', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token)); const { o } = await readable(c, docs[0]);
  ok(await a.call('/admin/links.status', { id: l.link.id, status: 'suspended' })); no(await c.call('/v1/page', { view: o.view, n: 2 }), 401, 'session'); no(await c.session(), 403, 'suspended');
  ok(await a.call('/admin/links.status', { id: l.link.id, status: 'active' })); ok(await c.session()); assert.ok((await c.call('/v1/page', { view: o.view, n: 2 })).length > 500);
  sql('UPDATE links SET expires_at=? WHERE id=?', Date.now() - 1, l.link.id); no(await c.call('/v1/page', { view: o.view, n: 2 }), 403, 'expired'); no(await c.call('/v1/beat', { view: o.view, page: 1, max: 1, seconds: 5 }), 403, 'expired'); no(await c.call('/v1/library'), 403, 'expired');
  no(await (await fresh()).call('/v1/welcome', { token: l.token }), 403, 'expired');
  const x = ok(await a.call('/admin/links.extend', { id: l.link.id, add: 7 * 864e5 })); assert.ok(x.link.expires_at > Date.now() + 6.9 * 864e5); ok(await c.session()); ok(await c.call('/v1/library'));
  ok(await a.call('/admin/links.status', { id: l.link.id, status: 'revoked' })); no(await c.session(), 403, 'revoked'); no(await c.call('/v1/open', { doc: docs[0] }), 401, 'session');
  assert.equal(ok(await a.call('/admin/links.get', { id: l.link.id })).link.state, 'revoked');
});
test('Suspending a customer blocks every link they have', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token));
  ok(await a.call('/admin/customers.status', { id: l.link.customer_id, status: 'suspended' })); no(await c.session(), 403, 'suspended'); ok(await a.call('/admin/customers.status', { id: l.link.customer_id, status: 'active' })); ok(await c.session());
});
test('Access time can start at the first activation', async () => {
  const l = await link({ documents: [docs[0]], expiresFrom: 'activation', duration: 36e5 }); assert.equal(l.link.expires_at, null);
  const c = await fresh(); assert.equal(ok(await c.call('/v1/welcome', { token: l.token })).duration, 36e5); ok(await c.enter(l.token));
  const e = ok(await c.call('/v1/library')).expiresAt; assert.ok(Math.abs(e - Date.now() - 36e5) < 5000);
});
test('Admin reset lets a new phone in and shuts the old one out', async () => {
  const l = await link({ documents: [docs[0]] }), old = await fresh(), next = await fresh(IPHONE); ok(await old.enter(l.token));
  ok(await a.call('/admin/links.reset', { id: l.link.id })); no(await old.call('/v1/library'), 401, 'session'); no(await old.session(), 403, 'removed');
  ok(await next.enter(l.token)); no(await old.activate(l.token), 403, 'other_browser');
});
test('Reissuing makes the old link useless', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token)); const n = ok(await a.call('/admin/links.reissue', { id: l.link.id }));
  assert.notEqual(n.token, l.token); no(await c.call('/v1/welcome', { token: l.token }), 404, 'invalid'); no(await c.session(), 403, 'removed'); ok(await (await fresh()).enter(n.token));
  const k = ok(await a.call('/admin/links.reissue', { id: l.link.id, keepBrowsers: true })); assert.equal(k.link.devices, 1); assert.equal(ok(await a.call('/admin/links.token', { id: l.link.id })).token, k.token);
});
test('Documents can be added to and removed from a live link', async () => {
  const p = ok(await a.call('/admin/packages.save', { name: 'Small pack', documents: docs.slice(0, 3) })), l = await link({ packages: [p.id] }), c = await fresh(); ok(await c.enter(l.token));
  const count = async () => ok(await c.call('/v1/library')).docs.length; assert.equal(await count(), 3); const { o } = await readable(c, docs[2]);
  ok(await a.call('/admin/packages.add', { id: p.id, documents: [docs[10], docs[11]] })); assert.equal(await count(), 5);                                   // the package changes, the link follows
  ok(await a.call('/admin/links.update', linkData({ id: l.link.id, packages: [p.id], documents: [docs[12]], excluded: [docs[2]] }))); assert.equal(await count(), 5);
  no(await c.call('/v1/page', { view: o.view, n: 1 }), 403, 'view_closed'); no(await c.call('/v1/open', { doc: docs[2] }), 404, 'not_found');              // removed while it was open
  ok(await a.call('/admin/packages.status', { id: p.id, status: 'revoked' })); assert.equal(await count(), 1);
  ok(await a.call('/admin/packages.save', { id: p.id, name: 'Small pack', documents: docs.slice(0, 3), expiresAt: Date.now() - 1000 })); assert.equal(await count(), 1);   // package expiry
  ok(await a.call('/admin/documents.update', { ids: [docs[12]], status: 'inactive' })); assert.equal(await count(), 0); ok(await a.call('/admin/documents.update', { ids: [docs[12]], status: 'active' }));
});
test('Approval mode: nothing opens until the administrator approves the reference', async () => {
  const l = await link({ documents: [docs[0]], mode: 'approval' }), c = await fresh(), other = await fresh(), r = ok(await c.activate(l.token)), r2 = ok(await other.activate(l.token));
  assert.equal(r.state, 'pending'); assert.match(r.reference, /^\w{3}-\w{3}$/); assert.equal(no(await c.session(), 403, 'pending').reference, r.reference);
  const d = ok(await a.call('/admin/dashboard')).pending; assert.equal(d.length, 2); assert.equal(ok(await a.call('/admin/links.get', { id: l.link.id })).link.state, 'pending');
  ok(await a.call('/admin/devices.approve', { id: r.device })); no(await a.call('/admin/devices.approve', { id: r2.device }), 409, 'full'); ok(await a.call('/admin/devices.reject', { id: r2.device }));
  ok(await c.session()); ok(await c.call('/v1/library')); no(await other.session(), 403, 'rejected');
});
test('View limits count openings, not pages', async () => {
  const l = await link({ documents: [docs[0], docs[1]], maxViews: 2 }), c = await fresh(); ok(await c.enter(l.token)); const shut = () => sql('UPDATE views SET last_seen=last_seen-3600000 WHERE link_id=?', l.link.id);
  const o1 = ok(await c.call('/v1/open', { doc: docs[0] })); assert.equal(ok(await c.call('/v1/open', { doc: docs[0] })).view, o1.view);                    // a refresh is the same view
  shut(); no(await c.call('/v1/page', { view: o1.view, n: 1 }), 403, 'view_closed'); ok(await c.call('/v1/open', { doc: docs[0] })); shut();
  no(await c.call('/v1/open', { doc: docs[0] }), 403, 'views'); ok(await c.call('/v1/open', { doc: docs[1] }));
});
test('Every page carries the personal watermark, and customers never get the clean page', async () => {
  const mk = async (name: string) => { const l = await link({ documents: [docs[0]], newCustomer: { name } }), c = await fresh(); ok(await c.enter(l.token)); return (await readable(c, docs[0])).img as Uint8Array; };
  const clean = pageJpeg(1), x = await mk('Kasun Perera'), y = await mk('Nimali Silva'); assert.notDeepEqual(x, clean); assert.notDeepEqual(x, y);
  const diff = (p: Uint8Array, q: Uint8Array) => { const c1 = decode(p).comps[0].coefs, c2 = decode(q).comps[0].coefs; let n = 0; for (let i = 0; i < c1.length; i += 64) for (let k = 0; k < 64; k++) if (c1[i + k] !== c2[i + k]) { n++; break; } return n / (c1.length / 64); };
  assert.ok(diff(x, clean) > 0.12, 'covers the page'); assert.ok(diff(x, y) > 0.02, 'differs for each customer');
  const s = ok(await a.call('/admin/me')).settings.watermark; ok(await a.call('/admin/settings.save', { key: 'watermark', value: { ...s, showBrand: false, showName: false, showId: false, showAccessId: false, showNote: false, showDate: false } }));
  assert.ok(diff(await mk('Sunil'), clean) > 0.02, 'never empty'); ok(await a.call('/admin/settings.save', { key: 'watermark', value: s }));
});
test('A Sinhala name is drawn from its saved strip', async () => {
  const name = 'කසුන් පෙරේරා', strip = (v: number) => btoa(String.fromCharCode(...new Uint8Array(200 * 54).fill(v))); const go = async () => { const l = await link({ documents: [docs[0]], newCustomer: { name } }), c = await fresh(); ok(await c.enter(l.token)); return (await readable(c, docs[0])).img; };
  assert.deepEqual(ok(await a.call('/admin/strips.missing', { texts: [name] })).missing, [name]); const before = await go(); ok(await a.call('/admin/strips.save', { text: name, w: 200, h: 54, data: strip(255) })); assert.notDeepEqual(await go(), before);
});
test('Responses are never cached, and other websites cannot call the backend', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token)); const o = ok(await c.call('/v1/open', { doc: docs[0] })), r = await c.raw('/v1/page', { view: o.view, n: 1 });
  assert.equal(r.headers.get('cache-control'), 'private, no-store'); assert.equal(r.headers.get('access-control-allow-origin'), SITE); assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  c.origin = 'https://evil.example'; no(await c.call('/v1/library'), 403, 'origin'); c.origin = null; no(await c.call('/v1/library'), 403, 'origin');
  assert.equal((await c.get('https://hub.example.workers.dev/v1/page')).status, 404); assert.equal((await c.get(`https://hub.example.workers.dev/pages/x/1.jpg`)).status, 404);
});
test('Fast page collecting is stopped and recorded', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token)); const o = ok(await c.call('/v1/open', { doc: docs[0] })); let stop: any;
  for (let i = 0; i < 90 && !stop; i++) { const r = await c.call('/v1/page', { view: o.view, n: 1 + (i % 2) }); if (r.error) stop = { ...r, i }; }
  no(stop, 429, 'pages'); assert.ok(stop.i >= 40); assert.ok(stop.retry > 0); assert.ok(ok(await a.call('/admin/activity.list', { group: 'denied', link: l.link.id })).rows.some((r: any) => r.type === 'fast_reading'));
});
test('Reading progress, bookmarks and favourites are kept', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token)); const o = ok(await c.call('/v1/open', { doc: docs[0] })); sql('UPDATE views SET last_seen=last_seen-30000 WHERE id=?', o.view);
  ok(await c.call('/v1/beat', { view: o.view, page: 2, max: 2, seconds: 30 })); ok(await c.call('/v1/mark', { doc: docs[0], page: 2, on: true })); ok(await c.call('/v1/mark', { doc: docs[0], on: true }));
  const x = ok(await c.call('/v1/library')); assert.equal(x.docs[0].lastPage, 2); assert.equal(x.docs[0].favourite, 1); assert.deepEqual(x.bookmarks, [{ doc: docs[0], page: 2 }]); assert.equal(ok(await c.call('/v1/open', { doc: docs[0] })).lastPage, 2);
});
test('Safari support: the same browser can renew a lost key with its HttpOnly cookie, a copy of the link cannot', async () => {
  const l = await link({ documents: [docs[0]] }), c = await fresh(IPHONE), r = ok(await c.activate(l.token)), H = 'https://hub.example.workers.dev';
  const b = await c.get(`${H}/bind?c=${r.bind}`); assert.equal(b.status, 302); assert.match(b.headers.get('set-cookie')!, /HttpOnly/); assert.match(b.headers.get('set-cookie')!, /Secure/); assert.equal(c.cookies.size, 1); assert.equal(b.headers.get('location'), SITE + '/Aura-Studio/view/#ready');
  const replay = await fresh(IPHONE); await replay.get(`${H}/bind?c=${r.bind}`); assert.equal(replay.cookies.size, 0);                                                                       // the code works once
  const stranger = await fresh(IPHONE); assert.match((await stranger.get(`${H}/restore?r=${l.link.ref}`)).headers.get('location')!, /#norestore$/);
  const loc = (await c.get(`${H}/restore?r=${l.link.ref}`)).headers.get('location')!, code = loc.split('restore=')[1]; await c.init(); const k = ok(await c.call('/v1/rekey', { code, key: c.pub })); assert.equal(k.device, r.device); ok(await c.session()); ok(await c.call('/v1/library'));
  no(await stranger.call('/v1/rekey', { code, key: stranger.pub }), 403, 'invalid'); assert.match((await c.get(`${H}/restore?r=${l.link.ref}`)).headers.get('location')!, /#norestore$/);          // once in 3 days
  assert.equal(ok(await a.call('/admin/links.get', { id: l.link.id })).link.devices, 1);
});
test('Replacing a PDF keeps the link working and the old version can come back', async () => {
  const d = ok(await upload(a, 'Version one', 1)), l = await link({ documents: [d.document] }), c = await fresh(); ok(await c.enter(l.token)); ok(await upload(a, 'Version two', 3, { replace: d.document }));
  assert.equal(ok(await c.call('/v1/library')).docs[0].pages, 3); const v = ok(await a.call('/admin/versions.list', { document: d.document })).versions; assert.equal(v.length, 2);
  ok(await a.call('/admin/versions.use', { version: v[1].id })); assert.equal(ok(await c.call('/v1/library')).docs[0].pages, 1); ok(await a.call('/admin/versions.delete', { version: v[0].id })); no(await a.call('/admin/versions.delete', { version: v[1].id }), 400, 'bad_request');
  const n = files(); ok(await a.call('/admin/documents.delete', { ids: [d.document] })); assert.equal(files(), n - (DRIVE ? 2 : 3)); assert.equal(ok(await c.call('/v1/library')).docs.length, 0);
});
test('Admin API: closed to strangers and customers, and setup works only once', async () => {
  const x = await fresh(), names = Object.keys((await import('../src/admin.ts')).ops); assert.ok(names.length > 50);
  for (const n of names) no(await x.call('/admin/' + n, {}), 401, 'session');
  const l = await link({ documents: [docs[0]] }); ok(await x.enter(l.token)); for (const n of names) no(await x.call('/admin/' + n, {}), 401, 'session');                                        // a customer session is not an admin session
  no(await x.call('/admin/setup', { key: x.pub, secret: SECRET, email: 'x@example.com', name: 'X', salt: SALT, password: pw('another long password') }), 403, 'setup_done'); no(await x.call('/admin/setup', { key: x.pub, secret: 'wrong', email: 'x@example.com', name: 'X', password: 'another long password' }), 403, 'setup_secret');
  const t = await fresh(); t.sid = a.sid; no(await t.call('/admin/documents.list'), 401, 'signature');                                                                                              // stolen admin session
  no(await x.call('/admin/constructor'), 404, 'not_found'); no(await x.call('/admin/__proto__'), 404, 'not_found');
});
test('Admin sign in: wrong passwords are limited, and two-step codes work', async () => {
  const b = await fresh(ANDROID, '10.9.9.9'), go = (p: string, code?: string) => b.call('/admin/login', { key: b.pub, email: 'owner@example.com', password: pw(p), code });
  const s = ok(await go('correct horse battery')); b.sid = s.session; const t = ok(await b.call('/admin/account.totp', { step: 'begin' }));
  const { createHmac } = await import('node:crypto'), code = () => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', bits = [...t.secret].map((c: string) => A.indexOf(c).toString(2).padStart(5, '0')).join(''), key = Buffer.from(bits.match(/.{8}/g)!.map(x => parseInt(x, 2))), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(Date.now() / 30000), 4); const h = createHmac('sha1', key).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
  no(await b.call('/admin/account.totp', { step: 'enable', code: '000000' }), 400, 'bad_request'); ok(await b.call('/admin/account.totp', { step: 'enable', code: code() })); no(await go('correct horse battery'), 403, 'totp'); ok(await go('correct horse battery', code())); ok(await b.call('/admin/account.totp', { step: 'off', password: pw('correct horse battery') }));
  const w = await fresh(ANDROID, '10.8.8.8'); let r: any; for (let i = 0; i < 8; i++) r = await w.call('/admin/login', { key: w.pub, email: 'owner@example.com', password: pw('nope' + i) }); no(r, 429, 'rate');
});
test('Customers: CSV rows, phone numbers and customer numbers', async () => {
  const r = ok(await a.call('/admin/customers.import', { rows: [{ name: 'Amal', whatsapp: '0771234567', amount: 2500, payment_status: 'paid' }, { name: '' }, { name: 'Bimal', whatsapp: '+94 71 555 0000', email: 'bad' }, { name: '<img src=x onerror=1>' }] }));
  assert.equal(r.added, 2); assert.equal(r.errors.length, 2); const c = ok(await a.call('/admin/customers.list')).customers, am = c.find((x: any) => x.name === 'Amal'); assert.equal(am.whatsapp, '94771234567'); assert.equal(am.paid, 2500);
  const top = c[0].code; ok(await a.call('/admin/customers.delete', { id: c.find((x: any) => x.code === top).id })); assert.ok(ok(await a.call('/admin/customers.save', { name: 'New' })).code > top);
});
test('Tokens are never stored in plain text', async () => {
  const l = await link({ documents: [docs[0]] }), row = JSON.stringify(env.DB.raw.prepare('SELECT * FROM links WHERE id=?').get(l.link.id)); assert.equal(Buffer.from(l.token, 'base64url').length, 32); assert.ok(!row.includes(l.token));
  assert.equal((env.DB.raw.prepare("SELECT COUNT(*) n FROM activity WHERE detail LIKE '%'||?||'%'").get(l.token) as any).n, 0);
});
test('Aura Income: bills, part payments, no double entries, expenses', async () => {
  const day = 864e5, now = Date.now(), key = 'bill-key-0001', B = { key, name: 'නිමල් Perera', whatsapp: '077 123 4567', kind: 'design', items: [{ d: 'Logo', q: 1, p: 5000 }, { d: 'Post', q: 3, p: 750 }], discount: 250, issuedAt: now - day, dueAt: now + 7 * day, note: '', paid: 2000, method: 'Cash' };
  const list = async (from = now - 30 * day, to = now + day) => ok(await a.call('/admin/money.list', { from, to }));
  const r = ok(await a.call('/admin/money.bill.save', B)); assert.equal(r.bill.number, 'INV-0001'); assert.equal(r.bill.total, 7000); assert.equal(r.bill.paid, 2000); assert.equal(r.bill.whatsapp, '94771234567');
  assert.equal(ok(await a.call('/admin/money.bill.save', B)).bill.number, 'INV-0001'); assert.equal((await list()).bills.length, 1);                      // the same request twice
  no(await a.call('/admin/money.pay', { key: 'pay-key-0001', bill: key, amount: 5001, method: 'Cash' }), 400, 'bad_request');
  const many = await Promise.all(Array.from({ length: 6 }, (_, i) => a.call('/admin/money.pay', { key: 'pay-many-000' + i, bill: key, amount: 3000, method: 'Bank transfer' }))); assert.equal(many.filter(x => x.status === 200).length, 1);   // never more than the balance
  ok(await a.call('/admin/money.pay', { key: 'pay-key-0002', bill: key, amount: 2000, method: 'Cash' })); assert.equal(ok(await a.call('/admin/money.pay', { key: 'pay-key-0002', bill: key, amount: 2000, method: 'Cash' })).bill.paid, 7000);
  no(await a.call('/admin/money.bill.save', { ...B, id: key, items: [{ d: 'Logo', q: 1, p: 5000 }] }), 400, 'bad_request');                                 // less than what is paid
  assert.equal(ok(await a.call('/admin/money.bill.save', { ...B, id: key, items: [{ d: 'Logo', q: 1, p: 9000 }], discount: 0 })).bill.total, 9000);
  assert.equal((await list(0, 1)).bills.length, 1); assert.equal((await list(0, 1)).payments.length, 3);                                                    // unpaid bills always come
  const p = (await list()).payments; assert.equal(ok(await a.call('/admin/money.pay.delete', { id: p[0].id })).bill.paid, 9000 - 2000 - p[0].amount);
  for (const bad of [{ items: [] }, { items: [{ d: 'x', q: 0, p: 1 }] }, { items: [{ d: 'x', q: 1.5, p: 1 }] }, { items: [{ d: 'x', q: 1, p: -5 }] }, { discount: 1e6 }, { kind: 'x' }, { name: '' }, { paid: 9999 }, { items: [{ d: 'x', q: 1e5, p: 1e8 }] }]) no(await a.call('/admin/money.bill.save', { ...B, key: 'bill-key-0002', ...bad }), 400, 'bad_request');
  assert.equal(ok(await a.call('/admin/money.bill.save', { ...B, key: 'bill-key-0003', paid: 0 })).bill.number, 'INV-0002');
  ok(await a.call('/admin/money.bill.void', { id: 'bill-key-0003', void: true })); no(await a.call('/admin/money.pay', { key: 'pay-key-0009', bill: 'bill-key-0003', amount: 1 }), 400, 'bad_request'); assert.equal((await list(0, 1)).bills.length, 1);
  const e = { id: 'expense-0001', amount: 1500, category: 'Printing', note: '', at: now }; ok(await a.call('/admin/money.expense.save', e)); ok(await a.call('/admin/money.expense.save', { ...e, amount: 1600 })); assert.deepEqual((await list()).expenses.map((x: any) => x.amount), [1600]);
  assert.equal((await list()).setup.name, 'Aura Studio'); ok(await a.call('/admin/money.setup', { name: 'Aura Studio', bank: 'BOC 123' })); assert.equal((await list()).setup.bank, 'BOC 123'); assert.deepEqual((await list()).setup.rates, {}); ok(await a.call('/admin/money.rates', { sinhala: 80, english: 60 })); assert.deepEqual((await list()).setup.rates, { sinhala: 80, english: 60, tamil: 0 }); assert.equal((await list()).setup.bank, 'BOC 123'); no(await a.call('/admin/money.rates', { sinhala: -1 }), 400, 'bad_request'); assert.ok(ok(await a.call('/admin/money.people')).people.some((x: any) => x.name === B.name));
  const c = await fresh(); for (const o of ['money.list', 'money.bill.save', 'money.setup']) assert.ok([401, 403].includes((await c.call('/admin/' + o, {})).status), o);                                      // customers and strangers
});
test('Aura Income: quotations and monthly bills', async () => {
  const now = Date.now(), W = { name: 'Sunil', whatsapp: '0771234567', kind: 'design', items: [{ d: 'Logo', q: 1, p: 5000 }], discount: 500, note: 'Half before the work starts' }, all = async () => ok(await a.call('/admin/money.list', { from: 0, to: now + 864e5 })), before = (await all()).bills.length;
  const Q = { ...W, key: 'quote-key-0001', issuedAt: now, validUntil: now + 7 * 864e5 }, q = ok(await a.call('/admin/money.quote.save', Q)).quote; assert.equal(q.number, 'QUO-0001'); assert.equal(q.total, 4500);
  assert.equal(ok(await a.call('/admin/money.quote.save', Q)).quote.number, 'QUO-0001'); assert.equal((await all()).quotes.length, 1); assert.equal((await all()).bills.length, before);
  assert.equal(ok(await a.call('/admin/money.quote.save', { ...Q, id: q.id, discount: 0 })).quote.total, 5000);
  assert.equal(ok(await a.call('/admin/money.quote.status', { id: q.id, status: 'declined' })).quote.status, 'declined'); ok(await a.call('/admin/money.quote.status', { id: q.id, status: 'open' }));
  const many = await Promise.all(Array.from({ length: 5 }, () => a.call('/admin/money.quote.bill', { id: q.id }))); assert.ok(many.some(x => x.status === 200)); const b = ok(await a.call('/admin/money.quote.bill', { id: q.id })).bill; assert.equal(b.total, 5000); assert.equal(b.paid, 0); assert.equal(b.name, 'Sunil');
  let l = await all(); assert.equal(l.bills.length, before + 1); assert.equal(l.quotes[0].status, 'accepted'); assert.equal(l.quotes[0].bill_id, b.id);
  no(await a.call('/admin/money.quote.save', { ...Q, id: q.id }), 400, 'bad_request'); no(await a.call('/admin/money.quote.status', { id: q.id, status: 'declined' }), 400, 'bad_request'); ok(await a.call('/admin/money.quote.delete', { id: q.id })); l = await all(); assert.equal(l.quotes.length, 0); assert.equal(l.bills.length, before + 1);

  const M = { ...W, id: 'monthly-0001', kind: 'social', items: [{ d: 'Page management', q: 1, p: 5000 }], discount: 0, day: 31, dueDays: 7, next: '2026-01' }; ok(await a.call('/admin/money.monthly.save', M)); ok(await a.call('/admin/money.monthly.save', { ...M, items: [{ d: 'Page management', q: 1, p: 6000 }] }));
  l = await all(); assert.equal(l.monthly.length, 1); assert.equal(l.monthly[0].total, 6000); assert.equal(l.bills.length, before + 1);                    // nothing is made by itself
  const twice = await Promise.all([1, 2, 3].map(() => a.call('/admin/money.monthly.bill', { id: M.id, month: '2026-01' }))); assert.ok(twice.some(x => x.status === 200)); const m = ok(await a.call('/admin/money.monthly.bill', { id: M.id, month: '2026-01' })).bill;
  assert.equal(JSON.parse(m.items)[0].d, 'Page management, January 2026'); assert.equal(new Date(Math.min(m.issued_at, now)).toISOString().slice(0, 10), new Date(Math.min(Date.UTC(2026, 0, 31, 6, 30), now)).toISOString().slice(0, 10)); assert.ok(m.due_at > now);
  l = await all(); assert.equal(l.bills.length, before + 2); assert.equal(l.monthly[0].next_month, '2026-02');
  no(await a.call('/admin/money.monthly.bill', { id: M.id, month: '2026-05' }), 400, 'bad_request'); ok(await a.call('/admin/money.monthly.skip', { id: M.id, month: '2026-02' })); ok(await a.call('/admin/money.monthly.skip', { id: M.id, month: '2026-02' })); assert.equal((await all()).monthly[0].next_month, '2026-03');
  ok(await a.call('/admin/money.monthly.save', { ...M, next: '2026-12', active: false })); ok(await a.call('/admin/money.monthly.skip', { id: M.id, month: '2026-12' })); l = await all(); assert.equal(l.monthly[0].next_month, '2027-01'); assert.equal(l.monthly[0].active, 0);
  for (const x of [{ day: 0 }, { day: 32 }, { next: '2026-13' }, { next: 'x' }, { items: [] }, { dueDays: 99 }]) no(await a.call('/admin/money.monthly.save', { ...M, ...x }), 400, 'bad_request');
  ok(await a.call('/admin/money.monthly.delete', { id: M.id })); assert.equal((await all()).monthly.length, 0); assert.equal((await all()).bills.length, before + 2); const c = await fresh(); for (const o of ['money.quote.save', 'money.quote.bill', 'money.monthly.save', 'money.monthly.bill']) assert.ok([401, 403].includes((await c.call('/admin/' + o, {})).status), o);
});
test('Income without a bill: single amounts, and a list that never counts twice', async () => {
  const y = new Date().getUTCFullYear() - 1, at = Date.UTC(y, 9, 21), all = async () => ok(await a.call('/admin/money.list', { from: Date.UTC(y, 0, 1), to: Date.UTC(y + 1, 0, 1) }));
  const list = { income: [{ id: `imp-${y}-10-5000-1`, amount: 5000, kind: 'social', note: 'page manage', at }, { id: `imp-${y}-10-4510-1`, amount: 4510, kind: 'earlier', note: '', at }], spent: [{ id: `imp-${y}-10-3500-1x`, amount: 3500, category: 'Paper checking', note: '', at }] };
  assert.equal(ok(await a.call('/admin/money.other.import', list)).added, 3); assert.equal(ok(await a.call('/admin/money.other.import', list)).added, 0);
  assert.equal(ok(await a.call('/admin/money.other.import', { income: [...list.income, { ...list.income[0], id: `imp-${y}-10-5000-2` }], spent: [] })).added, 1);
  let l = await all(); assert.equal(l.other.reduce((s: number, x: any) => s + x.amount, 0), 14510); assert.deepEqual(l.expenses.map((x: any) => x.amount), [3500]); assert.equal(l.first, at);
  for (const x of [{ amount: 0 }, { amount: -5 }, { amount: 1.5 }, { kind: 'x' }, { id: 'a' }, { at: Date.now() + 9e8 }]) no(await a.call('/admin/money.other.import', { income: [{ ...list.income[0], id: 'imp-bad-0001', ...x }], spent: [] }), 400, 'bad_request');
  const e = { id: 'other-0001', amount: 700, kind: 'typing', note: 'x', at }; ok(await a.call('/admin/money.other.save', e)); ok(await a.call('/admin/money.other.save', { ...e, amount: 800 })); l = await all(); assert.equal(l.other.find((x: any) => x.id === e.id).amount, 800); ok(await a.call('/admin/money.other.delete', { id: e.id })); assert.equal((await all()).other.length, 3);
});
test('Backup and restore bring everything back', async () => {
  const no1 = await a.call('/admin/backup.tables', { password: pw('wrong') }); no(no1, 403, 'password'); const { tables } = ok(await a.call('/admin/backup.tables', { password: pw('correct horse battery') })), dump: Record<string, any[]> = {};
  for (const t of tables) { dump[t] = []; for (;;) { const r = ok(await a.call('/admin/backup.read', { table: t, offset: dump[t].length })).rows; dump[t].push(...r); if (!r.length) break; } }
  const count = () => tables.map((t: string) => (env.DB.raw.prepare(`SELECT COUNT(*) n FROM "${t}"`).get() as any).n), before = count(); ok(await a.call('/admin/backup.clear', { password: pw('correct horse battery') })); assert.equal(ok(await a.call('/admin/documents.list')).documents.length, 0);
  for (const t of tables) for (let i = 0; i < dump[t].length; i += 100) ok(await a.call('/admin/backup.write', { table: t, rows: dump[t].slice(i, i + 100) }), t);
  const after = count(); tables.forEach((t: string, i: number) => { if (t !== 'activity') assert.equal(after[i], before[i], t); }); no(await a.call('/admin/backup.write', { table: 'admins', rows: [] }), 400, 'bad_request'); no(await a.call('/admin/backup.write', { table: 'links', rows: [{ 'id"); DROP TABLE links;--': 1 }] }), 400, 'bad_request');
});
test('Damaged and hostile input gets a clean answer', async () => {
  const x = await fresh(); for (const d of [{ token: null }, { token: "' OR 1=1 --" }, { token: { $ne: 1 } }, { token: 'a'.repeat(43) }]) no(await x.call('/v1/welcome', d), 404, 'invalid');
  for (const b of ['', 'x', '{}', '{"d":5}', '\0\0\0\xff', '[1]']) { const r = await worker.fetch(new Request('https://h.example/v1/welcome', { method: 'POST', headers: { origin: SITE, 'cf-connecting-ip': '1.2.3.4' }, body: b }), env, { waitUntil() {} }); assert.equal(r.status, 400, JSON.stringify(b)); }
  assert.equal((await x.raw('/v1/library', { a: 'x'.repeat(20000) })).status, 413);
  for (let i = 0; i < 610; i++) await x.call('/v1/welcome', { token: 'b'.repeat(43) }); no(await x.call('/v1/welcome', { token: 'b'.repeat(43) }), 429, 'rate');                                      // guessing is limited
  const s = await a.call('/admin/activity.list', { search: "%' OR 1=1; DROP TABLE links; --" }); ok(s); assert.equal(s.rows.length, 0);
});
test('Dashboard, analytics and storage totals add up; nightly cleaning is safe', async () => {
  const d = ok(await a.call('/admin/dashboard')); assert.equal(d.documents, 35); assert.ok(d.views > 5 && d.links.active > 5 && d.usage.pages > 10); const n = ok(await a.call('/admin/analytics', { from: 0, to: Date.now() + 1000 })); assert.equal(n.daily.reduce((s: number, x: any) => s + x.views, 0), n.total.views);
  assert.equal(ok(await a.call('/admin/storage')).total.pages, 70); const f = files(); if (!DRIVE) await env.FILES!.put('pages/unusedunused1234/1.jpg', new Uint8Array(3)); const w: Promise<unknown>[] = []; await worker.scheduled({}, env, { waitUntil: p => { w.push(p); } }); await Promise.all(w); assert.equal(files(), DRIVE ? 105 : f);
});
test('Without APP_SECRET nothing runs', async () => { const r = await worker.fetch(new Request('https://h.example/v1/library', { method: 'POST', headers: { origin: SITE }, body: '{}' }), { ...makeEnv(), APP_SECRET: '' }, { waitUntil() {} }); assert.equal(r.status, 503); });

test('Google Drive: wrong keys are refused, short failures are reported, and nobody gets a clean page', { skip: !DRIVE }, async () => {
  no(await a.call('/admin/drive.connect', { url: 'https://evil.example/macros/s/xxxxxxxxxxxxxxxxxxxxxxxx/exec', key: 'k'.repeat(64) }), 400, 'bad_request');
  no(await a.call('/admin/drive.connect', { url: (await import('./fakes.ts')).SCRIPT, key: 'k'.repeat(64) }), 503, 'drive_key');
  const row = env.DB.raw.prepare("SELECT value FROM settings WHERE key='drive'").get() as any; assert.ok(!row.value.includes(google!.key()) && !row.value.includes('script.google'));      // stored encrypted
  assert.ok(!JSON.stringify(ok(await a.call('/admin/me'))).includes(google!.key()));
  const l = await link({ documents: [docs[0]] }), c = await fresh(); ok(await c.enter(l.token)); const o = ok(await c.call('/v1/open', { doc: docs[0] })); google!.state.fail = 1; assert.equal((await c.call('/v1/page', { view: o.view, n: 1 })).error, 'busy');
  const img = await c.call('/v1/page', { view: o.view, n: 1 }); assert.notDeepEqual(img, pageJpeg(1)); assert.equal(decode(img).width, 420);
  no(await c.call('/v1/thumbs', { docs: ['x'] }), 400, 'bad_request');
});
test('The fast page rule and the list rule always agree, in 400 random situations', async () => {
  const { CAN_READ } = await import('../src/schema.ts'), e = makeEnv(), r = (s: string, ...v: any[]) => e.DB.raw.prepare(s).run(...v), { migrate } = await import('../src/core.ts'); for (let i = 0; i < 9; i++) try { await migrate(e); break; } catch { /* one step for each request */ }
  r("INSERT INTO customers(id,code,name,created_at) VALUES('c','AS-1','x',1)"); for (const l of ['l1', 'l2']) r("INSERT INTO links(id,ref,customer_id,token_hash,token_enc,title,created_at) VALUES(?1,?1,'c',?1,'x','x',1)", l);
  for (let d = 0; d < 6; d++) r("INSERT INTO documents VALUES(?,'t','',NULL,'active','v',1,1)", 'd' + d); for (const p of ['p1', 'p2']) r("INSERT INTO packages VALUES(?,'p','','active',NULL,1,1)", p);
  let seed = 7, yes = 0; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, flip = (t: string, a: string, b: string, x: string, y: string) => { if (!r(`DELETE FROM ${t} WHERE ${a}=? AND ${b}=?`, x, y).changes) r(`INSERT INTO ${t}(${a},${b}) VALUES(?,?)`, x, y); };
  for (let i = 0; i < 400; i++) {
    const l = 'l' + (1 + rnd(2)), d = 'd' + rnd(6), p = 'p' + (1 + rnd(2));
    [() => flip('link_documents', 'link_id', 'document_id', l, d), () => flip('link_packages', 'link_id', 'package_id', l, p), () => flip('package_documents', 'package_id', 'document_id', p, d), () => flip('link_excluded', 'link_id', 'document_id', l, d), () => r('UPDATE packages SET status=? WHERE id=?', ['active', 'revoked'][rnd(2)], p), () => r('UPDATE packages SET expires_at=? WHERE id=?', [null, 1000, 9e14][rnd(3)], p), () => r('UPDATE documents SET status=? WHERE id=?', ['active', 'active', 'draft'][rnd(3)], d), () => r('UPDATE documents SET version_id=? WHERE id=?', ['v', 'v', null][rnd(3)], d)][rnd(8)]();
    for (const x of ['l1', 'l2']) { const list = new Set(e.DB.raw.prepare('SELECT document_id d FROM link_access WHERE link_id=?').all(x).map((q: any) => q.d)); for (let k = 0; k < 6; k++) { const fast = !!e.DB.raw.prepare('SELECT 1 WHERE ' + CAN_READ("'" + x + "'", "'d" + k + "'")).get(); assert.equal(fast, list.has('d' + k), `step ${i}`); if (fast) yes++; } }
  }
  assert.ok(yes > 300);
});
