/* Connecting the owner's Google Drive. */
import { useState } from 'react';
import { LuHardDrive } from 'react-icons/lu';
import { call, useAsk, type Me } from './store.ts';
import { Busy, Field, size, toast } from './ui.tsx';

export function DriveBox({ me, reload, done }: { me: Me; reload: () => Promise<void>; done?: () => void }) {
  const [url, setUrl] = useState(''), [key, setKey] = useState('');
  return <section className="a-panel a-urgent"><h2>{me.drive ? 'Connect a different script' : 'Connect your Google Drive'}</h2><p>Your PDFs are kept in a private folder in your own Google Drive. Paste the two values from Google Apps Script. The setup guide shows where to find them.</p>
    <div className="a-form"><Field label="Web app address" hint="Starts with https://script.google.com and ends with /exec"><input value={url} onChange={e => setUrl(e.target.value.trim())} autoComplete="off" /></Field><Field label="Connection key" hint="Shown in the log after you run setup"><input type="password" value={key} onChange={e => setKey(e.target.value.trim())} autoComplete="off" /></Field></div>
    <Busy disabled={!url || !key} go={async () => { await call('drive.connect', { url, key }); toast('Google Drive is connected'); await reload(); done?.(); }}><LuHardDrive />Connect</Busy></section>;
}
export function DriveInfo({ me, reload }: { me: Me; reload: () => Promise<void> }) {
  const [d] = useAsk<any>('drive.info'), [again, setAgain] = useState(false);
  if (again) return <DriveBox me={me} reload={reload} done={() => setAgain(false)} />;
  return <section className="a-panel"><h2>Google Drive</h2>{!d ? <p>Checking the connection…</p> : <><p>Connected. {size(d.used)} of {size(d.limit)} used in this Google account, together with Gmail and Photos.{d.waiting ? ` ${d.waiting} deleted files are still being moved to the bin.` : ''} Deleted files stay in the Drive bin for 30 days. Empty the bin to get the space back sooner.</p><span className="h-bar"><i style={{ width: 100 * d.used / d.limit + '%' }} /></span></>}<button className="btn btn-line" onClick={() => setAgain(true)}>Connect a different script</button></section>;
}
