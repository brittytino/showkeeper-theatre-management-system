import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Brush, Megaphone, MonitorOff } from 'lucide-react';
import { act, api, useGet, useMe, useSettings } from '@/lib/api';
import { date, money, plural, time, today } from '@/lib/format';
import { Field, Loading, Modal, Submit, Toggle, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { Page } from './Admin';
import type { Booking, Broadcast, Display, Order, Product, Report, Screen, Show } from '../../../shared/types';

function BroadcastButton() {
  const { can } = useMe();
  const q = useGet<{ broadcast: Broadcast | null }>('broadcast', '/broadcast');
  const [open, setOpen] = useState(false), [msg, setMsg] = useState(''), [em, setEm] = useState(false);
  const b = q.data?.broadcast;
  if (b) return <div role="status" className={`flex items-center gap-3 rounded-md px-4 py-2 font-medium ${b.level === 'emergency' ? 'bg-destructive text-destructive-foreground' : 'bg-secondary text-secondary-foreground'}`}><Megaphone className="h-5 w-5 shrink-0" />{b.message}{can('signage') && <button className="underline underline-offset-4" onClick={() => act(() => api('/broadcast', 'PUT', { message: '', level: 'info' }), 'Broadcast cleared', 'broadcast')}>Clear</button>}</div>;
  if (!can('signage')) return null;
  return <><Button variant="outline" onClick={() => setOpen(true)}><Megaphone />Broadcast</Button><Modal open={open} onClose={() => setOpen(false)} title="Message every display" hint="It appears on all paired screens straight away and stays until you clear it."><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api('/broadcast', 'PUT', { message: msg, level: em ? 'emergency' : 'info' }), 'Now on every display', 'broadcast')) { setOpen(false); setMsg(''); } }}><Field label="Message"><textarea className="field" required maxLength={300} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="The 7 pm show starts ten minutes late" /></Field><Toggle on={em} onChange={setEm} label="Emergency" hint="Replaces everything on screen with a red notice" /><Submit>Show it now</Submit></form></Modal></>;
}

export default function Tonight() {
  const { can } = useMe();
  const { tickets } = useSettings();
  const now = useNow(15_000), day = today();
  const shows = useGet<Show[]>('shows', `/shows?date=${day}`), screens = useGet<Screen[]>('screens', '/screens');
  const rep = useGet<Report>('bookings', can('reports') ? `/reports?from=${day}&to=${day}` : null, { every: 60_000 });
  const displays = useGet<Display[]>('displays', can('signage') ? '/displays' : null, { every: 30_000 });
  const products = useGet<Product[]>('products', can('counter') ? '/admin/products' : null);
  const orders = useGet<Order[]>('orders', can('counter') ? '/orders' : null);
  const refunds = useGet<Booking[]>('bookings', can('bookings') ? '/bookings?filter=refunds' : null);
  if (!shows.data || !screens.data) return <Loading />;
  const live = shows.data.filter((s) => s.status === 'scheduled');
  const off = displays.data?.filter((d) => !d.online) ?? [], low = products.data?.filter((p) => p.stock !== null && p.stock <= p.lowStock) ?? [];
  const todo = [
    ...off.map((d) => ({ k: `d${d.id}`, i: MonitorOff, t: `${d.name} is offline`, to: '/admin/signage' })),
    ...low.map((p) => ({ k: `p${p.id}`, i: AlertTriangle, t: p.stock ? `${p.name}: ${p.stock} left` : `${p.name} has sold out`, to: can('programme') ? '/admin/menu' : '/admin/counter' })),
    ...(refunds.data?.length ? [{ k: 'r', i: AlertTriangle, t: `${plural(refunds.data.length, 'refund')} to settle`, to: '/admin/bookings?filter=refunds' }] : []),
  ];
  const stat = (l: string, v: string, n?: string) => <div className="flex-1 lg:min-w-36"><p className="text-sm text-muted-foreground">{l}</p><p className="font-display text-4xl font-extrabold leading-none sm:text-5xl">{v}</p>{n && <p className="mt-1 text-sm text-muted-foreground">{n}</p>}</div>;
  const sold = live.reduce((a, s) => a + s.sold, 0), cap = live.reduce((a, s) => a + s.capacity, 0);
  return (
    <Page title="Tonight" hint={`${date(now, { weekday: 'long', day: 'numeric', month: 'long' })}, ${time(now)}`} actions={<BroadcastButton />}>
      <div className="panel grid grid-cols-2 gap-x-8 gap-y-5 p-5 lg:flex lg:p-6">
        {rep.data && stat('Taken today', money(rep.data.tickets + rep.data.food), `${money(rep.data.tickets)} tickets, ${money(rep.data.food)} food`)}
        {stat('Seats sold for today', String(sold), cap ? `${Math.round((sold / cap) * 100)}% of ${cap}` : 'No shows')}
        {stat('Through the door', String(live.reduce((a, s) => a + s.checkedIn, 0)))}
        {orders.data && stat('Orders open', String(orders.data.filter((o) => ['new', 'preparing'].includes(o.status)).length), `${orders.data.filter((o) => o.status === 'ready').length} ready`)}
      </div>
      {todo.length > 0 && <ul className="mt-4 flex flex-wrap gap-2">{todo.map(({ k, i: I, t, to }) => <li key={k}><Link to={to} className="flex items-center gap-2 rounded-full bg-secondary-light px-4 py-2 text-sm font-medium text-warning"><I className="h-4 w-4" />{t}</Link></li>)}</ul>}
      <h2 className="mb-4 mt-9 text-3xl">On the floor</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {screens.data.filter((s) => s.active).map((sc) => {
          const mine = live.filter((s) => s.screenId === sc.id), on = mine.find((s) => s.startsAt <= now && s.endsAt > now), next = mine.find((s) => s.startsAt > now);
          const dirty = mine.filter((s) => s.endsAt <= now && !s.cleanedAt).pop(), show = on ?? next;
          return (
            <section key={sc.id} className="panel flex flex-col p-5">
              <div className="flex items-center justify-between"><h3 className="font-semibold">{sc.name}</h3><span className={`chip ${on ? 'bg-primary-light text-primary' : dirty ? 'bg-secondary-light text-warning' : 'bg-success-light text-success'}`}>{on ? 'Playing' : dirty ? 'Needs cleaning' : 'Ready'}</span></div>
              {show ? <>
                <p className="mt-3 font-display text-4xl font-extrabold leading-none">{show.movieTitle}</p>
                <p className="mt-1.5 text-muted-foreground">{on ? `Ends ${time(on.endsAt)}` : `Starts ${time(show.startsAt)}`}{!on && show.startsAt - now < tickets.turnaroundMinutes * 60_000 ? ', doors open' : ''}</p>
                {on && <div className="mt-3 h-1.5 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${((now - on.startsAt) / (on.endsAt - on.startsAt)) * 100}%` }} /></div>}
                <p className="mt-3"><strong>{show.sold}</strong> of {show.capacity} sold, <strong>{show.checkedIn}</strong> in</p>
                {on && next && <p className="mt-1 text-sm text-muted-foreground">Then {next.movieTitle}, {time(next.startsAt)}</p>}
              </> : <p className="mt-3 text-muted-foreground">Nothing more today</p>}
              {dirty && !on && <Button className="mt-4 self-start" variant="secondary" onClick={() => act(() => api(`/shows/${dirty.id}/clean`, 'POST', {}), `${sc.name} is ready`, 'shows')}><Brush />Mark as cleaned</Button>}
            </section>
          );
        })}
      </div>
    </Page>
  );
}
