/* AURA STUDIO document hub: the private backend (Cloudflare Worker).
   Nothing in storage is public. This file decides which call goes where and adds the security headers. */
import { adminGuard, clean, open_ops, ops as adminOps } from './admin.ts';
import { money } from './money.ts';
import { HttpError, migrate, readCall, settings } from './core.ts';
import * as reader from './reader.ts';
import type { Ctx, Env } from './types.ts';

const ops = { ...adminOps, ...money };
const customer: Record<string, (c: any) => Promise<unknown>> = {
  welcome: reader.welcome, activate: reader.activate, session: reader.startSession, rekey: reader.rekey,
  library: reader.library, open: reader.openDoc, page: reader.page, thumb: reader.thumb, thumbs: reader.thumbs, beat: reader.beat, ping: reader.ping, mark: reader.mark, report: reader.report,
};
const HEADERS = { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'strict-transport-security': 'max-age=31536000', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'", 'x-robots-tag': 'noindex, nofollow, noarchive' };

function origins(env: Env): string[] { return [env.SITE_URL, ...(env.EXTRA_ORIGINS || '').split(',')].map(s => s.trim()).filter(Boolean).map(s => new URL(s).origin); }

export default {
  async fetch(req: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(req.url), origin = req.headers.get('origin'), h: Record<string, string> = { ...HEADERS };
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...h, 'content-type': 'application/json' } });
    try {
      const configured = typeof env.APP_SECRET === 'string' && env.APP_SECRET.length >= 24 && !!env.SITE_URL && !!env.DB;
      if (url.pathname === '/' && req.method === 'GET') { if (configured) await migrate(env); return reply({ service: 'Aura Studio document hub', ready: configured, next: configured ? 'Open the /admin/ page of your website.' : 'Add the APP_SECRET secret (at least 24 characters) in Cloudflare, then deploy again.' }); }
      if (!configured) throw new HttpError(503, 'not_configured', 'The backend is not set up yet. Add APP_SECRET in Cloudflare.');
      const allowed = origins(env);
      if (origin && allowed.includes(origin)) { h['access-control-allow-origin'] = origin; h.vary = 'Origin'; }
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...h, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } });
      await migrate(env);
      if (req.method === 'GET' && (url.pathname === '/bind' || url.pathname === '/restore')) {
        const r = await (url.pathname === '/bind' ? reader.bind : reader.restore)(req, env, Date.now()); for (const k in h) r.headers.set(k, h[k]); return r;
      }
      if (req.method !== 'POST') throw new HttpError(404, 'not_found');
      if (!origin || !allowed.includes(origin)) throw new HttpError(403, 'origin', 'This address is not allowed to use the backend. Check SITE_URL.');
      const isAdmin = url.pathname.startsWith('/admin/'), op = url.pathname.slice(isAdmin ? 7 : 4);
      let out: unknown;
      if (isAdmin && (Object.hasOwn(open_ops, op) || Object.hasOwn(ops, op))) {
        const c = await readCall(req, env, ctx, url.pathname, op.startsWith('upload.') ? 9 * 1024 * 1024 : 5 * 1024 * 1024);
        out = Object.hasOwn(open_ops, op) ? await open_ops[op](c) : await ops[op](c, await adminGuard(c));
      } else if (url.pathname.startsWith('/v1/') && Object.hasOwn(customer, op)) out = await customer[op](await readCall(req, env, ctx, url.pathname, 16384));
      else throw new HttpError(404, 'not_found');
      if (out instanceof Response) { for (const k in h) out.headers.set(k, h[k]); return out; }
      return reply({ ...(out as object), now: Date.now() });
    } catch (e) {
      if (e instanceof HttpError) return reply({ ...e.extra, error: e.code, message: e.message === e.code ? '' : e.message, now: Date.now() }, e.status);
      console.error(e);
      return reply({ error: 'server', message: 'Something went wrong on the server. Please try again.', now: Date.now() }, 500);
    }
  },

  /* Every night: removes old log rows, finished sessions and abandoned files. */
  async scheduled(_e: unknown, env: Env, ctx: Ctx) {
    ctx.waitUntil((async () => {
      await migrate(env); const now = Date.now(), days = (await settings(env)).security.logDays;
      await env.DB.batch([env.DB.prepare('DELETE FROM rate WHERE reset_at<?').bind(now), env.DB.prepare('DELETE FROM codes WHERE expires_at<?').bind(now), env.DB.prepare('DELETE FROM sessions WHERE expires_at<? OR last_seen<?').bind(now, now - 864e5), env.DB.prepare('DELETE FROM admin_sessions WHERE expires_at<?').bind(now), env.DB.prepare('DELETE FROM activity WHERE at<?').bind(now - days * 864e5)]);
      let cur: string | undefined, n = 0; do { cur = (await clean(env, now, cur)).cursor; } while (cur && ++n < 100);
    })());
  },
};
