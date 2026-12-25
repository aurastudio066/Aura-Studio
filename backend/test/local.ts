/* Runs the whole system on your computer without Cloudflare:
     node --no-warnings test/local.ts
   Website: http://localhost:8080/Aura-Studio/   Backend: http://localhost:8787
   Data is kept in backend/.local (never uploaded to GitHub). */
import { createServer, type IncomingMessage } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import worker from '../src/index.ts';
import { SCRIPT, fakeD1, fakeGoogle, fakeR2 } from './fakes.ts';

const dir = process.env.DATA_DIR || new URL('../.local', import.meta.url).pathname, site = process.env.SITE_DIR || new URL('../..', import.meta.url).pathname;
const SITE_PORT = Number(process.env.SITE_PORT || 8080), API_PORT = Number(process.env.API_PORT || 8787), HOST = process.env.SITE_HOST || 'localhost';
mkdirSync(dir, { recursive: true });
const env = { DB: fakeD1(join(dir, 'hub.sqlite')), ...(process.env.FILES_IN === 'r2' ? { FILES: fakeR2(join(dir, 'files')) } : {}), APP_SECRET: process.env.APP_SECRET || 'local-development-secret-only-0000', SITE_URL: `http://${HOST}:${SITE_PORT}/Aura-Studio` };
const google = process.env.FILES_IN === 'r2' ? null : fakeGoogle(join(dir, 'google-drive'));
const body = async (r: IncomingMessage) => { const b: Buffer[] = []; for await (const x of r) b.push(x as Buffer); return Buffer.concat(b); };

createServer(async (q, s) => {
  const h = new Headers(); for (const [k, v] of Object.entries(q.headers)) if (v && k !== 'cf-connecting-ip') h.set(k, String(v)); h.set('cf-connecting-ip', String(process.env.TRUST_TEST_IP && q.headers['x-test-ip'] || q.socket.remoteAddress).replace('::ffff:', ''));
  const r = await worker.fetch(new Request(`http://localhost:${API_PORT}${q.url}`, { method: q.method, headers: h, body: q.method === 'POST' ? await body(q) : undefined }), env, { waitUntil: p => { p.catch(console.error); } });
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(API_PORT);

const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
createServer((q, s) => {
  let p = decodeURIComponent(new URL(q.url!, 'http://x').pathname);
  if (!p.startsWith('/Aura-Studio')) { s.writeHead(302, { location: '/Aura-Studio/' }); return s.end(); }
  if (p === '/Aura-Studio/data/hub-config.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end(`window.HUB = { api: 'http://localhost:${API_PORT}' };`); }
  p = normalize(p.slice(12) || '/'); let f = join(site, p); if (p.startsWith('/backend/.local')) { s.writeHead(404); return s.end(); }
  if (existsSync(f) && statSync(f).isDirectory()) { if (!q.url!.split('?')[0].endsWith('/')) { s.writeHead(301, { location: q.url + '/' }); return s.end(); } f = join(f, 'index.html'); }
  if (!existsSync(f)) { s.writeHead(404); return s.end('Not found'); }
  const b = readFileSync(f), m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), type = { 'content-type': types[extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
  if (m) { const a = +m[1], z = m[2] ? +m[2] : b.length - 1; s.writeHead(206, { ...type, 'content-range': `bytes ${a}-${z}/${b.length}` }); return s.end(b.subarray(a, z + 1)); }
  s.writeHead(200, type); s.end(b);
}).listen(SITE_PORT, () => console.log(`Website  http://${HOST}:${SITE_PORT}/Aura-Studio/\nAdmin    http://${HOST}:${SITE_PORT}/Aura-Studio/admin/\nBackend  http://localhost:${API_PORT}\nSetup key: ${env.APP_SECRET}${google ? `\nPretend Google Drive: address ${SCRIPT}  key ${google.key()}` : ''}`));
