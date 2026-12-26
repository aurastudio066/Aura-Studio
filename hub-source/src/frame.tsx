/* The one frame around Aura Income and the private documents: two tabs at the top, one sign-in.
   /admin/ and /income/ both open it. The part that is not used yet is not downloaded. */
import { Component, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { LuShieldCheck, LuWallet } from 'react-icons/lu';
import { Entry } from './gate.tsx';
import { signOut, work, type Me } from './store.ts';
import { Skeleton, confirmBox, useTheme } from './ui.tsx';

type Area = 'income' | 'docs';
const Income = lazy(() => import('./income.tsx')), Docs = lazy(() => import('./admin.tsx'));
const MONEY = ['home', 'bills', 'spent', 'report'], hash = () => location.hash.slice(1), areaOf = (h: string): Area => MONEY.includes(h) ? 'income' : 'docs';
const recall = () => { try { return localStorage.getItem('aura-tab') === 'income' ? 'income' : 'docs'; } catch { return 'docs'; } };

export class Guard extends Component<{ children: ReactNode; page: string }, { bad: boolean }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; } componentDidUpdate(p: any) { if (p.page !== (this as any).props.page && this.state.bad) (this as any).setState({ bad: false }); } render() { return this.state.bad ? <div className="h-empty"><h3>This page had a problem</h3><p>Reload it. Your data is safe.</p><button className="btn btn-primary" onClick={() => location.reload()}>Reload</button></div> : (this as any).props.children; } }

export async function leave() {
  if (work.uploading() && !await confirmBox('Stop the upload and sign out?', 'Files that are not finished must be uploaded again.', 'Sign out')) return;
  await signOut(); location.hash = ''; location.reload();
}

function Frame({ me, reload, first }: { me: Me; reload: () => Promise<void>; first: Area | null }) {
  const [area, setArea] = useState<Area>(() => hash() ? areaOf(hash()) : first || recall()), [seen, setSeen] = useState<Area[]>([area]), [theme] = useTheme();
  const at = useRef({ now: area, page: { income: 'home', docs: 'dashboard', [area]: hash() || (area === 'income' ? 'home' : 'dashboard') } as Record<Area, string>, top: { income: 0, docs: 0 } }), go = useRef(0);
  useEffect(() => {
    const f = () => { const h = hash(); if (!h) return; const a = areaOf(h), s = at.current; if (a !== s.now) s.top[s.now] = scrollY; go.current = a !== s.now && h === s.page[a] ? s.top[a] : 0; s.page[a] = h; if (a === s.now) return scrollTo(0, 0); s.now = a; setArea(a); setSeen(l => l.includes(a) ? l : [...l, a]); };
    addEventListener('hashchange', f); return () => removeEventListener('hashchange', f);
  }, []);
  useLayoutEffect(() => { scrollTo(0, go.current); try { localStorage.setItem('aura-tab', area); } catch { /* private mode */ } }, [area]);
  const page = at.current.page, tab = (a: Area, name: string, I: any) => <a href={'#' + page[a]} aria-current={area === a ? 'page' : undefined}><I /><span>{name}</span></a>;
  /* A tab stays as it was left: an open list, a search or an upload is still there when you come back. */
  return <><header className="s-bar"><a className="s-logo" href="../index.html" title="Open the public website"><img src={`../images/logo/aura-studio-primary-${theme === 'dark' ? 'reversed' : 'ink'}.svg`} alt="Aura Studio" /></a><nav className="s-tabs" aria-label="Aura Studio">{tab('income', 'Income', LuWallet)}{tab('docs', 'Secure PDF', LuShieldCheck)}</nav></header>
    {(['income', 'docs'] as Area[]).filter(a => seen.includes(a)).map(a => <div key={a} hidden={area !== a}><Guard page={area}><Suspense fallback={<div className="i-main"><Skeleton /></div>}>{a === 'income' ? <Income active={area === a} /> : <Docs me={me} reload={reload} active={area === a} />}</Suspense></Guard></div>)}</>;
}
export const start = (name: string, first: Area | null) => createRoot(document.getElementById('app')!).render(<Entry name={name}>{(me, reload) => <Frame me={me} reload={reload} first={first} />}</Entry>);
