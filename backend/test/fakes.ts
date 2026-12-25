/* Local stand-ins for Cloudflare D1 (real SQLite, same SQL and limits) and R2 (files in memory or on disk). */
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import vm from 'node:vm';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { D1, D1Result, D1Stmt, R2, R2Part } from '../src/types.ts';

export function fakeD1(file = ':memory:'): D1 & { raw: DatabaseSync } {
  const raw = new DatabaseSync(file); raw.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON');
  const exec = (sql: string, v: any[]): D1Result => {
    if (v.length > 100) throw new Error('D1 allows at most 100 bound parameters');
    if (sql.length > 100000) throw new Error('D1 allows at most 100 KB of SQL');
    if (v.some(x => x === undefined)) throw new Error('D1 does not accept undefined: ' + sql);
    const p = raw.prepare(sql), numbered = /\?\d/.test(sql);
    const args: any[] = numbered ? [Object.fromEntries(v.map((x, i) => ['?' + (i + 1), x]))] : v;
    if (/^\s*(SELECT|WITH)\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) { const rows = p.all(...args); return { results: rows.map(r => ({ ...r })), meta: { changes: Number(raw.prepare('SELECT changes() n').get()!.n) } }; }
    return { results: [], meta: { changes: Number(p.run(...args).changes) } };
  };
  const stmt = (sql: string, v: any[] = []): D1Stmt & { go(): D1Result } => ({
    bind: (...x: any[]) => stmt(sql, x), go: () => exec(sql, v),
    async first() { await tick(); return (exec(sql, v).results[0] ?? null) as any; }, async all() { await tick(); return exec(sql, v); }, async run() { await tick(); return exec(sql, v); },
  });
  const tick = () => new Promise<void>(r => setImmediate(r));                 // lets other requests run in between, as the network does
  return { raw, prepare: sql => stmt(sql), async batch(s) { await tick(); raw.exec('BEGIN'); try { const r = s.map(x => (x as any).go()); raw.exec('COMMIT'); return r; } catch (e) { raw.exec('ROLLBACK'); throw e; } } };
}

export function fakeR2(dir?: string): R2 & { count(): number } {
  const mem = new Map<string, Uint8Array>(), multi = new Map<string, { key: string; parts: Map<number, Uint8Array> }>();
  const P = (k: string) => join(dir!, k);
  const set = (k: string, v: Uint8Array) => { if (dir) { mkdirSync(dirname(P(k)), { recursive: true }); writeFileSync(P(k), v); } else mem.set(k, v.slice()); };
  const get = (k: string) => dir ? (existsSync(P(k)) ? new Uint8Array(readFileSync(P(k))) : undefined) : mem.get(k);
  const all = (): [string, number][] => { if (!dir) return [...mem].map(([k, v]) => [k, v.length]); if (!existsSync(dir)) return []; return (readdirSync(dir, { recursive: true }) as string[]).filter(f => statSync(P(f)).isFile()).map(f => [f, statSync(P(f)).size]); };
  const u8 = (v: ArrayBuffer | Uint8Array) => v instanceof Uint8Array ? v : new Uint8Array(v);
  const handle = (key: string, uploadId: string) => ({ uploadId,
    async uploadPart(n: number, v: any): Promise<R2Part> { const m = multi.get(uploadId); if (!m) throw new Error('NoSuchUpload'); const b = u8(v).slice(); m.parts.set(n, b); return { partNumber: n, etag: createHash('md5').update(b).digest('hex') }; },
    async complete(p: R2Part[]) { const m = multi.get(uploadId)!; const s = p.map(x => m.parts.get(x.partNumber)!); if (s.slice(0, -1).some(x => x.length < 5 * 1024 * 1024 || x.length !== s[0].length)) throw new Error('EntityTooSmall'); const out = new Uint8Array(s.reduce((a, b) => a + b.length, 0)); let o = 0; for (const x of s) { out.set(x, o); o += x.length; } set(key, out); multi.delete(uploadId); },
    async abort() { multi.delete(uploadId); } });
  return { count: () => all().length,
    async get(k) { const b = get(k); return b ? { key: k, size: b.length, body: new Blob([b as BlobPart]).stream(), arrayBuffer: async () => b.slice().buffer as ArrayBuffer } : null; },
    async put(k, v) { set(k, u8(v)); }, async delete(k) { const l = [k].flat(); if (l.length > 1000) throw new Error('R2 deletes at most 1000 keys'); for (const x of l) dir ? rmSync(P(x), { force: true }) : mem.delete(x); },
    async list({ prefix = '', cursor, limit = 1000 }) { const a = all().filter(([k]) => k.startsWith(prefix)).sort((x, y) => x[0] < y[0] ? -1 : 1), i = cursor ? Number(cursor) : 0; return { objects: a.slice(i, i + limit).map(([key, size]) => ({ key, size })), truncated: i + limit < a.length, cursor: String(i + limit) }; },
    async createMultipartUpload(k) { const id = 'up' + Math.random(); multi.set(id, { key: k, parts: new Map() }); return handle(k, id); }, resumeMultipartUpload: (k, id) => handle(k, id) };
}

/* Runs the real google-drive/Code.gs with stand-ins for Google's services, and answers calls to its web address. */
export const SCRIPT = 'https://script.google.com/macros/s/AKfycbTESTTESTTESTTESTTESTTEST/exec';
export function fakeGoogle(dir?: string) {
  const files = new Map<string, Uint8Array>(), props: Record<string, string> = {}, state = { fail: 0, calls: 0, trashed: 0, log: '' };
  const P = (id: string) => join(dir!, id); if (dir) { mkdirSync(dir, { recursive: true }); if (existsSync(P('props.json'))) Object.assign(props, JSON.parse(readFileSync(P('props.json'), 'utf8'))); }
  const signed = (b: Uint8Array) => Array.from(new Int8Array(b.buffer, b.byteOffset, b.length)), put = (id: string, b: Uint8Array) => { if (dir) writeFileSync(P(id), b); else files.set(id, b); }, read = (id: string) => dir ? (existsSync(P(id)) ? new Uint8Array(readFileSync(P(id))) : undefined) : files.get(id);
  const blob = (b: number[]) => ({ getBytes: () => b }), file = (id: string) => ({ getId: () => id, getName: () => 'f', getBlob: () => { const b = read(id); if (!b) throw new Error('No item with the given ID could be found'); return blob(signed(b)); }, setTrashed: () => { if (!read(id)) throw new Error('No item'); state.trashed++; if (dir) rmSync(P(id)); else files.delete(id); } });
  const folder = { getId: () => 'folder1', getName: () => 'x', createFile: (b: any) => { const id = 'f' + randomUUID().replace(/-/g, ''); put(id, Uint8Array.from(b.getBytes())); return file(id); } };
  const box: any = vm.createContext({ DriveApp: { createFolder: () => folder, getFolderById: () => folder, getFileById: file, getStorageUsed: () => 5e8, getStorageLimit: () => 16106127360 }, Logger: { log: (s: string) => { state.log = s; } }, ContentService: { createTextOutput: (s: string) => ({ s }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null, setProperty: (k: string, v: string) => { props[k] = v; if (dir) writeFileSync(P('props.json'), JSON.stringify(props)); }, getProperties: () => ({ ...props }) }) },
    Utilities: { getUuid: randomUUID, base64Decode: (s: string) => signed(new Uint8Array(Buffer.from(s, 'base64'))), base64Encode: (b: number[]) => Buffer.from(Uint8Array.from(b)).toString('base64'), newBlob: blob, ungzip: (b: any) => blob(signed(new Uint8Array(gunzipSync(Uint8Array.from(b.getBytes()))))) } });
  vm.runInContext(readFileSync(new URL('../../google-drive/Code.gs', import.meta.url), 'utf8'), box); box.setup();
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: any, o: any) => {
    if (String(u) !== SCRIPT) return real(u, o); state.calls++; await new Promise(r => setTimeout(r, Number(process.env.GOOGLE_DELAY || 0)));
    if (state.fail > 0) { state.fail--; return new Response('<!DOCTYPE html><html><body>Too many simultaneous invocations</body></html>', { headers: { 'content-type': 'text/html' } }); }
    return new Response(box.doPost({ postData: { contents: new TextDecoder().decode(o.body) } }).s, { headers: { 'content-type': 'text/plain' } });
  }) as typeof fetch;
  return { ...state, state, key: () => props.KEY, count: () => dir ? readdirSync(dir).length - 1 : files.size };
}
