/* Where files live. Two choices:
     drive  the owner's private Google Drive, reached through a small Google Apps Script (free, the default)
     r2     Cloudflare R2, used when wrangler.jsonc has a FILES bucket (needs the Workers Paid plan)
   In drive mode the pages and the PDF travel as base64 text, so this Worker does almost no work
   and stays inside the free plan's 10 ms. The script adds the watermark. */
import { HttpError, open, seal } from './core.ts';
import { stampPage, type Strips, type WatermarkSettings, type Who } from './stamp.ts';
import type { Env, R2 } from './types.ts';

export const mode = (env: Env): 'drive' | 'r2' => env.FILES ? 'r2' : 'drive';
export const partSize = (env: Env) => env.FILES ? 8 * 1024 * 1024 : 786432;                       // 768 KB: checking a bigger part would pass the free limit
const r2 = (env: Env) => env.FILES as R2, origKey = (v: string) => `originals/${v}.pdf`, pageKey = (v: string, n: number) => `pages/${v}/${n || 'thumb'}.jpg`;
const jpegHead = { 'content-type': 'image/jpeg', 'content-disposition': 'inline' };

/* ---------- Google Drive ---------- */
export const SCRIPT_URL = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/;
interface Link { url: string; key: string }
let known: { env: unknown; at: number; v: Link | null } | null = null;
export async function driveLink(env: Env): Promise<Link | null> {
  if (known && known.env === env.DB && Date.now() - known.at < 6e4 && known.v) return known.v;
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key='drive'").first<{ value: string }>(), s = r && await open(env, r.value);
  known = { env: env.DB, at: Date.now(), v: s ? JSON.parse(s) : null }; return known.v;
}
export async function saveDriveLink(env: Env, l: Link) { await env.DB.prepare("INSERT INTO settings VALUES('drive',?1) ON CONFLICT(key) DO UPDATE SET value=?1").bind(await seal(env, JSON.stringify(l))).run(); known = null; }
async function ask(env: Env, head: object, body: Uint8Array = new Uint8Array(0), link?: Link): Promise<Response> {
  const l = link || await driveLink(env); if (!l) throw new HttpError(503, 'drive_missing', 'Google Drive is not connected yet. Connect it in Storage Management.');
  const h = new TextEncoder().encode(JSON.stringify({ k: l.key, ...head }) + '\n'), all = new Uint8Array(h.length + body.length); all.set(h); all.set(body, h.length);
  let r: Response; try { r = await fetch(l.url, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: all as BodyInit }); } catch { throw new HttpError(503, 'busy', 'Google Drive did not answer. Please try again.'); }
  if (!r.ok) throw new HttpError(503, 'busy', 'Google Drive is busy. Please try again in a moment.');
  return r;
}
export async function driveJson(env: Env, head: object, body?: Uint8Array, link?: Link): Promise<any> {
  const t = await (await ask(env, head, body, link)).text(); let j: any;
  try { j = JSON.parse(t); } catch { throw new HttpError(503, 'busy', 'Google Drive is busy. Please try again in a moment.'); }
  if (j.error === 'key') throw new HttpError(503, 'drive_key', 'Google Drive refused the connection key. Connect it again in Storage Management.');
  if (j.error) throw new HttpError(503, 'busy', 'Google Drive: ' + String(j.error).slice(0, 160)); return j;
}
/* The text goes straight through to the browser, which checks and decodes it. */
const pass = (r: Response) => new Response(r.body, { headers: { 'content-type': 'text/plain' } });
const fileId = async (env: Env, key: string) => (await env.DB.prepare('SELECT file_id FROM drive_files WHERE key=? AND gone=0').bind(key).first<{ file_id: string }>())?.file_id;
async function drivePut(env: Env, key: string, b64: Uint8Array, type: string) {
  const { id } = await driveJson(env, { op: 'put', name: key.replace(/\//g, '_'), type }, b64), old = await fileId(env, key);
  if (old) await env.DB.prepare("INSERT OR IGNORE INTO drive_files VALUES('old/'||?1,?1,0,1)").bind(old).run();
  await env.DB.prepare('INSERT OR REPLACE INTO drive_files VALUES(?,?,?,0)').bind(key, id, Math.floor(b64.length * 0.75)).run();
}

/* ---------- Used by the admin and customer code ---------- */
export async function savePage(env: Env, v: string, n: number, b: Uint8Array) {
  if (env.FILES) await r2(env).put(pageKey(v, n), b, { httpMetadata: { contentType: 'image/jpeg' } });
  else if (n) await drivePut(env, pageKey(v, n), b, 'image/jpeg');
  else await env.DB.prepare('INSERT OR REPLACE INTO thumbs VALUES(?,?)').bind(v, new TextDecoder().decode(b)).run();
}
export async function savePart(env: Env, v: any, part: number, b: Uint8Array): Promise<string> {
  if (!env.FILES) { await drivePut(env, `${origKey(v.id)}/${part}`, b, 'application/octet-stream'); return 'drive'; }
  if (v.upload_id) return (await r2(env).resumeMultipartUpload(origKey(v.id), v.upload_id).uploadPart(part, b)).etag;
  await r2(env).put(origKey(v.id), b, { httpMetadata: { contentType: 'application/pdf' } }); return 'whole';
}
export const beginOriginal = async (env: Env, v: string, size: number) => env.FILES && size > partSize(env) ? (await r2(env).createMultipartUpload(origKey(v), { httpMetadata: { contentType: 'application/pdf' } })).uploadId : null;
export async function finishOriginal(env: Env, v: any, parts: any[]) { if (env.FILES && v.upload_id) await r2(env).resumeMultipartUpload(origKey(v.id), v.upload_id).complete(parts.map(x => ({ partNumber: x.part, etag: x.etag }))); }
export const hasThumb = async (env: Env, v: string) => !!(env.FILES ? await r2(env).get(pageKey(v, 0)) : await env.DB.prepare('SELECT 1 x FROM thumbs WHERE version_id=?').bind(v).first());

export async function cleanPage(env: Env, v: string, n: number): Promise<Response> {
  if (env.FILES) { const o = await r2(env).get(pageKey(v, n)); if (o) return new Response(o.body, { headers: jpegHead }); }
  else if (!n) { const t = await env.DB.prepare('SELECT data FROM thumbs WHERE version_id=?').bind(v).first<{ data: string }>(); if (t) return new Response('B64:' + t.data, { headers: { 'content-type': 'text/plain' } }); }
  else { const id = await fileId(env, pageKey(v, n)); if (id) return pass(await ask(env, { op: 'get', id })); }
  throw new HttpError(404, 'not_found', 'This page is missing.');
}
export async function original(env: Env, v: string, part: number): Promise<Response | { parts: number }> {
  if (env.FILES) { const o = await r2(env).get(origKey(v)); if (!o) throw new HttpError(404, 'not_found', 'The original file is missing.'); return new Response(o.body, { headers: { 'content-type': 'application/pdf' } }); }
  if (!part) return { parts: (await env.DB.prepare("SELECT COUNT(*) n FROM drive_files WHERE key>=?1||'/' AND key<?1||'0' AND gone=0").bind(origKey(v)).first<{ n: number }>())!.n };
  const id = await fileId(env, `${origKey(v)}/${part}`); if (!id) throw new HttpError(404, 'not_found', 'The original file is missing.'); return pass(await ask(env, { op: 'get', id }));
}
/* A page with the customer's watermark in its pixels. There is no path here that returns a clean page to a customer. */
export async function markedPage(env: Env, v: string, n: number, w: WatermarkSettings, who: Who, strips: Strips): Promise<Response> {
  if (env.FILES) { const o = await r2(env).get(pageKey(v, n)); if (!o) throw new HttpError(404, 'not_found', 'This page is missing.'); return new Response(await stampPage(new Uint8Array(await o.arrayBuffer()), w, who, strips) as BodyInit, { headers: jpegHead }); }
  const id = await fileId(env, pageKey(v, n)); if (!id) throw new HttpError(404, 'not_found', 'This page is missing.');
  return pass(await ask(env, { op: 'mark', id, w, who, strips: [...strips].map(([t, m]) => [t, m.width, m.height, m.b64]) }));
}

/* ---------- Deleting ---------- */
export async function forgetFiles(env: Env, versions: any[]) {
  if (env.FILES) for (const v of versions) {
    if (v.upload_id && !v.ready) await r2(env).resumeMultipartUpload(origKey(v.id), v.upload_id).abort().catch(() => {});
    const keys = [origKey(v.id)]; for (let n = 0; n <= v.pages; n++) keys.push(pageKey(v.id, n));
    for (let i = 0; i < keys.length; i += 1000) await r2(env).delete(keys.slice(i, i + 1000));
  } else for (const v of versions) await env.DB.batch([env.DB.prepare('DELETE FROM thumbs WHERE version_id=?').bind(v.id), env.DB.prepare("UPDATE drive_files SET gone=1 WHERE (key>='pages/'||?1||'/' AND key<'pages/'||?1||'0') OR (key>='originals/'||?1||'.pdf/' AND key<'originals/'||?1||'.pdf0')").bind(v.id)]);
}
/* Drive deletes slowly, so files leave a few at a time: after a delete, every night, and with "Clean now". */
export async function sweepDrive(env: Env, max = 25): Promise<number> {
  if (env.FILES) return 0; const l = (await env.DB.prepare('SELECT key,file_id FROM drive_files WHERE gone=1 LIMIT ?').bind(max).all()).results; if (!l.length) return 0;
  await driveJson(env, { op: 'del', ids: l.map(x => x.file_id) }); await env.DB.prepare('DELETE FROM drive_files WHERE gone=1 AND key IN (SELECT value FROM json_each(?))').bind(JSON.stringify(l.map(x => x.key))).run(); return l.length;
}
export async function orphans(env: Env, cursor?: string): Promise<{ removed: number; cursor?: string }> {
  const have = async (ids: string[]) => new Set((await env.DB.prepare('SELECT id FROM document_versions WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all()).results.map(r => r.id)), ver = (k: string) => k.split('/')[1]?.replace('.pdf', '');
  if (!env.FILES) {
    await env.DB.batch([env.DB.prepare('DELETE FROM thumbs WHERE version_id NOT IN (SELECT id FROM document_versions)'), env.DB.prepare("UPDATE drive_files SET gone=1 WHERE gone=0 AND substr(key,instr(key,'/')+1,16) NOT IN (SELECT id FROM document_versions)")]);
    const n = await sweepDrive(env, 40); return { removed: n, cursor: n === 40 ? 'more' : undefined };
  }
  const l = await r2(env).list({ cursor, limit: 1000 }), ok = await have([...new Set(l.objects.map(o => ver(o.key)))]), gone = l.objects.filter(o => /^(pages|originals)\//.test(o.key) && !ok.has(ver(o.key))).map(o => o.key);
  if (gone.length) await r2(env).delete(gone); return { removed: gone.length, cursor: l.truncated ? l.cursor : undefined };
}
