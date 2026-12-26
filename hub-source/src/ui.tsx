/* Small pieces shared by the admin dashboard and the document library. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LuCheck, LuInfo, LuTriangleAlert, LuX } from 'react-icons/lu';

const TZ = 'Asia/Colombo';
export const date = (t?: number | null) => t ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(t) : '–';
export const dateTime = (t?: number | null) => t ? new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(t).replace(',', '') : '–';
/* Sri Lanka time in the form used by date boxes, and back */
export const toLocal = (t: number) => new Date(t + 19800000).toISOString().slice(0, 16);
export const fromLocal = (s: string) => Date.parse(s + ':00Z') - 19800000;
export const size = (b: number) => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(0) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
export const plural = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
export function left(t: number, now = Date.now()) { const m = Math.max(0, Math.floor((t - now) / 6e4)), h = Math.floor(m / 60), d = Math.floor(h / 24); return m <= 0 ? 'Expired' : d >= 2 ? d + ' days left' : h >= 24 ? '1 day ' + (h - 24) + ' h left' : h ? `${h} h ${m % 60} min left` : m + ' min left'; }
export function ago(t?: number | null) { if (!t) return 'Never'; const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'Just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : m < 43200 ? plural(Math.floor(m / 1440), 'day') + ' ago' : date(t); }
export const minutes = (s: number) => s < 60 ? Math.round(s) + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h';
export const hue = (s: string) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 5; };

/* ---------- Messages ---------- */
type Kind = 'ok' | 'bad' | 'info';
let push: (m: string, k: Kind) => void = () => {};
export const toast = (m: string, k: Kind = 'ok') => push(m, k);
export function Toasts() {
  const [list, set] = useState<{ id: number; m: string; k: Kind }[]>([]);
  useEffect(() => { push = (m, k) => { const id = Math.random(); set(l => [...l.slice(-3), { id, m, k }]); setTimeout(() => set(l => l.filter(x => x.id !== id)), k === 'bad' ? 8000 : 3800); }; }, []);
  return <div className="h-toasts" role="status" aria-live="polite">{list.map(t => <div key={t.id} className={'h-toast ' + t.k}>{t.k === 'ok' ? <LuCheck /> : t.k === 'bad' ? <LuTriangleAlert /> : <LuInfo />}<span>{t.m}</span><button aria-label="Close message" onClick={() => set(l => l.filter(x => x.id !== t.id))}><LuX /></button></div>)}</div>;
}
export const fail = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong.', 'bad');

/* ---------- Dialogs ---------- */
export function Modal({ title, children, onClose, wide, foot }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; foot?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null, el = box.current!; (el.querySelector<HTMLElement>('[autofocus],.h-modal-body input,.h-modal-body select,.h-modal-body textarea') || el).focus();
    const k = (e: KeyboardEvent) => {
      if (document.querySelectorAll('.h-modal').item(document.querySelectorAll('.h-modal').length - 1) !== el) return;
      if (e.key === 'Escape') { e.stopPropagation(); close.current(); }
      if (e.key === 'Tab') { const f = [...el.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),select,textarea,[tabindex="0"]')].filter(x => x.offsetParent); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    };
    document.addEventListener('keydown', k); document.documentElement.classList.add('h-lock');
    return () => { document.removeEventListener('keydown', k); if (!document.querySelector('.h-modal')) document.documentElement.classList.remove('h-lock'); before?.focus?.(); };
  }, []);
  return createPortal(<div className="h-shade" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={box} tabIndex={-1} className={'h-modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><button className="h-icon" aria-label="Close" onClick={onClose}><LuX /></button></header>
      <div className="h-modal-body">{children}</div>{foot && <footer>{foot}</footer>}
    </div></div>, document.body);
}
let ask: (o: { title: string; text: ReactNode; yes: string; danger?: boolean }) => Promise<boolean> = async () => false;
export const confirmBox = (title: string, text: ReactNode, yes: string, danger = true) => ask({ title, text, yes, danger });
export function ConfirmHost() {
  const [q, set] = useState<any>(null);
  useEffect(() => { ask = o => new Promise(r => set({ ...o, r })); }, []);
  if (!q) return null; const done = (v: boolean) => { q.r(v); set(null); };
  return <Modal title={q.title} onClose={() => done(false)} foot={<><button className="btn btn-line" onClick={() => done(false)}>Cancel</button><button className={'btn ' + (q.danger ? 'h-danger' : 'btn-primary')} onClick={() => done(true)}>{q.yes}</button></>}><p className="h-ask">{q.text}</p></Modal>;
}

/* ---------- Inputs ---------- */
export function Field({ label, hint, children, wide }: { label: string; hint?: ReactNode; children: ReactNode; wide?: boolean }) { return <label className={'h-field' + (wide ? ' wide' : '')}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function Switch({ on, set, label, hint }: { on: boolean; set: (v: boolean) => void; label: string; hint?: string }) { return <label className="h-switch"><input type="checkbox" role="switch" checked={on} onChange={e => set(e.target.checked)} /><i /><span>{label}{hint && <small>{hint}</small>}</span></label>; }
export function Busy({ go, children, className = 'btn btn-primary', disabled, type = 'button', label }: { go?: () => unknown; children: ReactNode; className?: string; disabled?: boolean; type?: 'button' | 'submit'; label?: string }) {
  const [b, set] = useState(false), alive = useRef(true); useEffect(() => () => { alive.current = false; }, []);
  return <button type={type} className={className} aria-label={label} title={label} disabled={disabled || b} aria-busy={b} onClick={go && (async () => { set(true); try { await go(); } catch (e) { fail(e); } finally { if (alive.current) set(false); } })}>{b && <span className="h-spin" />}{children}</button>;
}
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="h-empty"><Emblem /><h3>{title}</h3>{children}</div>;
export const Skeleton = ({ n = 6, tall }: { n?: number; tall?: boolean }) => <div className={'h-skels' + (tall ? ' tall' : '')} aria-label="Loading">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>;
/* The Aura Studio emblem from the logo kit. The spark is lit when access is on. */
export const Emblem = ({ lit = false, className = '' }: { lit?: boolean; className?: string }) => <svg className={`h-emblem ${lit ? 'lit' : ''} ${className}`} viewBox="0 0 1000 1000" aria-hidden="true"><path className="piece" d="M192.15 893.99A500 500 0 1 1 807.85 893.99L500 92Z" /><path className="piece" d="M364.39 702L635.61 702L728.74 944.61A500 500 0 0 1 271.26 944.61Z" /><path className="spark" d="M500 348.72L611.81 640L388.19 640Z" /></svg>;

export async function copy(text: string, done = 'Copied') {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; (document.querySelector('.h-modal') || document.body).append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); toast(ok ? done : 'Copy did not work. Select the text and copy it yourself.', ok ? 'ok' : 'bad'); }
}
export function download(name: string, data: Blob | string, type = 'text/csv;charset=utf-8') { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob(['\ufeff' + data], { type })), a = document.createElement('a'); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); }
/* A leading = + - @ could run as a formula in Excel, so it gets a quote mark in front. */
export const csv = (rows: unknown[][]) => rows.map(r => r.map(v => { let s = v == null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
export function parseCsv(t: string): string[][] {
  const out: string[][] = [[]]; let c = '', q = false; t = t.replace(/^\ufeff/, '');
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"') q = true; else if (x === ',' || x === ';' || x === '\t') { out[out.length - 1].push(c); c = ''; } else if (x === '\n') { out[out.length - 1].push(c.replace(/\r$/, '')); c = ''; out.push([]); } else c += x; }
  out[out.length - 1].push(c); return out.filter(r => r.some(x => x.trim()));
}
/* Runs when the element comes near the screen. */
export function useSeen<T extends Element>(margin = '300px'): [React.RefObject<T | null>, boolean] {
  const r = useRef<T>(null), [on, set] = useState(false);
  useEffect(() => { if (on || !r.current) return; const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { set(true); o.disconnect(); } }, { rootMargin: margin }); o.observe(r.current); return () => o.disconnect(); }, [on, margin]);
  return [r, on];
}
const themes = new Set<(t: 'dark' | 'light') => void>();                                    // every part of the page changes together
export function useTheme(): [string, () => void] {
  const [t, set] = useState<'dark' | 'light'>(() => { try { return localStorage.getItem('aura-theme') === 'light' ? 'light' : 'dark'; } catch { return 'dark'; } });
  useEffect(() => { themes.add(set); return () => { themes.delete(set); }; }, []);
  useEffect(() => { document.documentElement.dataset.theme = t; try { localStorage.setItem('aura-theme', t); } catch { /* private mode */ } }, [t]);
  return [t, useCallback(() => { const n = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'; themes.forEach(f => f(n)); }, [])];
}
