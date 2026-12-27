import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { act, api } from '@/lib/api';
import { date, time } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Page } from './Admin';
import type { Booking } from '../../../shared/types';

type Result = { result: 'ok' | 'used' | 'unpaid' | 'cancelled' | 'early' | 'late' | 'unknown'; booking?: Booking };
const SAY: Record<Result['result'], [string, string]> = { ok: ['Welcome in', 'bg-success text-success-foreground'], used: ['Already used', 'bg-destructive text-destructive-foreground'], unpaid: ['Payment due', 'bg-secondary text-secondary-foreground'], cancelled: ['Cancelled', 'bg-destructive text-destructive-foreground'], early: ['Too early', 'bg-secondary text-secondary-foreground'], late: ['Show is over', 'bg-destructive text-destructive-foreground'], unknown: ['Not a ticket', 'bg-destructive text-destructive-foreground'] };

export default function Gate() {
  const [code, setCode] = useState(''), [res, setRes] = useState<Result | null>(null), [cam, setCam] = useState(false), [err, setErr] = useState('');
  const video = useRef<HTMLVideoElement>(null), last = useRef({ c: '', at: 0 }), input = useRef<HTMLInputElement>(null);
  const check = useCallback(async (c: string) => {
    if (!c.trim() || (last.current.c === c && Date.now() - last.current.at < 4000)) return;
    last.current = { c, at: Date.now() };
    const r = await act(() => api<Result>('/gate', 'POST', { code: c }), undefined, 'shows');
    if (r) { setRes(r); navigator.vibrate?.(r.result === 'ok' ? 60 : [80, 60, 80]); }
    setCode(''); input.current?.focus();
  }, []);
  useEffect(() => {
    if (!cam) return;
    let stop = false, stream: MediaStream | undefined;
    (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error('The camera only works over HTTPS or on this computer itself. Type the code, or use a USB scanner.');
        const { default: jsQR } = await import('jsqr');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        const v = video.current!; v.srcObject = stream; await v.play();
        const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
        const scan = () => { if (stop) return; if (v.videoWidth) { const k = Math.min(1, 640 / v.videoWidth); c.width = v.videoWidth * k; c.height = v.videoHeight * k; g.drawImage(v, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height), hit = jsQR(d.data, d.width, d.height); if (hit?.data) check(hit.data); } setTimeout(scan, 160); };
        scan();
      } catch (e) { if (!stop) { setErr((e as Error).message); setCam(false); } }
    })();
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [cam, check]);
  const b = res?.booking;
  return (
    <Page title="Door check" hint="Scan the ticket, or type its eight-letter code. USB scanners work too.">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); last.current.c = ''; check(code); }}><input ref={input} id="gate-code" autoFocus autoComplete="off" className="field h-14 font-display text-3xl font-extrabold uppercase" aria-label="Ticket code" placeholder="Code" value={code} onChange={(e) => setCode(e.target.value)} /><Button type="submit" className="h-14 px-7 text-base">Check</Button></form>
          <Button variant="outline" size="lg" onClick={() => { setErr(''); setCam(!cam); }}>{cam ? <CameraOff /> : <Camera />}{cam ? 'Stop camera' : 'Use camera'}</Button>
          {err && <p role="alert" className="text-destructive">{err}</p>}
          {cam && <video ref={video} muted playsInline className="aspect-square w-full rounded-lg bg-black object-cover" />}
        </div>
        <div aria-live="assertive" className={`grid min-h-80 content-center rounded-lg p-8 ${res ? SAY[res.result][1] : 'panel text-muted-foreground'}`}>
          {!res ? <p className="text-center text-lg">Ready for the next guest</p> : <>
            <p className="font-display text-7xl font-black leading-none">{SAY[res.result][0]}</p>
            {b && <div className="mt-5 space-y-1 text-xl"><p className="text-3xl font-bold">{b.show.screenName}, {b.seats.map((s) => s.id).join(', ')}</p><p>{b.show.movieTitle}</p><p>{date(b.show.startsAt)}, {time(b.show.startsAt)}</p><p>{b.name}, {b.seats.length} {b.seats.length === 1 ? 'guest' : 'guests'}</p>{res.result === 'used' && <p>Checked in at {time(b.checkedInAt!)}</p>}{res.result === 'unpaid' && <p>Send to the box office to pay</p>}{res.result === 'early' && <p>Entry opens 90 minutes before the show</p>}</div>}
          </>}
        </div>
      </div>
    </Page>
  );
}
