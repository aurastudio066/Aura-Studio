/* Connecting the owner's Google Drive. */
import { useState } from 'react';
import { LuHardDrive } from 'react-icons/lu';
import { call, useAsk, type Me } from './store.ts';
import { Busy, Field, size, toast } from './ui.tsx';

/* The key box is plain text drawn as dots: Chrome puts the saved admin sign-in into any real password box. */
const SCRIPT = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/;

export function DriveBox({ me, reload, done }: { me: Me; reload: () => Promise<void>; done?: () => void }) {
  const [url, setUrl] = useState(''), [key, setKey] = useState('');
  return <section className="a-panel a-urgent"><h2>{me.drive ? 'Connect a different script' : 'Connect your Google Drive'}</h2><p>Your PDFs are kept in a private folder in your own Google Drive. Paste the two values from Google Apps Script. The setup guide shows where to find them.</p>
    <div className="a-form"><Field label="Web app address" hint={url && !SCRIPT.test(url) ? <b className="v-err">This is not the script address. It starts with https://script.google.com/macros/s/ and ends with /exec</b> : 'Starts with https://script.google.com and ends with /exec'}><input type="url" name="script-address" placeholder="https://script.google.com/macros/s/…/exec" value={url} onChange={e => setUrl(e.target.value.trim())} autoComplete="off" spellCheck={false} /></Field><Field label="Connection key" hint="Shown in the log after you run setup"><input type="text" name="script-key" className="h-secret" value={key} onChange={e => setKey(e.target.value.trim())} autoComplete="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true" /></Field></div>
    <Busy disabled={!SCRIPT.test(url) || key.length < 20} go={async () => { await call('drive.connect', { url, key }); toast('Google Drive is connected'); await reload(); done?.(); }}><LuHardDrive />Connect</Busy></section>;
}
export function DriveInfo({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [d] = useAsk<any>('drive.info'), [again, setAgain] = useState(false);
  if (again) return <DriveBox me={me} reload={reload} done={() => setAgain(false)} />;
  return <section className="a-panel"><h2>Google Drive</h2>{!d ? <p>Checking the connection…</p> : <><p>Connected. {size(d.used)} of {size(d.limit)} used in this Google account, together with Gmail and Photos.{d.waiting ? ` ${d.waiting} deleted files are still being moved to the bin.` : ''} Deleted files stay in the Drive bin for 30 days. Empty the bin to get the space back sooner.</p><span className="h-bar"><i style={{ width: 100 * d.used / d.limit + '%' }} /></span></>}<button className="btn btn-line" onClick={() => setAgain(true)}>Connect a different script</button></section>;
}
