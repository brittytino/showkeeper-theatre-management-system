import { useState } from 'react';
import { CalendarPlus, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { act, api, useGet, useSettings } from '@/lib/api';
import { dayName, length, money, plural, relDay, showDay, time, today, tz } from '@/lib/format';
import { Confirm, Empty, Field, Loading, Modal, MoneyInput, Select, Submit, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { addDays, dayRange } from '../../../shared/time';
import { Page } from './Admin';
import type { Movie, Screen, Show } from '../../../shared/types';

function Plan({ films, screens, day, onClose, at }: { films: Movie[]; screens: Screen[]; day: string; onClose: () => void; at?: number }) {
  const s = useSettings();
  const list = films.filter((f) => f.status !== 'archived'), on = screens.filter((x) => x.active);
  const [f, setF] = useState({ movieId: list[0]?.id ?? 0, screenId: at ?? on[0]?.id ?? 0, from: day, days: 1, format: s.tickets.formats[0].name });
  const [times, setTimes] = useState<string[]>(['19:00']), [t, setT] = useState(''), [over, setOver] = useState<Record<string, number>>({}), [busy, setBusy] = useState(false);
  const screen = on.find((x) => x.id === f.screenId), extra = s.tickets.formats.find((x) => x.name === f.format)?.extra ?? 0;
  if (!list.length || !screen) return <p>Add a film and a screen first.</p>;
  const price = (id: string, base: number) => over[id] ?? base + extra;
  return <form className="space-y-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const all = t ? [...times, t] : times; const r = await act(() => api<{ added: number }>('/shows', 'POST', { movieId: f.movieId, screenId: f.screenId, dates: Array.from({ length: f.days }, (_, i) => addDays(f.from, i)), times: all, format: f.format, prices: Object.fromEntries(screen.layout.categories.map((c) => [c.id, price(c.id, c.price)])) }), (x) => `${plural(x.added, 'show')} added`, 'shows'); setBusy(false); if (r) onClose(); }}>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Film"><Select value={f.movieId} onChange={(e) => setF({ ...f, movieId: Number(e.target.value) })}>{list.map((m) => <option key={m.id} value={m.id}>{m.title} ({length(m.duration)})</option>)}</Select></Field>
      <Field label="Screen"><Select value={f.screenId} onChange={(e) => { setF({ ...f, screenId: Number(e.target.value) }); setOver({}); }}>{on.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
      <Field label="First day"><input type="date" className="field" required min={today()} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
      <Field label="Repeat for"><Select value={f.days} onChange={(e) => setF({ ...f, days: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 10, 14, 21, 28].map((n) => <option key={n} value={n}>{plural(n, 'day')}</option>)}</Select></Field>
    </div>
    <div><p className="mb-1.5 text-sm font-medium">Times each day</p><div className="flex flex-wrap items-center gap-2">{times.map((x) => <span key={x} className="chip h-11 bg-accent pl-4 text-base">{x}<button type="button" aria-label={`Remove ${x}`} className="grid h-8 w-8 place-items-center" onClick={() => setTimes(times.filter((y) => y !== x))}><X className="h-4 w-4" /></button></span>)}<input id="show-time" type="time" aria-label="Another time" className="field w-32" value={t} onChange={(e) => setT(e.target.value)} /><Button type="button" variant="outline" className="h-11" onClick={() => { if (t && !times.includes(t)) setTimes([...times, t].sort()); setT(''); }}>Add time</Button></div></div>
    <Field label="Format"><Select value={f.format} onChange={(e) => { setF({ ...f, format: e.target.value }); setOver({}); }}>{s.tickets.formats.map((x) => <option key={x.name} value={x.name}>{x.name}{x.extra ? ` (+${money(x.extra)})` : ''}</option>)}</Select></Field>
    <div className="grid gap-4 sm:grid-cols-3">{screen.layout.categories.map((c) => <Field key={c.id} label={`${c.name} price`}><MoneyInput value={price(c.id, c.price)} onChange={(n) => setOver({ ...over, [c.id]: n })} /></Field>)}</div>
    <Submit busy={busy} disabled={!times.length && !t}>Add to schedule</Submit>
  </form>;
}
const HUE = ['#ffb09b', '#f7d88e', '#b5dcbb', '#a6d3d6', '#f0bcb6', '#d9d3a4'];

export default function Schedule() {
  const { venue, tickets } = useSettings();
  const now = useNow(60_000);
  const [day, setDay] = useState(today()), [add, setAdd] = useState<number | null>(null), [sel, setSel] = useState<Show | null>(null), [prices, setPrices] = useState<Record<string, number>>({});
  const shows = useGet<Show[]>('shows', `/shows?date=${day}`), films = useGet<Movie[]>('movies', '/movies'), screens = useGet<Screen[]>('screens', '/screens');
  if (!films.data || !screens.data) return <Loading />;
  const [d0] = dayRange(day, tz()), list = shows.data ?? [], A = Math.min(9, ...list.map((s) => Math.floor((s.startsAt - d0) / 36e5))), Z = Math.max(24, ...list.map((s) => Math.ceil((s.endsAt - d0) / 36e5)));
  const x = (ms: number) => ((ms - d0) / 36e5 - A) / (Z - A) * 100;
  const colour = (id: number) => HUE[films.data!.findIndex((f) => f.id === id) % HUE.length];
  const cats = sel && screens.data.find((s) => s.id === sel.screenId)?.layout.categories;
  return (
    <Page title="Schedule" hint={`${tickets.turnaroundMinutes} minutes are kept free after each show for cleaning.`} actions={<Button size="lg" onClick={() => setAdd(0)}><CalendarPlus />Add shows</Button>}>
      <div className="mb-5 flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))}><ChevronLeft /></Button><input id="schedule-day" type="date" aria-label="Day" className="field w-44" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} /><Button variant="outline" size="icon" aria-label="Next day" onClick={() => setDay(addDays(day, 1))}><ChevronRight /></Button><span className="ml-2 font-display text-2xl font-extrabold">{relDay(day) === dayName(day) ? dayName(day, { weekday: 'long', day: 'numeric', month: 'long' }) : relDay(day)}</span></div>
      <div className="panel overflow-x-auto"><div className="min-w-[60rem] p-5">
        <div className="relative ml-36 h-6 text-sm text-muted-foreground">{Array.from({ length: Math.ceil((Z - A) / 2) }, (_, i) => A + i * 2).map((h) => <span key={h} className="absolute" style={{ left: `${((h - A) / (Z - A)) * 100}%` }}>{time(d0 + h * 36e5).replace(':00', '')}</span>)}</div>
        {screens.data.filter((s) => s.active || list.some((x) => x.screenId === s.id)).map((sc) => <div key={sc.id} className="flex items-stretch border-t"><button className="w-36 shrink-0 py-3 pr-3 text-left" onClick={() => setAdd(sc.id)} title="Add a show here"><span className="block truncate font-semibold">{sc.name}</span><span className="text-sm text-muted-foreground">{sc.capacity} seats</span></button>
          <div className="relative h-20 flex-1 bg-[repeating-linear-gradient(90deg,hsl(var(--border)/.6)_0_1px,transparent_1px_var(--h))]" style={{ '--h': `${200 / (Z - A)}%` } as React.CSSProperties}>
            {list.filter((s) => s.screenId === sc.id).map((s) => <button key={s.id} onClick={() => { setSel(s); setPrices(s.prices); }} className={`absolute inset-y-2 overflow-hidden rounded-md px-2.5 py-1.5 text-left text-[#12292e] ${s.status === 'cancelled' ? 'line-through opacity-40' : s.endsAt < now ? 'opacity-60' : ''}`} style={{ left: `${x(s.startsAt)}%`, width: `${x(s.endsAt) - x(s.startsAt)}%`, background: colour(s.movieId) }}><span className="block truncate font-semibold leading-tight">{s.movieTitle}</span><span className="block truncate text-sm">{time(s.startsAt)}, {s.sold}/{s.capacity}</span></button>)}
            {day === today() && x(now) > 0 && x(now) < 100 && <i className="absolute inset-y-0 w-0.5 bg-primary" style={{ left: `${x(now)}%` }} />}
          </div></div>)}
        {shows.data && !list.length && <Empty icon={CalendarPlus} title="Nothing scheduled">Add shows for one day or repeat them for weeks.</Empty>}
      </div></div>
      <Modal open={add !== null} onClose={() => setAdd(null)} title="Add shows" hint={`Times are in ${venue.timezone}.`} wide>{add !== null && <Plan films={films.data} screens={screens.data} day={day < today() ? today() : day} at={add || undefined} onClose={() => setAdd(null)} />}</Modal>
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.movieTitle ?? ''} hint={sel ? `${sel.screenName}, ${showDay(sel.startsAt)}, ${time(sel.startsAt)} to ${time(sel.endsAt)}` : ''}>{sel && <>
        <p><strong>{sel.sold}</strong> sold, <strong>{sel.checkedIn}</strong> checked in, {sel.capacity} seats</p>
        {sel.status === 'cancelled' ? <p className="text-destructive">This show is cancelled.</p> : <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api(`/shows/${sel.id}`, 'PATCH', { prices, format: sel.format }), 'Prices changed for new bookings', 'shows')) setSel(null); }}><div className="grid gap-4 sm:grid-cols-2">{cats?.map((c) => <Field key={c.id} label={`${c.name} price`}><MoneyInput value={prices[c.id] ?? 0} onChange={(n) => setPrices({ ...prices, [c.id]: n })} /></Field>)}</div><div className="flex justify-between gap-2"><Submit>Save prices</Submit>{sel.endsAt > now && <Confirm variant="ghost" className="h-11 text-destructive" title="Cancel this show?" body={`${sel.sold ? `Its ${plural(sel.sold, 'sold seat')} will be cancelled and paid bookings marked for refund.` : 'No seats have been sold.'} This cannot be undone.`} action="Cancel show" onConfirm={async () => { await act(() => api<{ bookings: number }>(`/shows/${sel.id}/cancel`, 'POST', {}), (r) => `Show cancelled, ${plural(r.bookings, 'booking')} affected`, 'shows', 'bookings'); setSel(null); }}>Cancel show</Confirm>}</div></form>}
      </>}</Modal>
    </Page>
  );
}
