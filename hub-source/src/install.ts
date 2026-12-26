/* Chrome and Edge offer to install a page as an app. The offer is kept until the owner presses our own button. */
import { useEffect, useState } from 'react';
let offer: any = null; const wake = new Set<() => void>(), tell = () => wake.forEach(f => f());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; tell(); });
addEventListener('appinstalled', () => { offer = null; tell(); });
export function useInstall(): (() => void) | null {
  const [, t] = useState(0); useEffect(() => { const f = () => t(x => x + 1); wake.add(f); return () => { wake.delete(f); }; }, []);
  return offer && (() => { const o = offer; offer = null; tell(); o.prompt(); });
}
