import { useEffect, useRef, useState } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Banknote, CreditCard, Printer, ShoppingBag, Smartphone, Ticket } from 'lucide-react';
import { act, api, ApiError, useGet, useSettings } from '@/lib/api';
import { date, money, relDay, showDay, time, today, toMinor } from '@/lib/format';
import { Empty, Loading, METHOD, Modal, Tabs, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import SeatMap from '@/components/app/SeatMap';
import FoodMenu, { basketLines, type Basket } from '@/components/app/FoodMenu';
import { Bill, newHold, useSeats } from '../Book';
import { Qr } from '../Ticket';
import { addDays } from '../../../shared/time';
import { Page } from './Admin';
import type { Booking, Order, PayMethod, Product, Quote, Screen, Show } from '../../../shared/types';

function PayButtons({ total, onPay, disabled }: { total: number; onPay: (m: PayMethod) => void; disabled: boolean }) {
  const [cash, setCash] = useState('');
  const change = toMinor(cash) - total;
  return <div className="space-y-3 border-t pt-4">
    <div className="flex items-center gap-3"><label htmlFor="cash-in" className="text-sm">Cash received</label><input id="cash-in" className="field h-10 w-28" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value.replace(/[^\d.]/g, ''))} />{cash && change >= 0 && <span>Change <strong>{money(change)}</strong></span>}</div>
    <div className="grid grid-cols-3 gap-2">{([['cash', Banknote], ['card', CreditCard], ['upi', Smartphone]] as const).map(([m, I]) => <Button key={m} className="h-16 flex-col gap-1" disabled={disabled} onClick={() => { onPay(m); setCash(''); }}><I />{METHOD[m]}</Button>)}</div>
  </div>;
}
/** Printed at 80 mm: one receipt with the QR code for the door. */
function Receipt({ b, o, onClose }: { b?: Booking; o?: Order; onClose: () => void }) {
  const { venue } = useSettings();
  const orders = b ? b.orders : [o!];
  return <Modal open onClose={onClose} title={b ? `Sold: ${b.seats.map((s) => s.id).join(', ')}` : `Order ${o!.token}`} hint="Printing needs a receipt printer set as this device’s printer.">
    <div id="receipt" className="mx-auto w-72 rounded bg-white p-5 text-center text-sm text-black"><p className="font-display text-2xl font-extrabold">{venue.name}</p><p>{venue.address}</p>
      {b && <><hr className="my-3 border-dashed border-black/40" /><p className="font-display text-3xl font-extrabold leading-none">{b.show.movieTitle}</p><p className="mt-1">{date(b.show.startsAt)}, {time(b.show.startsAt)}, {b.show.format}</p><p>{b.show.screenName}</p><p className="my-1 text-2xl font-bold">{b.seats.map((s) => s.id).join(', ')}</p><div className="grid place-items-center"><Qr text={b.code} size={130} /></div><p className="font-bold">{b.code}</p></>}
      {orders.map((x) => <div key={x.id}><hr className="my-3 border-dashed border-black/40" /><p>Snack order</p><p className="font-display text-5xl font-black">{x.token}</p><ul className="text-left">{x.lines.map((l) => <li key={l.productId} className="flex justify-between"><span>{l.qty} × {l.name}</span><span>{money(l.qty * l.price)}</span></li>)}</ul></div>)}
      <hr className="my-3 border-dashed border-black/40" /><p className="flex justify-between text-base font-bold"><span>Total</span><span>{money(b ? b.grandTotal : o!.total)}</span></p><p>{METHOD[(b ?? o!).payMethod]}, {date(Date.now(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>
    <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { const w = open('', '', 'width=380,height=640'); if (!w) return print(); w.document.write(`<title>Receipt</title>${[...document.querySelectorAll('style,link[rel=stylesheet]')].map((x) => x.outerHTML).join('')}<body style="background:#fff">${document.getElementById('receipt')!.outerHTML}`); w.document.close(); setTimeout(() => { w.print(); w.close(); }, 400); }}><Printer />Print</Button><Button onClick={onClose}>Next customer</Button></div>
  </Modal>;
}
const useQuote = (cart: object, on: boolean, extra = '') => useQuery<Quote, ApiError>({ queryKey: ['quote', 'till', cart, extra], queryFn: () => api('/quote?till=1', 'POST', cart), enabled: on, placeholderData: keepPreviousData });

export function BoxOffice() {
  const s = useSettings();
  const now = useNow(20_000);
  const [day, setDay] = useState(today());
  const [id, setId] = useState(0);
  const [hold, setHold] = useState(newHold);
  const shows = useGet<Show[]>('shows', `/shows?date=${day}`);
  const info = useGet<{ show: Show; screen: Screen }>('shows', id ? `/shows/${id}` : null);
  const products = useGet<Product[]>('products', '/products');
  const seats = useSeats(id, hold);
  const [basket, setBasket] = useState<Basket>({}), [food, setFood] = useState(false);
  const [who, setWho] = useState({ name: '', phone: '' }), [code, setCode] = useState('');
  const [busy, setBusy] = useState(false), [done, setDone] = useState<Booking | null>(null);
  const cart = { showId: id, hold, food: basketLines(basket), promo: code || undefined };
  const q = useQuote(cart, seats.picked.size > 0 && !seats.busy, [...seats.picked].join());
  const release = useRef(() => {});
  release.current = () => { if (id && seats.picked.size) api(`/shows/${id}/hold`, 'POST', { hold, seats: [] }).catch(() => {}); };
  useEffect(() => () => release.current(), []);
  const pick = (n: number) => { release.current(); setHold(newHold()); setId(n); };
  const list = (shows.data ?? []).filter((x) => x.status === 'scheduled' && x.endsAt > now);
  const sell = async (method: PayMethod) => {
    setBusy(true);
    const b = await act(() => api<Booking>('/till/bookings', 'POST', { ...cart, ...who, method, expect: q.data!.total }), undefined, 'shows', 'bookings', 'quote', `show:${id}`);
    setBusy(false);
    if (b) { setDone(b); setBasket({}); setWho({ name: '', phone: '' }); setCode(''); setHold(newHold()); setFood(false); }
  };
  return (
    <Page title="Box office" actions={<Tabs label="Day" value={day} onChange={(d) => { setDay(d); pick(0); }} items={[0, 1, 2, 3].map((n) => { const d = addDays(today(), n); return [d, relDay(d)] as [string, string]; })} />}>
      <div className="mb-5 flex gap-2 overflow-x-auto pb-2">{list.map((x) => { const left = x.capacity - x.sold - x.held; return <button key={x.id} aria-pressed={x.id === id} onClick={() => pick(x.id)} className={`min-w-44 shrink-0 rounded-lg border p-3 text-left ${x.id === id ? 'border-primary bg-primary-light' : 'bg-card hover:bg-card-hover'}`}><span className="font-display text-2xl font-extrabold leading-none">{time(x.startsAt)}</span><span className="block truncate font-medium">{x.movieTitle}</span><span className={`text-sm ${left < x.capacity * 0.2 ? 'text-warning' : 'text-muted-foreground'}`}>{s.venue.type === 'multi' && `${x.screenName}, `}{left > 0 ? `${left} left` : 'sold out'}</span></button>; })}{shows.data && !list.length && <p className="py-6 text-muted-foreground">No more shows on this day.</p>}</div>
      {!id ? list.length > 0 && <Empty icon={Ticket} title="Pick a show to start selling" /> : !info.data ? <Loading /> : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] [&>*]:min-w-0">
          <div className="panel min-w-0 p-5">
            <div className="mb-5 w-fit"><Tabs label="Step" value={food ? 'f' : 's'} onChange={(v) => setFood(v === 'f')} items={[['s', 'Seats'], ['f', 'Add snacks']]} /></div>
            {food ? <FoodMenu products={products.data ?? []} basket={basket} onChange={setBasket} /> : <SeatMap layout={info.data.screen.layout} prices={info.data.show.prices} taken={seats.taken} picked={seats.picked} onToggle={seats.toggle} />}
          </div>
          <aside className="panel h-fit space-y-4 p-5 xl:sticky xl:top-8">
            <div><h2 className="text-3xl">{info.data.show.movieTitle}</h2><p className="mt-1 text-muted-foreground">{showDay(info.data.show.startsAt)}, {time(info.data.show.startsAt)}</p></div>
            {!seats.picked.size ? <p className="text-muted-foreground">Tap seats to add them.</p> : q.error ? <p className="text-destructive">{q.error.message}</p> : q.data && <>
              <Bill q={q.data} />
              <input id="till-name" className="field" placeholder="Name (optional)" aria-label="Customer name" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} />
              <input id="till-phone" className="field" placeholder="Phone, to earn points" aria-label="Customer phone" value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} />
              <input id="till-promo" className="field" placeholder="Promo code" aria-label="Promo code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />{code && q.data.promoError && <p className="text-sm text-destructive">{q.data.promoError}</p>}
              <PayButtons total={q.data.total} onPay={sell} disabled={busy || seats.busy || q.isFetching || (!!code && !!q.data.promoError)} />
            </>}
          </aside>
        </div>
      )}
      {done && <Receipt b={done} onClose={() => setDone(null)} />}
    </Page>
  );
}

export function Counter() {
  const products = useGet<Product[]>('products', '/products');
  const [basket, setBasket] = useState<Basket>({}), [name, setName] = useState(''), [code, setCode] = useState('');
  const [busy, setBusy] = useState(false), [done, setDone] = useState<Order | null>(null);
  const cart = { food: basketLines(basket), promo: code || undefined };
  const q = useQuote(cart, cart.food.length > 0);
  if (!products.data) return <Loading />;
  const sell = async (method: PayMethod) => { setBusy(true); const o = await act(() => api<Order>('/till/orders', 'POST', { ...cart, method, customer: name, expect: q.data!.total }), undefined, 'orders', 'products', 'quote'); setBusy(false); if (o) { setDone(o); setBasket({}); setName(''); setCode(''); } };
  return (
    <Page title="Snack counter">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] [&>*]:min-w-0">
        <FoodMenu products={products.data} basket={basket} onChange={setBasket} />
        <aside className="panel h-fit space-y-4 p-5 xl:sticky xl:top-8">
          {!cart.food.length ? <Empty icon={ShoppingBag} title="New order">Add items from the menu.</Empty> : q.error ? <p className="text-destructive">{q.error.message}</p> : q.data && <><Bill q={q.data} /><input id="order-name" className="field" placeholder="Name (optional)" aria-label="Customer name" value={name} onChange={(e) => setName(e.target.value)} /><input id="order-promo" className="field" placeholder="Promo code" aria-label="Promo code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />{code && q.data.promoError && <p className="text-sm text-destructive">{q.data.promoError}</p>}<PayButtons total={q.data.total} onPay={sell} disabled={busy || q.isFetching || (!!code && !!q.data.promoError)} /><Button variant="ghost" className="w-full" onClick={() => setBasket({})}>Clear order</Button></>}
        </aside>
      </div>
      {done && <Receipt o={done} onClose={() => setDone(null)} />}
    </Page>
  );
}
