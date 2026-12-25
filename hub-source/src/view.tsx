/* The private document library: /view/#token
   Opening the page only reads the link. A browser is registered when the customer presses Activate Access. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LuBookmark, LuClock, LuGrid2X2, LuHeart, LuList, LuLock, LuMoon, LuSearch, LuSmartphone, LuSun, LuMessageCircle, LuRotateCcw } from 'react-icons/lu';
import { API, ApiError, Reader, configured, newKey, publicKey, saved, send, sha, unb64, type Saved } from './api.ts';
import { Emblem, Skeleton, Toasts, ago, dateTime, fail, left, plural, useSeen, useTheme } from './ui.tsx';
import { DocReader } from './reader.tsx';

export interface Doc { id: string; title: string; description: string; category: string | null; pages: number; lastPage: number | null; maxPage: number | null; favourite: number | null; openedAt: number | null; views: number }
export interface Lib { name: string; code: string; title: string; ref: string; expiresAt: number | null; maxViews: number; contact: string; hideOnBlur: boolean; files: 'drive' | 'r2'; docs: Doc[]; categories: { id: string; parent: string | null; name: string }[]; bookmarks: { doc: string; page: number }[]; packages: { id: string; name: string; docs: string[] }[] }
type Screen = { s: 'loading' } | { s: 'welcome'; token: string; w: any } | { s: 'pending'; me: Saved } | { s: 'library'; r: Reader } | { s: 'choose'; list: Saved[] } | { s: 'end'; code: string; ref?: string; restore?: boolean } | { s: 'none' } | { s: 'error'; m: string };

const clearHash = () => history.replaceState(null, '', location.pathname);
const support = () => window.SITE?.whatsapp || '94743679781';

function App() {
  const [scr, set] = useState<Screen>({ s: 'loading' }), run = useRef(0);
  const enter = useCallback(async (me: Saved, quiet = false): Promise<boolean> => {
    const r = new Reader(me, code => set({ s: 'end', code }));
    try { await r.start(); if (me.state !== 'active') await saved.put({ ...me, state: 'active', session: undefined }); clearHash(); set({ s: 'library', r }); return true; }
    catch (e) {
      const a = e as ApiError;
      if (a.code === 'pending') { set({ s: 'pending', me: { ...me, reference: a.info.reference } }); return true; }
      if (a.code === 'removed' || a.code === 'signature') { await saved.drop(me.id); if (quiet) return false; set({ s: 'end', code: 'removed' }); return true; }
      if (['expired', 'revoked', 'suspended', 'rejected'].includes(a.code)) { set({ s: 'end', code: a.code }); return true; }
      set({ s: 'error', m: a.message }); return true;
    }
  }, []);
  const boot = useCallback(async () => {
    const id = ++run.current; set({ s: 'loading' });
    if (window.top !== window.self) return set({ s: 'error', m: 'Open this page directly in your browser.' });
    if (!configured) return set({ s: 'error', m: 'This library is not connected yet. Please contact Aura Studio.' });
    if (!crypto?.subtle || !window.indexedDB) return set({ s: 'error', m: 'This browser cannot open private documents. Please use an up-to-date Chrome or Safari.' });
    const h = location.hash.slice(1);
    try {
      let all: Saved[]; try { all = (await saved.all()).filter(x => x.device).sort((a, b) => b.at - a.at); } catch { return set({ s: 'error', m: 'This browser window is blocking storage. Turn off private browsing, or use Chrome or Safari, then open your link again.' }); }
      if (h.startsWith('restore=')) {
        clearHash(); const key = await newKey(), r = await send('/v1/rekey', { code: h.slice(8), key: await publicKey(key) }, key), me: Saved = { id: r.ref, key, device: r.device, state: 'active', at: Date.now() };
        await saved.put(me); await enter(me); return;
      }
      if (h === 'norestore') { clearHash(); return set({ s: 'end', code: 'other_browser' }); }
      if (/^[\w-]{43}$/.test(h)) {
        const th = await sha(h), mine = all.find(x => x.tokenHash === th); if (mine && await enter(mine, true)) return;
        try { const w = await send('/v1/welcome', { token: h }, null); if (id === run.current) set({ s: 'welcome', token: h, w }); }
        catch (e) { const a = e as ApiError; if (a.status === 403 || a.status === 404) { const same = a.info.ref && all.find(x => x.id === a.info.ref); if (same && await enter(same, true)) return; set({ s: 'end', code: a.code, ref: a.info.ref, restore: a.info.restore }); } else throw e; }
        return;
      }
      if (h && h !== 'ready') return set({ s: 'end', code: 'invalid' });
      if (!all.length) return set({ s: 'none' });
      if (h === 'ready' || all.length === 1) { await enter(all[0]); return; }
      set({ s: 'choose', list: all });
    } catch (e) { set({ s: 'error', m: e instanceof ApiError ? e.message : 'Something went wrong. Please try again.' }); }
  }, [enter]);
  useEffect(() => { boot(); const f = () => { if (location.hash.length > 1) boot(); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, [boot]);

  if (scr.s === 'library') return <Library r={scr.r} />;
  return <main className="v-gate">{scr.s === 'loading' ? <div className="v-card v-wait"><Emblem /><p>Checking your private link…</p></div>
    : scr.s === 'welcome' ? <Welcome token={scr.token} w={scr.w} onDone={me => me.state === 'pending' ? set({ s: 'pending', me }) : enter(me)} />
    : scr.s === 'pending' ? <Pending me={scr.me} enter={enter} />
    : scr.s === 'choose' ? <div className="v-card"><Emblem lit /><h1>Your collections</h1><p>Choose the collection you want to read.</p><div className="v-choose">{scr.list.map(x => <button key={x.id} className="btn btn-line" onClick={() => enter(x)}>{x.title || 'Collection ' + x.id}</button>)}</div></div>
    : scr.s === 'end' ? <End code={scr.code} at={scr.ref} restore={scr.restore} />
    : scr.s === 'none' ? <div className="v-card"><Emblem /><h1>Private document library</h1><p>Open the private link that Aura Studio sent you. If you have used it before, open it in the same browser.</p><Help text="Hi Aura Studio, I need help to open my private documents." /></div>
    : <div className="v-card"><Emblem /><h1>Could not open the library</h1><p>{scr.m}</p><button className="btn btn-primary" onClick={boot}><LuRotateCcw />Try again</button></div>}</main>;
}
const Help = ({ text }: { text: string }) => <a className="btn btn-line" href={`https://wa.me/${support()}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><LuMessageCircle />Contact Aura Studio</a>;

function duration(ms: number) { const h = Math.round(ms / 36e5); return h < 48 ? plural(h, 'hour') : plural(Math.round(h / 24), 'day'); }
function Welcome({ token, w, onDone }: { token: string; w: any; onDone: (s: Saved) => void }) {
  const [busy, set] = useState(false), [err, setErr] = useState(''), inApp = /FBAN|FBAV|FB_IAB|Instagram|TikTok|musical_ly|; wv\)/.test(navigator.userAgent);
  const go = async () => {
    set(true); setErr('');
    try {
      const key = await newKey(), r = await send('/v1/activate', { token, key: await publicKey(key) }, key);
      const me: Saved = { id: r.ref, key, device: r.device, tokenHash: await sha(token), state: r.state, reference: r.reference, title: w.title, at: Date.now() };
      await saved.put(me); navigator.storage?.persist?.().catch(() => {});
      clearHash(); location.assign(API + '/bind?c=' + encodeURIComponent(r.bind)); setTimeout(() => onDone(me), 6000);       // a short trip to the backend, which sets its own cookie and returns here
    } catch (e) { const a = e as ApiError; setErr(a.code === 'other_browser' ? 'Another browser has just used the last place on this link. Please contact Aura Studio.' : a.code === 'rate' || a.code === 'offline' ? a.message : 'This link can no longer be activated. Please contact Aura Studio.'); set(false); }
  };
  return <div className="v-card"><Emblem lit={busy} /><img className="v-word" src="../images/logo/aura-studio-wordmark-reversed.svg" alt="Aura Studio" /><h1>{w.title}</h1>
    <dl className="v-facts"><div><dt>Documents</dt><dd>{w.count}</dd></div><div><dt>Access</dt><dd>{w.expiresAt ? 'Until ' + dateTime(w.expiresAt) : w.duration ? duration(w.duration) + ' from activation' : 'Lifetime'}</dd></div><div><dt>Browsers</dt><dd>{w.maxDevices === 1 ? 'This one only' : w.maxDevices ? 'Up to ' + w.maxDevices : 'No limit'}</dd></div></dl>
    <p className="v-notice"><LuSmartphone /><span>{w.notice}</span></p>
    {inApp ? <p className="v-warn">You are inside another app's browser. Open this link in Chrome or Safari first, then activate it there.</p> : <p className="v-small">Avoid private or incognito windows. They forget this activation when you close them.</p>}
    {w.mode === 'approval' && <p className="v-small">Aura Studio will confirm this browser before the documents open.</p>}
    <button className="btn btn-primary v-main" disabled={busy} onClick={go}>{busy ? 'Activating…' : 'Activate Access'}</button>{err && <p className="v-err" role="alert">{err}</p>}</div>;
}
function Pending({ me, enter }: { me: Saved; enter: (s: Saved) => Promise<boolean> }) {
  const [note, set] = useState('This page checks by itself every few seconds.');
  useEffect(() => { let on = true, t = 0; const f = async () => { try { await send('/v1/session', { device: me.device }, me.key); if (on) enter({ ...me }); return; } catch (e) { const a = e as ApiError; if (!on) return; if (a.code !== 'pending' && a.code !== 'offline' && a.code !== 'rate') { enter(me); return; } set(a.code === 'offline' ? a.message : 'This page checks by itself every few seconds.'); } if (on) t = window.setTimeout(f, document.hidden ? 30000 : 8000); }; t = window.setTimeout(f, 6000); return () => { on = false; clearTimeout(t); }; }, [me, enter]);
  return <div className="v-card"><Emblem /><h1>Waiting for approval</h1><p>Send this reference to Aura Studio on WhatsApp. Your documents open here as soon as it is approved.</p><output className="v-ref">{me.reference}</output><Help text={`Hi Aura Studio, please approve my document access. Reference: ${me.reference}`} /><p className="v-small">{note}</p></div>;
}
const ENDS: Record<string, [string, string]> = {
  other_browser: ['Access Denied', 'This private document collection is already linked to another browser.\n\nPlease contact Aura Studio for assistance.'],
  removed: ['This browser is no longer registered', 'Your access was reset. Open the private link again to activate it, or contact Aura Studio.'],
  signature: ['This browser is no longer registered', 'Your access was reset. Open the private link again to activate it, or contact Aura Studio.'],
  expired: ['Your access has expired', 'Contact Aura Studio to extend it. Your bookmarks and reading progress are kept.'],
  revoked: ['Access has ended', 'This private link has been closed by Aura Studio.'],
  suspended: ['Access is paused', 'This private link is paused for now. Please contact Aura Studio.'],
  rejected: ['This browser was not approved', 'Please contact Aura Studio for assistance.'],
  invalid: ['This link is not valid', 'Check that you opened the full link from your WhatsApp message, or ask Aura Studio for a new one.'],
};
function End({ code, at, restore }: { code: string; at?: string; restore?: boolean }) {
  const [t, m] = ENDS[code] || ENDS.invalid;
  return <div className="v-card" role="alert"><span className="v-lock"><LuLock /></span><h1>{t}</h1>{m.split('\n\n').map(x => <p key={x}>{x}</p>)}<Help text={`Hi Aura Studio, I need help with my private documents (${t}).`} />{restore && at && <p className="v-small">Did you activate it in this same browser before? <a href={`${API}/restore?r=${encodeURIComponent(at)}`}>Restore my access</a></p>}</div>;
}

/* ---------- Library ---------- */
const thumbs = new Map<string, string>();
/* Covers that are asked for at the same moment travel in one request. */
let asked: { id: string; ok: (b: Blob) => void; no: () => void }[] = [];
function cover(r: Reader, lib: Lib, id: string): Promise<Blob> {
  if (lib.files !== 'drive') return r.call('thumb', { doc: id }, 'blob');
  return new Promise((ok, no) => { asked.push({ id, ok, no: () => no() }); if (asked.length === 1) setTimeout(async () => { const l = asked; asked = []; for (let i = 0; i < l.length; i += 50) { const g = l.slice(i, i + 50); try { const m = new Map<string, string>((await r.call('thumbs', { docs: [...new Set(g.map(x => x.id))] })).covers.map((c: any) => [c.id, c.data])); g.forEach(x => m.has(x.id) ? x.ok(new Blob([unb64(m.get(x.id)!) as BlobPart], { type: 'image/jpeg' })) : x.no()); } catch { g.forEach(x => x.no()); } } }, 80); });
}
function Cover({ r, d, lib }: { r: Reader; d: Doc; lib: Lib }) {
  const [el, seen] = useSeen<HTMLSpanElement>(), [u, set] = useState(thumbs.get(r.me.id + d.id));
  useEffect(() => { if (!seen || u) return; let on = true; cover(r, lib, d.id).then(b => { const x = URL.createObjectURL(b); thumbs.set(r.me.id + d.id, x); if (on) set(x); }).catch(() => {}); return () => { on = false; }; }, [seen, u, r, d.id]);
  return <span ref={el} className="v-cover">{u ? <img src={u} alt="" draggable={false} /> : <i />}</span>;
}
function Library({ r }: { r: Reader }) {
  const [lib, setLib] = useState<Lib | null>(null), [q, setQ] = useState(''), [cat, setCat] = useState(''), [tab, setTab] = useState('all'), [list, setList] = useState(false), [open, setOpen] = useState<{ d: Doc; page?: number } | null>(null), [now, setNow] = useState(Date.now()), [theme, flip] = useTheme();
  const load = useCallback(async () => { try { const l = await r.call('library'); setLib(l); document.title = l.title + ' | Aura Studio'; } catch (e) { if (!['expired', 'revoked', 'suspended', 'removed'].includes((e as ApiError).code)) fail(e); } }, [r]);
  useEffect(() => { load(); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, [load]);
  useEffect(() => { const f = () => { if (!document.hidden && !open) load(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, [load, open]);
  const inCat = useMemo(() => { if (!lib || !cat) return null; const s = new Set([cat]); for (let n = 0; n !== s.size;) { n = s.size; lib.categories.forEach(c => { if (c.parent && s.has(c.parent)) s.add(c.id); }); } return s; }, [lib, cat]);
  if (!lib) return <main className="v-lib wrap"><Skeleton n={8} tall /></main>;
  const names = new Map(lib.categories.map(c => [c.id, c.name])), marks = (id: string) => lib.bookmarks.filter(b => b.doc === id);
  const shown = lib.docs.filter(d => (!q || (d.title + ' ' + (names.get(d.category || '') || '')).toLowerCase().includes(q.toLowerCase())) && (!inCat || inCat.has(d.category || '')) && (tab === 'all' || (tab === 'fav' ? d.favourite : tab === 'marks' ? marks(d.id).length : lib.packages.find(p => p.id === tab)?.docs.includes(d.id))));
  const recent = lib.docs.filter(d => d.openedAt).sort((a, b) => b.openedAt! - a.openedAt!), next = recent.find(d => (d.maxPage || 0) < d.pages) || recent[0];
  const pct = (d: Doc) => Math.min(100, Math.round(100 * (d.maxPage || 0) / d.pages));
  const fav = async (d: Doc) => { setLib({ ...lib, docs: lib.docs.map(x => x.id === d.id ? { ...x, favourite: d.favourite ? 0 : 1 } : x) }); try { await r.call('mark', { doc: d.id, on: !d.favourite }); } catch (e) { fail(e); load(); } };
  if (open) return <DocReader r={r} doc={open.d} start={open.page} lib={lib} onBookmarks={(doc, pages) => setLib(l => l && { ...l, bookmarks: [...l.bookmarks.filter(b => b.doc !== doc), ...pages.map(page => ({ doc, page }))] })} onClose={at => { const id = open.d.id; setOpen(null); if (at) setLib(l => l && { ...l, docs: l.docs.map(x => x.id === id ? { ...x, lastPage: at.page, maxPage: Math.max(x.maxPage || 0, at.max), openedAt: Date.now() } : x) }); setTimeout(load, 1500); }} />;
  const urgent = lib.expiresAt && lib.expiresAt - now < 3 * 864e5;
  return <><header className="v-top wrap"><img src={`../images/logo/aura-studio-primary-${theme === 'dark' ? 'reversed' : 'ink'}.svg`} alt="Aura Studio" /><span className={'v-left' + (urgent ? ' soon' : '')} title={lib.expiresAt ? 'Until ' + dateTime(lib.expiresAt) : ''}><LuClock />{lib.expiresAt ? left(lib.expiresAt, now) : 'Lifetime access'}</span><button className="h-icon" onClick={flip} aria-label={theme === 'dark' ? 'Use light colours' : 'Use dark colours'}>{theme === 'dark' ? <LuSun /> : <LuMoon />}</button></header>
    <main className="v-lib wrap">
      <section className="v-hello"><div><h1>{lib.title}</h1><p>Welcome, {lib.name}. You have {plural(lib.docs.length, 'document')}{recent.length ? `, and you have opened ${recent.length}` : ''}.</p></div>
        {next && <button className="v-next" onClick={() => setOpen({ d: next })}><Cover r={r} d={next} lib={lib} /><span><small>Continue reading</small><b>{next.title}</b><span className="h-bar"><i style={{ width: pct(next) + '%' }} /></span><small>Page {next.lastPage || 1} of {next.pages}</small></span></button>}</section>
      {recent.length > 1 && <section className="v-recent"><h2>Recently opened</h2><div>{recent.slice(0, 6).map(d => <button key={d.id} onClick={() => setOpen({ d })}><b>{d.title}</b><small>{ago(d.openedAt)}, page {d.lastPage || 1} of {d.pages}</small></button>)}</div></section>}
      <div className="v-tools"><label className="h-search"><LuSearch /><input type="search" placeholder="Search documents" aria-label="Search documents" value={q} onChange={e => setQ(e.target.value)} /></label>
        {lib.categories.length > 0 && <select aria-label="Category" value={cat} onChange={e => setCat(e.target.value)}><option value="">All categories</option>{lib.categories.map(c => <option key={c.id} value={c.id}>{c.parent && names.has(c.parent) ? names.get(c.parent) + ' / ' : ''}{c.name}</option>)}</select>}
        <span className="h-seg"><button aria-pressed={!list} aria-label="Grid view" onClick={() => setList(false)}><LuGrid2X2 /></button><button aria-pressed={list} aria-label="List view" onClick={() => setList(true)}><LuList /></button></span></div>
      <div className="v-tabs">{[['all', 'All'], ['fav', 'Favourites'], ['marks', 'Bookmarked'], ...(lib.packages.length > 1 ? lib.packages.map(p => [p.id, p.name]) : [])].map(([k, n]) => <button key={k} className="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>)}</div>
      {!shown.length ? <div className="h-empty"><h3>{lib.docs.length ? 'Nothing matches' : 'No documents yet'}</h3><p>{lib.docs.length ? 'Try another word, category or tab.' : 'Aura Studio has not added documents to this collection yet.'}</p></div>
        : <ul className={list ? 'v-rows' : 'v-grid'}>{shown.map(d => <li key={d.id} className="v-doc"><button className="v-open" onClick={() => setOpen({ d })} aria-label={'Open ' + d.title}><Cover r={r} d={d} lib={lib} /><span className="v-info"><b>{d.title}</b><small>{[names.get(d.category || ''), plural(d.pages, 'page')].filter(Boolean).join(', ')}</small>{pct(d) > 0 && <span className="h-bar" role="img" aria-label={pct(d) + '% read'}><i style={{ width: pct(d) + '%' }} /></span>}{lib.maxViews > 0 && <small>{Math.max(0, lib.maxViews - d.views)} of {lib.maxViews} views left</small>}</span></button>
          <button className="h-icon v-fav" aria-pressed={!!d.favourite} aria-label={(d.favourite ? 'Remove from' : 'Add to') + ' favourites: ' + d.title} onClick={() => fav(d)}><LuHeart /></button>
          {tab === 'marks' && <span className="v-marks">{marks(d.id).map(b => <button key={b.page} className="chip" onClick={() => setOpen({ d, page: b.page })}><LuBookmark />Page {b.page}</button>)}</span>}</li>)}</ul>}
      <footer className="v-foot"><p>Licensed to {lib.name}, {lib.code}. Every page carries your name. Please do not share these documents.</p><Help text={`Hi Aura Studio, this is ${lib.name} (${lib.code}).`} /></footer>
    </main></>;
}
createRoot(document.getElementById('app')!).render(<><App /><Toasts /></>);
