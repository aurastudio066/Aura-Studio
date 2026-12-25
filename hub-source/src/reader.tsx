/* The document reader. Pages are watermarked pictures from the backend, drawn on canvases
   and kept in memory only while they are near the screen. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LuBookmark, LuChevronLeft, LuChevronRight, LuFile, LuMaximize, LuMinimize, LuMinus, LuMoveHorizontal, LuPlus, LuRows3, LuArrowLeft } from 'react-icons/lu';
import { ApiError, type Reader } from './api.ts';
import type { Doc, Lib } from './view.tsx';
import { fail, toast } from './ui.tsx';

const KEEP = 14;                                                           // pictures kept in memory
export function DocReader({ r, doc, start, lib, onClose: leave, onBookmarks }: { r: Reader; doc: Doc; start?: number; lib: Lib; onClose: (at?: { page: number; max: number }) => void; onBookmarks: (doc: string, pages: number[]) => void }) {
  const [info, setInfo] = useState<{ view: string; pages: [number, number][] } | null>(null), [err, setErr] = useState(''), [page, setPage] = useState(1), [zoom, setZoomState] = useState(1), [single, setSingle] = useState(false), [width, setWidth] = useState(0), [full, setFull] = useState(false), [bar, setBar] = useState(true), [marksOpen, setMarksOpen] = useState(false), [hidden, setHidden] = useState(false), [near, setNear] = useState<Set<number>>(new Set()), [busyNote, setBusyNote] = useState(''), [back, setBack] = useState(0);
  const box = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null), blobs = useRef(new Map<number, ImageBitmap>()), max = useRef(1), pageRef = useRef(1), secs = useRef(0), zoomRef = useRef(1), jump = useRef(0), after = useRef<[number, number] | null>(null), lost = useRef(0), pause = useRef(0), view = useRef('');
  const leaveRef = useRef(leave); leaveRef.current = leave; const onClose = useCallback(() => leaveRef.current(view.current ? { page: pageRef.current, max: max.current } : undefined), []);
  pageRef.current = page; zoomRef.current = zoom; max.current = Math.max(max.current, page);
  const marks = lib.bookmarks.filter(b => b.doc === doc.id).map(b => b.page).sort((a, b) => a - b), n = info?.pages.length || 0;

  const openIt = useCallback(async () => { const o = await r.call('open', { doc: doc.id }); setInfo({ view: o.view, pages: o.pages }); return o; }, [r, doc.id]);
  useEffect(() => { openIt().then(o => { const p = Math.min(start || o.lastPage || 1, o.pages.length); max.current = p; jump.current = p; setPage(p); }).catch(e => setErr((e as Error).message)); }, [openIt, start]);

  /* Page loading: near the screen only, two at a time, and polite when the server asks to slow down. */
  const queue = useRef<{ n: number; ok: (b: ImageBitmap) => void; no: (e: unknown) => void; dead?: boolean }[]>([]), active = useRef(0); view.current = info?.view || '';
  const pump = useCallback(() => {
    while (active.current < 3 && queue.current.length) {
      const j = queue.current.sort((a, b) => Math.abs(a.n - pageRef.current) - Math.abs(b.n - pageRef.current)).shift()!; if (j.dead) continue;
      active.current++;
      (async () => {
        for (let i = 0; ; i++) {
          const w = pause.current - Date.now(); if (w > 0) await new Promise(f => setTimeout(f, w)); if (j.dead) return;
          try { const b = await createImageBitmap(await r.call('page', { view: view.current, n: j.n }, 'blob')); if (pause.current) { pause.current = 0; setBusyNote(''); } blobs.current.set(j.n, b); return j.ok(b); }
          catch (e) { const a = e as ApiError; if (a.code === 'pages' && a.info.retry < 9e4) { pause.current = Date.now() + a.info.retry; setBusyNote('Loading many pages. The next one will appear in a moment.'); continue; } if (a.code === 'view_closed' && i < 1) { try { view.current = (await openIt()).view; continue; } catch (x) { return j.no(x); } } if ((a.code === 'offline' || a.code === 'busy') && i < 5) { await new Promise(f => setTimeout(f, 1500 * (i + 1))); continue; } return j.no(e); }
        }
      })().finally(() => { active.current--; pump(); });
    }
  }, [r, openIt]);
  const get = useCallback((k: number) => { let job: any; const p = blobs.current.has(k) ? Promise.resolve(blobs.current.get(k)!) : new Promise<ImageBitmap>((ok, no) => { job = { n: k, ok, no }; queue.current.push(job); setTimeout(pump, 120); }); return { p, stop: () => { if (job) { job.dead = true; queue.current = queue.current.filter(x => x !== job); } } }; }, [pump]);
  useEffect(() => { const m = blobs.current; if (m.size > KEEP) for (const k of [...m.keys()].sort((a, b) => Math.abs(b - page) - Math.abs(a - page)).slice(0, m.size - KEEP)) if (Math.abs(k - page) > 4) { m.get(k)!.close(); m.delete(k); } }, [page, near]);
  useEffect(() => () => { for (const b of blobs.current.values()) b.close(); blobs.current.clear(); queue.current = []; }, []);

  /* Layout */
  useLayoutEffect(() => { const f = () => { if (!box.current) return; if (!box.current.clientWidth) { lost.current ||= pageRef.current; return; } if (lost.current) { jump.current = lost.current; lost.current = 0; setBack(x => x + 1); } setWidth(Math.min(1000, box.current.clientWidth - (box.current.clientWidth < 700 ? 0 : 48))); }; f(); const o = new ResizeObserver(f); if (box.current) o.observe(box.current); return () => o.disconnect(); }, [info]);
  const w = Math.round(width * zoom), hs = useMemo(() => (info?.pages || []).map(([a, b]) => Math.round(w * b / a)), [info, w]), tops = useMemo(() => { let y = 16; return hs.map(h => { const t = y; y += h + 16; return t; }); }, [hs]);
  const go = useCallback((k: number) => { k = Math.max(1, Math.min(n, k)); setPage(k); if (!single && box.current) box.current.scrollTop = tops[k - 1] - 8; else if (box.current) box.current.scrollTop = 0; }, [n, single, tops]);
  useLayoutEffect(() => { if (jump.current && w > 0 && tops.length) { const k = jump.current; jump.current = 0; if (box.current && !single) box.current.scrollTop = tops[k - 1] - 8; } }, [w, tops, single, back]);
  useLayoutEffect(() => { if (after.current && box.current) { [box.current.scrollLeft, box.current.scrollTop] = after.current; after.current = null; } }, [w]);
  const onScroll = useCallback(() => {
    if (single || !box.current?.clientHeight || !tops.length || lost.current) return; const y = box.current.scrollTop, h = box.current.clientHeight; let p = 1; const s = new Set<number>();
    tops.forEach((t, i) => { if (t < y + h * 0.4) p = i + 1; if (t < y + h * (lib.files === 'drive' ? 3.2 : 1.8) && t + hs[i] > y - h * 0.8) s.add(i + 1); });
    if (y + h >= box.current.scrollHeight - 4) p = n;
    setPage(p); setNear(o => o.size === s.size && [...s].every(x => o.has(x)) ? o : s);
  }, [single, tops, hs, n, lib.files]);
  useEffect(() => { onScroll(); }, [onScroll]);
  const zoomTo = useCallback((z: number, cx?: number, cy?: number) => {
    const b = box.current; z = Math.max(0.5, Math.min(4, z)); if (!b) return setZoomState(z); const f = z / zoomRef.current, x = cx ?? b.clientWidth / 2, y = cy ?? b.clientHeight / 2, sx = (b.scrollLeft + x) * f - x, sy = (b.scrollTop + y) * f - y;
    after.current = [sx, sy]; setZoomState(z);
  }, []);

  /* Pinch and Ctrl + wheel */
  useEffect(() => {
    const b = box.current; if (!b || !info) return; let d0 = 0, z0 = 1, scale = 1, cx = 0, cy = 0; const inner = () => b.firstElementChild as HTMLElement, dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const ts = (e: TouchEvent) => { if (e.touches.length === 2) { d0 = dist(e.touches); z0 = zoomRef.current; const q = b.getBoundingClientRect(); cx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - q.left; cy = (e.touches[0].clientY + e.touches[1].clientY) / 2 - q.top; inner().style.transformOrigin = `${b.scrollLeft + cx}px ${b.scrollTop + cy}px`; } };
    const tm = (e: TouchEvent) => { if (e.touches.length === 2 && d0) { e.preventDefault(); scale = Math.max(0.5 / z0, Math.min(4 / z0, dist(e.touches) / d0)); inner().style.transform = `scale(${scale})`; } };
    const te = (e: TouchEvent) => { if (d0 && e.touches.length < 2) { inner().style.transform = ''; if (Math.abs(scale - 1) > 0.02) zoomTo(z0 * scale, cx, cy); d0 = 0; scale = 1; } };
    const wh = (e: WheelEvent) => { if (e.ctrlKey) { e.preventDefault(); const q = b.getBoundingClientRect(); zoomTo(zoomRef.current * Math.exp(-e.deltaY / 300), e.clientX - q.left, e.clientY - q.top); } }, stop = (e: Event) => e.preventDefault();
    b.addEventListener('touchstart', ts, { passive: true }); b.addEventListener('touchmove', tm, { passive: false }); b.addEventListener('touchend', te); b.addEventListener('touchcancel', te); b.addEventListener('wheel', wh, { passive: false }); document.addEventListener('gesturestart', stop);
    return () => { b.removeEventListener('touchstart', ts); b.removeEventListener('touchmove', tm); b.removeEventListener('touchend', te); b.removeEventListener('touchcancel', te); b.removeEventListener('wheel', wh); document.removeEventListener('gesturestart', stop); };
  }, [info, zoomTo]);

  /* Progress, and the check that access is still allowed */
  const beat = useCallback(async () => { if (!view.current) return; const s = Math.round(secs.current); secs.current = 0; try { await r.call('beat', { view: view.current, page: pageRef.current, max: max.current, seconds: s }); } catch (e) { if ((e as ApiError).code === 'view_closed') { setInfo(null); setErr('This document is no longer available.'); } } }, [r]);
  useEffect(() => {
    if (!info) return; let turn = 0; const c = setInterval(() => { if (!document.hidden) secs.current++; }, 1000), b = setInterval(() => { if (document.hidden) return; if (++turn % 2) r.call('ping').catch(() => {}); else beat(); }, 15000), v = () => { beat(); }; document.addEventListener('visibilitychange', v);
    return () => { clearInterval(c); clearInterval(b); document.removeEventListener('visibilitychange', v); beat(); };
  }, [info?.view, beat]);

  /* Deterrents. They stop ordinary printing and saving; they cannot stop a screenshot. */
  useEffect(() => {
    const said = { p: 0 }; const tell = (type: string) => { toast('Printing and saving are turned off for this document.', 'info'); if (Date.now() - said.p > 5000) { said.p = Date.now(); r.call('report', { type, doc: doc.id }).catch(() => {}); } };
    const k = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
      if (cmd && (key === 'p' || key === 's')) { e.preventDefault(); e.stopPropagation(); tell(key === 'p' ? 'print_attempt' : 'save_attempt'); return; }
      if (cmd && ['c', 'a', 'x', 'u'].includes(key) && !(e.target as HTMLElement).closest('input')) { e.preventDefault(); return; }
      if ((e.target as HTMLElement).closest?.('input')) return;
      if (key === 'arrowright' || key === 'pagedown') { e.preventDefault(); go(pageRef.current + 1); } else if (key === 'arrowleft' || key === 'pageup') { e.preventDefault(); go(pageRef.current - 1); } else if (key === 'home') go(1); else if (key === 'end') go(n); else if (key === '+' || key === '=') zoomTo(zoomRef.current + 0.25); else if (key === '-') zoomTo(zoomRef.current - 0.25); else if (key === '0') zoomTo(1); else if (key === 'escape' && !document.fullscreenElement) onClose();
    };
    const no = (e: Event) => { if (!(e.target as HTMLElement).closest?.('input')) e.preventDefault(); }, bp = () => { document.documentElement.classList.add('h-printing'); r.call('report', { type: 'print_attempt', doc: doc.id }).catch(() => {}); }, ap = () => document.documentElement.classList.remove('h-printing'), blur = () => { if (lib.hideOnBlur) setHidden(true); }, focus = () => setHidden(false), fs = () => setFull(!!document.fullscreenElement);
    const ev: [EventTarget, string, any][] = [[window, 'keydown', k], [document, 'contextmenu', no], [document, 'dragstart', no], [document, 'copy', no], [document, 'cut', no], [document, 'selectstart', no], [window, 'beforeprint', bp], [window, 'afterprint', ap], [window, 'blur', blur], [window, 'focus', focus], [document, 'fullscreenchange', fs]];
    ev.forEach(([t, a, f]) => t.addEventListener(a, f, true)); document.documentElement.classList.add('h-lock'); return () => { ev.forEach(([t, a, f]) => t.removeEventListener(a, f, true)); document.documentElement.classList.remove('h-lock', 'h-printing'); };
  }, [r, doc.id, go, n, zoomTo, onClose, lib.hideOnBlur]);
  const popped = useRef(false); useEffect(() => { history.pushState({ reading: 1 }, ''); const f = () => { popped.current = true; onClose(); }; addEventListener('popstate', f); return () => { removeEventListener('popstate', f); }; }, []);   // the phone's Back button closes the reader
  const close = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (!popped.current) history.back(); else onClose(); };
  const mark = async () => { const on = !marks.includes(page); onBookmarks(doc.id, on ? [...marks, page] : marks.filter(x => x !== page)); try { await r.call('mark', { doc: doc.id, page, on }); toast(on ? `Page ${page} bookmarked` : 'Bookmark removed'); } catch (e) { onBookmarks(doc.id, marks); fail(e); } };
  const canFull = !!document.documentElement.requestFullscreen;

  const list = single ? [page] : [...near];
  return <div ref={root} className={'r-root' + (bar ? '' : ' quiet')}>
    <header className="r-bar"><button className="h-icon" onClick={close} aria-label="Back to library"><LuArrowLeft /></button><b title={doc.title}>{doc.title}</b>
      <span className="r-tools"><button className="h-icon r-wide" onClick={() => zoomTo(zoom - 0.25)} aria-label="Zoom out" disabled={zoom <= 0.5}><LuMinus /></button><button className="r-zoom r-wide" onClick={() => zoomTo(1)} aria-label="Fit to width" title="Fit to width">{Math.round(zoom * 100)}%</button><button className="h-icon r-wide" onClick={() => zoomTo(zoom + 0.25)} aria-label="Zoom in" disabled={zoom >= 4}><LuPlus /></button>
        <button className="h-icon" onClick={() => { jump.current = page; setSingle(!single); }} aria-label={single ? 'Scroll all pages' : 'Show one page at a time'} title={single ? 'Scroll all pages' : 'One page at a time'}>{single ? <LuRows3 /> : <LuFile />}</button>
        <button className="h-icon" aria-pressed={marks.includes(page)} onClick={mark} aria-label={marks.includes(page) ? 'Remove bookmark' : 'Bookmark this page'}><LuBookmark /></button>
        {marks.length > 0 && <button className="r-zoom" onClick={() => setMarksOpen(!marksOpen)} aria-expanded={marksOpen}>{marks.length}<span className="sr-only"> bookmarks</span></button>}
        {canFull && <button className="h-icon" onClick={() => full ? document.exitFullscreen() : root.current!.requestFullscreen().catch(() => {})} aria-label={full ? 'Leave full screen' : 'Full screen'}>{full ? <LuMinimize /> : <LuMaximize />}</button>}</span></header>
    {marksOpen && marks.length > 0 && <div className="r-marks" role="menu">{marks.map(m => <button key={m} role="menuitem" onClick={() => { go(m); setMarksOpen(false); }}><LuBookmark />Page {m}</button>)}</div>}
    <div ref={box} className={'r-pages' + (single ? ' single' : '')} onScroll={onScroll} onClick={e => { if (matchMedia('(pointer:coarse)').matches && !(e.target as HTMLElement).closest('button')) setBar(!bar); }}>
      {!info ? <div className="r-msg">{err ? <><p>{err}</p><button className="btn btn-primary" onClick={close}>Back to library</button></> : <span className="h-spin big" />}</div>
        : <div className="r-sheet" style={single ? { height: hs[page - 1] + 32, width: Math.max(w, 1) } : { height: (tops[n - 1] || 0) + (hs[n - 1] || 0) + 16, width: Math.max(w, 1) }}>{list.map(k => hs[k - 1] ? <Page key={k} n={k} w={w} h={hs[k - 1]} top={single ? 16 : tops[k - 1]} get={get} /> : null)}</div>}
      {hidden && <div className="r-hidden"><LuMoveHorizontal /><p>Return to this window to continue reading.</p></div>}</div>
    {info && <footer className="r-foot">{busyNote && <span className="r-note">{busyNote}</span>}<span className="h-bar"><i style={{ width: 100 * page / n + '%' }} /></span><div><button className="h-icon" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="Previous page"><LuChevronLeft /></button><Jump page={page} n={n} go={go} /><button className="h-icon" onClick={() => go(page + 1)} disabled={page >= n} aria-label="Next page"><LuChevronRight /></button></div></footer>}
  </div>;
}
function Jump({ page, n, go }: { page: number; n: number; go: (n: number) => void }) {
  const [v, set] = useState<string | null>(null), done = () => { const k = parseInt(v || ''); if (k >= 1 && k <= n) go(k); set(null); };
  return <form className="r-jump" onSubmit={e => { e.preventDefault(); done(); (document.activeElement as HTMLElement)?.blur(); }}><input inputMode="numeric" aria-label="Go to page" value={v ?? page} onFocus={e => { set(String(page)); const t = e.target; setTimeout(() => t.select(), 0); }} onChange={e => set(e.target.value.replace(/\D/g, ''))} onBlur={done} /><span>of {n}</span></form>;
}
function Page({ n, w, h, top, get }: { n: number; w: number; h: number; top: number; get: (n: number) => { p: Promise<ImageBitmap>; stop: () => void } }) {
  const c = useRef<HTMLCanvasElement>(null), [st, set] = useState<'wait' | 'ok' | 'bad'>('wait'), [again, setAgain] = useState(0), [why, setWhy] = useState('');
  useEffect(() => {
    let on = true; const g = get(n); const el = c.current;
    g.p.then(b => { if (!on || !el) return; el.width = b.width; el.height = b.height; el.getContext('2d')!.drawImage(b, 0, 0); set('ok'); }).catch(e => { if (on) { set('bad'); setWhy((e as Error).message); } });
    return () => { on = false; g.stop(); if (el) { el.width = 1; el.height = 1; } };
  }, [n, get, again]);
  return <div className={'r-page ' + st} style={{ top, width: w, height: h }} data-page={n}><canvas ref={c} aria-label={'Page ' + n} role="img" />{st === 'wait' && <span className="h-spin big" />}{st === 'bad' && <div className="r-msg"><p>{why || 'This page did not load.'}</p><button className="btn btn-primary" onClick={() => { set('wait'); setAgain(again + 1); }}>Try again</button></div>}</div>;
}
