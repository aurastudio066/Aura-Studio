/* The sign-in screen and the start of every private admin page. */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { API, ApiError, configured, patient, send } from './api.ts';
import { call, onEnded, restoreSession, signIn, type Me } from './store.ts';
import { Busy, ConfirmHost, Emblem, Field, Toasts, fail, toast } from './ui.tsx';

function Gate({ setup, done, name }: { setup: boolean; done: () => void; name: string }) {
  const [v, set] = useState({ secret: '', name: '', email: '', password: '', again: '', code: '' }), [totp, setTotp] = useState(false), [err, setErr] = useState(''), f = (k: string) => (e: any) => set({ ...v, [k]: e.target.value });
  const go = async () => { setErr(''); if (setup && v.password !== v.again) return setErr('The two passwords are not the same.'); if (setup && v.password.length < 12) return setErr('Use a password with at least 12 characters.'); try { await signIn(setup ? 'setup' : 'login', { secret: v.secret, name: v.name, email: v.email, password: v.password, code: v.code || undefined }); done(); } catch (e) { const a = e as ApiError; if (a.code === 'totp') setTotp(true); setErr(a.code === 'totp' && !v.code ? '' : a.message); } };
  return <main className="v-gate"><form className="v-card a-login" onSubmit={e => e.preventDefault()}><Emblem lit /><h1>{setup ? 'Set up your dashboard' : name}</h1>{setup && <p>This appears only once. Use the APP_SECRET that you saved in Cloudflare.</p>}
    {setup && <><Field label="Setup key (APP_SECRET)"><input type="password" autoComplete="off" value={v.secret} onChange={f('secret')} required /></Field><Field label="Your name"><input autoComplete="name" value={v.name} onChange={f('name')} required /></Field></>}
    <Field label="Email"><input type="email" autoComplete="username" value={v.email} onChange={f('email')} required /></Field><Field label="Password" hint={setup ? 'At least 12 characters' : undefined}><input type="password" autoComplete={setup ? 'new-password' : 'current-password'} value={v.password} onChange={f('password')} required /></Field>{setup && <Field label="Password again"><input type="password" autoComplete="new-password" value={v.again} onChange={f('again')} required /></Field>}
    {totp && <Field label="6-digit code from your authenticator app"><input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={v.code} onChange={e => set({ ...v, code: e.target.value.replace(/\D/g, '') })} autoFocus /></Field>}{err && <p className="v-err" role="alert">{err}</p>}<Busy type="submit" className="btn btn-primary v-main" go={go}>{setup ? 'Create administrator' : 'Sign in'}</Busy></form></main>;
}
/* Checks the sign-in, then shows the page. Used by the dashboard and by Aura Income. */
export function Entry({ name, children }: { name: string; children: (me: Me, reload: () => Promise<void>) => ReactNode }) {
  const [st, set] = useState<'load' | 'in' | 'login' | 'setup' | 'unset' | 'error'>('load'), [me, setMe] = useState<Me | null>(null), [err, setErr] = useState('');
  const reload = useCallback(async () => { setMe(await call('me')); }, []);
  const boot = useCallback(async () => {
    if (window.top !== window.self) { setErr('Open this page directly in your browser.'); return set('error'); } if (!configured) return set('unset');
    try { if (await restoreSession()) { try { await reload(); return set('in'); } catch (e) { if ((e as ApiError).code !== 'session' && (e as ApiError).code !== 'signature') throw e; } } set((await patient(() => send('/admin/state', {}, null))).needsSetup ? 'setup' : 'login'); } catch (e) { setErr(e instanceof ApiError ? e.message : 'This browser window is blocking storage. Turn off private browsing and try again.'); set('error'); }
  }, [reload]);
  useEffect(() => { onEnded(() => { set('login'); toast('Please sign in again.', 'info'); }); boot(); }, [boot]);
  return <>{st === 'in' && me ? children(me, reload) : st === 'login' || st === 'setup' ? <Gate name={name} setup={st === 'setup'} done={() => reload().then(() => set('in')).catch(fail)} /> : <main className="v-gate"><div className="v-card"><Emblem />{st === 'load' ? <p>Opening…</p> : st === 'unset' ? <><h1>Connect the backend</h1><p>Open <code>data/hub-config.js</code> and put your Cloudflare Worker address in it. The setup guide in the <code>guides</code> folder shows each step.</p></> : <><h1>Could not connect</h1><p>{err}</p><p className="v-small">Backend: {API}</p><button className="btn btn-primary" onClick={() => { set('load'); boot(); }}>Try again</button></>}</div></main>}<Toasts /><ConfirmHost /></>;
}
