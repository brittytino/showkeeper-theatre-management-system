import { useEffect, useRef } from 'react';
import { ChefHat, Undo2 } from 'lucide-react';
import { act, api, useGet, useMe } from '@/lib/api';
import { showDay, time } from '@/lib/format';
import { Confirm, Empty, Loading, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { Page } from './Admin';
import type { Order, Product } from '../../../shared/types';

const NEXT: Record<string, [string, string]> = { new: ['preparing', 'Start'], preparing: ['ready', 'Ready'], ready: ['done', 'Handed over'] };
export default function Kitchen() {
  const { can } = useMe();
  const now = useNow(10_000);
  const q = useGet<Order[]>('orders', '/orders', { every: 30_000 });
  const products = useGet<Product[]>('products', '/admin/products');
  const known = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const ids = new Set(q.data.map((o) => o.id));
    if (known.current && q.data.some((o) => o.status === 'new' && !known.current!.has(o.id))) { try { const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(0.2, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.5); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.5); o.onended = () => a.close(); } catch { /* no audio */ } }
    known.current = ids;
  }, [q.data]);
  if (!q.data) return <Loading />;
  const later = q.data.filter((o) => o.status === 'new' && o.dueAt - now > 40 * 60_000), due = q.data.filter((o) => !later.includes(o));
  const move = (o: Order, status: string) => act(() => api(`/orders/${o.id}/status`, 'POST', { status }), undefined, 'orders');
  const card = (o: Order) => {
    const wait = Math.floor((now - Math.max(o.createdAt, o.dueAt - 10 * 60_000)) / 60_000), late = o.status !== 'ready' && wait >= 10;
    return <li key={o.id} className={`panel p-4 ${late ? 'border-destructive' : ''}`}>
      <div className="flex items-baseline justify-between gap-2"><span className="font-display text-5xl font-black leading-none">{o.token}</span><span className={`text-sm ${late ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>{o.dueAt > now ? `for ${time(o.dueAt)}` : wait < 1 ? 'just now' : `${wait} min`}</span></div>
      {o.channel === 'seat' && <p className="mt-2 rounded bg-secondary px-2 py-1 font-semibold text-secondary-foreground">Take to {o.screenName}, {o.seat}. Collect payment</p>}
      <ul className="my-3 space-y-0.5 text-lg">{o.lines.map((l) => <li key={l.productId}><strong>{l.qty}</strong> {l.name}</li>)}</ul>
      {o.customer && <p className="mb-2 text-sm text-muted-foreground">{o.customer}</p>}
      <div className="flex gap-2"><Button className="flex-1" onClick={() => move(o, NEXT[o.status][0])}>{NEXT[o.status][1]}</Button>{o.status !== 'new' && <Button variant="outline" size="icon" aria-label="Move back" onClick={() => move(o, o.status === 'ready' ? 'preparing' : 'new')}><Undo2 /></Button>}{o.status !== 'ready' && <Confirm variant="ghost" title={`Cancel order ${o.token}?`} body="Items go back into stock. If it was paid, a refund is flagged for the box office." action="Cancel order" onConfirm={() => move(o, 'cancelled')}>Cancel</Confirm>}</div>
    </li>;
  };
  const cols: [string, string][] = [['new', 'To make'], ['preparing', 'Making'], ['ready', 'Ready']];
  return (
    <Page title="Kitchen" hint="Moving an order to Ready puts its number on the pickup display.">
      <div className="grid gap-6 md:grid-cols-3">{cols.map(([k, n]) => { const l = due.filter((o) => o.status === k); return <section key={k}><h2 className="mb-3 flex items-baseline gap-2 text-3xl">{n}<span className="text-xl text-muted-foreground">{l.length}</span></h2>{l.length ? <ul className="space-y-3">{l.map(card)}</ul> : <Empty icon={ChefHat} title="Clear" />}</section>; })}</div>
      {later.length > 0 && <section className="mt-9"><h2 className="mb-3 text-3xl">Later today and beyond</h2><ul className="panel divide-y">{later.map((o) => <li key={o.id} className="flex flex-wrap items-center gap-4 px-4 py-3"><strong>#{o.token}</strong><span className="flex-1">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}</span><span className="text-muted-foreground">{showDay(o.dueAt)}, {time(o.dueAt)}</span></li>)}</ul></section>}
      {can('kitchen') && products.data && <section className="mt-9"><h2 className="mb-1 text-3xl">Run out of something?</h2><p className="mb-3 text-muted-foreground">Turn it off here and it leaves the menu boards, website and tills at once.</p><div className="flex flex-wrap gap-2">{products.data.map((p) => <button key={p.id} aria-pressed={p.available} onClick={() => act(() => api(`/products/${p.id}/stock`, 'PATCH', { available: !p.available }), `${p.name} is ${p.available ? 'off' : 'back on'}`, 'products')} className={`h-10 rounded-full border px-4 text-sm font-medium ${p.available ? 'bg-card' : 'bg-destructive text-destructive-foreground line-through'}`}>{p.name}{p.stock !== null && ` (${p.stock})`}</button>)}</div></section>}
    </Page>
  );
}
