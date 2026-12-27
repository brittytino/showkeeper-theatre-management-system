import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { setFormat } from '@/lib/format';
import { Mark } from '@/components/app/Shell';
import type { DisplayState } from '../../../shared/types';
import Stage from './Stage';

const KEY = 'showkeeper-display-token';
/** Open this page full screen on any TV, stick or tablet. It pairs by code, then follows whatever Signage tells it, and keeps showing the last state if the network drops. */
export default function Display() {
  const [st, setSt] = useState<DisplayState | null>(null);
  const [offline, setOffline] = useState(false);
  const [flash, setFlash] = useState(false);
  const seen = useRef<number | null>(null);
  const offset = useRef(0);
  useEffect(() => {
    let dead = false, es: EventSource | null = null, timer = 0, busy = false, again = false;
    let token = '';
    try { token = localStorage.getItem(KEY) ?? ''; } catch { /* storage blocked: pairs again after a reload */ }
    const load = async () => {
      if (busy) { again = true; return; }
      busy = true;
      try {
        if (!token) { const r = await fetch('/api/display/register', { method: 'POST' }); if (!r.ok) throw new Error(); token = (await r.json()).token; try { localStorage.setItem(KEY, token); } catch { /* storage blocked */ } }
        const r = await fetch('/api/display/state', { headers: { 'X-Display-Token': token } });
        if (r.status === 404) { token = ''; seen.current = null; throw new ApiError(404, ''); }
        if (!r.ok) throw new Error();
        const s = (await r.json()) as DisplayState;
        if (dead) return;
        if (s.settings) setFormat(s.settings);
        offset.current = s.now - Date.now();
        if (seen.current !== null && s.identify && s.identify !== seen.current) { setFlash(true); setTimeout(() => setFlash(false), 6000); }
        if (s.paired) seen.current = s.identify ?? 0;
        setSt((p) => (p && p.paired && JSON.stringify({ ...p, now: 0, display: { ...p.display, lastSeen: 0 } }) === JSON.stringify({ ...s, now: 0, display: { ...s.display, lastSeen: 0 } }) ? p : s));
        setOffline(false);
      } catch (e) { if (!dead) { if (e instanceof ApiError) setTimeout(load, 500); else setOffline(true); } }
      busy = false;
      if (again) { again = false; load(); }
    };
    load();
    const poll = setInterval(load, 20_000);
    es = new EventSource('/api/events?topics=signage,shows,orders,products,settings');
    es.onmessage = () => { clearTimeout(timer); timer = window.setTimeout(load, 250); };
    es.onopen = () => load();
    let lock: { release: () => Promise<void> } | undefined;
    const wake = () => { (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {}); };
    wake(); document.addEventListener('visibilitychange', wake);
    return () => { dead = true; clearInterval(poll); clearTimeout(timer); es?.close(); lock?.release(); document.removeEventListener('visibilitychange', wake); };
  }, []);
  return (
    <div className="fixed inset-0 cursor-none bg-[#0c1f23] text-[#f3efe4]" onDoubleClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
      {st?.paired ? <Stage st={st} offset={offset.current} /> : (
        <div className="dark grid h-full place-items-center p-8 text-center"><div><div className="mx-auto mb-8 grid w-fit scale-[2] place-items-center"><Mark /></div>
          {st ? <><p className="text-[clamp(1.1rem,2.4vw,2.2rem)] text-[#9fb5b4]">In the staff area, open Signage, choose Add display and enter</p><p className="my-6 font-display text-[clamp(5rem,20vw,18rem)] font-black leading-none" data-testid="pair-code">{st.code!.slice(0, 3)} {st.code!.slice(3)}</p><p className="text-[#9fb5b4]">Double-tap for full screen</p></> : <p className="text-2xl text-[#9fb5b4]">{offline ? 'Looking for the theatre server…' : 'Starting…'}</p>}</div></div>
      )}
      {flash && <div className="absolute inset-0 grid place-items-center bg-[#f7cd6b] text-center text-[#12292e]"><p className="font-display text-[14vw] font-black leading-none">{st?.display?.name}</p></div>}
      {offline && st && <span className="absolute bottom-3 right-3 h-3 w-3 rounded-full bg-[#ff7d5e]" title="Reconnecting" />}
    </div>
  );
}
