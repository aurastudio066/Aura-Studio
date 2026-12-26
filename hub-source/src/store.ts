/* The admin session, and lists that several pages share. */
import { useCallback, useEffect, useState } from 'react';
import { ApiError, newKey, newSalt, patient, publicKey, saved, send, stretch, type Saved } from './api.ts';
import { fail } from './ui.tsx';

export interface Settings { general: { brand: string; whatsapp: string; welcome: string; template: string; duration: number | null; devices: number; mode: 'auto' | 'approval'; expiresFrom: 'creation' | 'activation' }; security: any; watermark: any }
export interface Me { files: 'drive' | 'r2'; drive: boolean; salt: string; name: string; email: string; totp: boolean; settings: Settings; site: string }
export interface Doc { id: string; title: string; description: string; category_id: string | null; status: string; created_at: number; updated_at: number; version: string; number: number; pages: number; size: number; image_bytes: number; filename: string; versions: number; views: number }
export interface Pack { id: string; name: string; description: string; status: string; expires_at: number | null; created_at: number; documents: string[]; links: number }
export interface Cat { id: string; parent_id: string | null; name: string; sort: number; docs: number }
export interface Cust { id: string; code: string; name: string; email: string; whatsapp: string; status: string; payment_status: string; notes: string; created_at: number; paid: number; links: number; views: number; docs: number; packages: string | null; expires_at: number | null; last_active: number | null }
export interface Link { id: string; ref: string; title: string; status: string; state: string; mode: 'auto' | 'approval'; max_devices: number; max_views: number; expires_from: 'creation' | 'activation'; duration: number | null; expires_at: number | null; first_activated_at: number | null; last_active_at: number | null; created_at: number; customer_id: string; customer: string; code: string; whatsapp: string; docs: number; devices: number; pending: number; views: number; packages: string | null }

/* Your own password, ready to send as a confirmation. */
export const mine = (me: Me, password: string) => stretch(password, me.salt);
export async function fresh(password: string) { if (password.length < 12) throw new Error('Use a password with at least 12 characters.'); if (new Set(password).size < 5) throw new Error('Choose a password that is harder to guess.'); const nextSalt = newSalt(); return { nextSalt, next: await stretch(password, nextSalt) }; }

export const work = { uploading: () => false };                                             // the upload page tells the frame when files are still going up
let me: Saved | undefined, ended: () => void = () => {};
export const onEnded = (f: () => void) => { ended = f; };
export async function restoreSession() { me = await saved.get('admin'); return !!me?.session && (me.expiresAt || 0) > Date.now(); }
export async function signIn(op: 'login' | 'setup', data: any) { const key = await newKey(), salt = op === 'setup' ? newSalt() : (await send('/admin/salt', { email: data.email }, null)).salt; data = { ...data, salt, password: await stretch(data.password, salt) }; const r = await send('/admin/' + op, { ...data, key: await publicKey(key) }, key); me = { id: 'admin', key, session: r.session, expiresAt: r.expiresAt, at: Date.now() }; await saved.put(me); }
export async function signOut() { try { await call('logout'); } catch { /* already ended */ } me = undefined; await saved.drop('admin'); cache.clear(); }
export async function call(op: string, data: object = {}, file?: Uint8Array | null, want: 'json' | 'blob' = 'json'): Promise<any> {
  if (!me) throw new ApiError('session', 'Please sign in.');
  try { return await send('/admin/' + op, data, me.key, me.session, file, want); } catch (e) { if (['session', 'signature'].includes((e as ApiError).code)) { me = undefined; await saved.drop('admin'); cache.clear(); ended(); } throw e; }
}
export const steady = (op: string, data: object = {}, file?: Uint8Array | null) => patient(() => call(op, data, file));

/* Lists are fetched once, shown at once on every page, and refreshed after each change. */
const cache = new Map<string, any>(), listeners = new Map<string, Set<() => void>>();
export async function refresh(...names: string[]) { await Promise.all(names.map(async n => { const [op, key] = LISTS[n]; try { cache.set(n, (await call(op))[key]); listeners.get(n)?.forEach(f => f()); } catch (e) { fail(e); } })); }
const LISTS: Record<string, [string, string]> = { docs: ['documents.list', 'documents'], cats: ['categories.list', 'categories'], packs: ['packages.list', 'packages'], custs: ['customers.list', 'customers'], links: ['links.list', 'links'], devices: ['devices.list', 'devices'], payments: ['payments.list', 'payments'] };
export function useList<T>(name: string): T[] | null {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick(x => x + 1), s = listeners.get(name) || new Set(); listeners.set(name, s); s.add(f); refresh(name); return () => { s.delete(f); }; }, [name]);
  return cache.get(name) ?? null;
}
export function useAsk<T>(op: string, data: object | null = {}): [T | null, () => Promise<void>] {
  const [v, set] = useState<T | null>(null), k = JSON.stringify(data);
  const load = useCallback(async () => { if (k === 'null') return; try { set(await call(op, JSON.parse(k))); } catch (e) { fail(e); } }, [op, k]);
  useEffect(() => { load(); }, [load]); return [v, load];
}
