import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ArrowLeft, Clock, Rotate3d, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, client, useGet, useLive, useMe, useSettings } from '@/lib/api';
import { money, showDay, time } from '@/lib/format';
import { Field, Loading, Oops, useNow, useStored } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import SeatMap from '@/components/app/SeatMap';
import FoodMenu, { basketLines, type Basket } from '@/components/app/FoodMenu';
import type { Booking, Movie, Product, Quote, Screen, Show } from '../../shared/types';

const SeatView = lazy(() => import('@/components/app/SeatView'));
type Status = { taken: string[]; mine: string[]; expiresAt: number };
export const newHold = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Seat holding shared by the public page and the box office. */
export function useSeats(showId: number, hold: string) {
  const path = `/shows/${showId}/seats?hold=${hold}`, key = `show:${showId}`;
  useLive(key);
  const q = useGet<Status>(key, showId ? path : null);
  const [pending, setPending] = useState<string[] | null>(null);
  const mine = pending ?? q.data?.mine;
  const send = useCallback(async (seats: string[]) => {
    setPending(seats);
    try { client.setQueryData([key, path], await api<Status>(`/shows/${showId}/hold`, 'POST', { hold, seats })); }
    catch (e) { toast.error((e as Error).message); await client.invalidateQueries({ queryKey: [key] }); }
    setPending(null);
  }, [key, path, showId, hold]);
  const picked = useMemo(() => new Set(mine ?? []), [mine]);
  const taken = useMemo(() => new Set(q.data?.taken ?? []), [q.data]);
  return { picked, taken, expiresAt: picked.size ? q.data?.expiresAt ?? 0 : 0, busy: !!pending, loaded: !!q.data, send, toggle: (id: string) => { if (!pending) send(picked.has(id) ? [...picked].filter((x) => x !== id) : [...picked, id]); } };
}

export function Bill({ q }: { q: Quote }) {
  const row = (l: string, v: string, cls = '') => <div className={`flex justify-between gap-4 ${cls}`}><dt>{l}</dt><dd className="whitespace-nowrap">{v}</dd></div>;
  const off = q.ticketDiscount + q.foodDiscount - q.pointsValue;
  return <dl className="space-y-1.5">
    {q.seats.length > 0 && row(`Seats ${q.seats.map((s) => s.id).join(', ')}`, money(q.ticketSubtotal))}
    {q.lines.map((l) => <div key={l.productId}>{row(`${l.qty} × ${l.name}`, money(l.qty * l.price))}</div>)}
    {q.fee > 0 && row('Booking fee', money(q.fee))}
    {off > 0 && row(`Code ${q.promo}`, `−${money(off)}`, 'text-success')}
    {q.pointsUsed > 0 && row(`${q.pointsUsed} points`, `−${money(q.pointsValue)}`, 'text-success')}
    {row('Total', money(q.total), 'border-t pt-3 text-xl font-bold')}
    <p className="text-sm text-muted-foreground">Includes {money(q.tax)} tax{q.earns > 0 && `. You’ll earn ${q.earns} points`}</p>
  </dl>;
}

export default function Book() {
  const showId = Number(useParams().showId);
  const [sp, setSp] = useSearchParams();
  const step = sp.get('step') ?? 'seats';
  const go = (s: string) => { setSp({ step: s }); scrollTo(0, 0); };
  const nav = useNavigate();
  const s = useSettings();
  const { user } = useMe();
  const info = useGet<{ show: Show; movie: Movie; screen: Screen }>('shows', `/shows/${showId}`);
  const products = useGet<Product[]>('products', '/products');
  const [first] = useState(newHold);
  const [hold, saveHold] = useStored(`hold-${showId}`, first);
  useEffect(() => { saveHold(hold); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const seats = useSeats(showId, hold);
  const [basket, setBasket] = useStored<Basket>(`basket-${showId}`, {});
  const [last, setLast] = useState<string | null>(null);
  const [view3d, setView3d] = useState(true);
  const [promo, setPromo] = useStored(`promo-${showId}`, '');
  const [code, setCode] = useState(promo);
  const [points, setPoints] = useState(false);
  const [method, setMethod] = useState<'counter' | 'upi'>(s.payments.upi ? 'upi' : 'counter');
  const [who, setWho] = useState({ name: '', email: '', phone: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (user) setWho((w) => ({ name: w.name || user.name, email: w.email || user.email, phone: w.phone || user.phone })); }, [user]);
  const now = useNow();
  const left = Math.max(0, Math.ceil((seats.expiresAt - now) / 1000));
  useEffect(() => { if (seats.expiresAt && left === 0) client.invalidateQueries({ queryKey: [`show:${showId}`] }); }, [left, seats.expiresAt, showId]);
  const cart = { showId, hold, food: basketLines(basket), promo: promo || undefined, points: points && user ? user.points : 0 };
  const ids = [...seats.picked].join();
  const quote = useQuery<Quote, ApiError>({ queryKey: ['quote', cart, ids, user?.id], queryFn: () => api('/quote', 'POST', cart), enabled: seats.picked.size > 0 && !seats.busy, placeholderData: keepPreviousData });
  if (info.error) return <Oops error={info.error} />;
  if (!info.data || !seats.loaded) return <Loading />;
  const { show, movie, screen } = info.data;
  const closed = show.status !== 'scheduled' || show.startsAt < now;
  const none = seats.picked.size === 0;
  const at = none ? 'seats' : step;
  const pay = async (e: FormEvent) => {
    e.preventDefault();
    if (!quote.data) return;
    setBusy(true);
    try {
      const b = await api<Booking>('/bookings', 'POST', { ...cart, ...who, method, expect: quote.data.total });
      ['hold', 'basket', 'promo'].forEach((k) => sessionStorage.removeItem(`${k}-${showId}`));
      client.invalidateQueries();
      nav(`/ticket/${b.code}?new=1`, { replace: true });
    } catch (x) { toast.error((x as Error).message); client.invalidateQueries({ queryKey: ['quote'] }); client.invalidateQueries({ queryKey: [`show:${showId}`] }); setBusy(false); }
  };
  const steps: [string, string][] = [['seats', 'Seats'], ['snacks', 'Snacks'], ['pay', 'Pay']];
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b pb-5">
        <Button variant="ghost" size="icon" aria-label="Back" onClick={() => (at === 'seats' ? nav(`/film/${movie.id}`) : go(at === 'pay' ? 'snacks' : 'seats'))}><ArrowLeft /></Button>
        <div className="mr-auto"><h1 className="text-4xl">{movie.title}</h1><p className="mt-1 text-muted-foreground">{showDay(show.startsAt)}, {time(show.startsAt)}{s.venue.type === 'multi' && `, ${screen.name}`}, {show.format}</p></div>
        <ol className="flex gap-1">{steps.map(([k, n], i) => <li key={k}><button disabled={none && k !== 'seats'} aria-current={k === at ? 'step' : undefined} onClick={() => go(k)} className={`h-9 rounded-full px-4 text-sm font-medium ${k === at ? 'bg-foreground text-background' : 'text-muted-foreground disabled:opacity-50'}`}>{i + 1}. {n}</button></li>)}</ol>
      </div>
      {closed ? <div className="py-20 text-center"><h2 className="text-4xl">{show.status === 'cancelled' ? 'This show was cancelled' : 'This show has started'}</h2><Button asChild className="mt-5"><Link to={`/film/${movie.id}`}>See other times</Link></Button></div> : (
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_22rem]">
          <div className="min-w-0">
            {at === 'seats' && <SeatMap layout={screen.layout} prices={show.prices} taken={seats.taken} picked={seats.picked} onToggle={(id) => { setLast(seats.picked.has(id) ? null : id); seats.toggle(id); }} />}
            {at === 'snacks' && <><h2 className="mb-5 text-4xl">Something to eat?</h2><FoodMenu products={products.data ?? []} basket={basket} onChange={setBasket} /></>}
            {at === 'pay' && (user ? (
              <form id="pay" onSubmit={pay} className="max-w-xl space-y-7">
                <section className="space-y-4"><h2 className="text-4xl">Your details</h2>
                  <Field label="Full name"><input className="field" required autoComplete="name" value={who.name} onChange={(e) => setWho({ ...who, name: e.target.value })} /></Field>
                  <div className="grid gap-4 sm:grid-cols-2"><Field label="Phone"><input className="field" type="tel" required autoComplete="tel" value={who.phone} onChange={(e) => setWho({ ...who, phone: e.target.value })} /></Field><Field label="Email"><input className="field" type="email" autoComplete="email" value={who.email} onChange={(e) => setWho({ ...who, email: e.target.value })} /></Field></div>
                </section>
                <section><h2 className="mb-4 text-4xl">How you’ll pay</h2>
                  <div className="space-y-2" role="radiogroup" aria-label="Payment method">
                    {s.payments.upi && <Radio on={method === 'upi'} set={() => setMethod('upi')} t="UPI now" d="You’ll get a QR code to scan. Staff confirm it when it arrives." />}
                    {s.payments.counter && <Radio on={method === 'counter'} set={() => setMethod('counter')} t="At the box office" d={`Pay when you arrive. Unpaid seats are released ${s.tickets.releaseMinutes} minutes before the show.`} />}
                    {!s.payments.upi && !s.payments.counter && <p>Online booking is closed. Please buy at the box office.</p>}
                  </div>
                </section>
              </form>
            ) : <div className="py-14 text-center"><h2 className="text-4xl">Sign in to finish</h2><p className="mx-auto mt-2 max-w-sm text-muted-foreground">Your seats are held while you do. Your ticket will be saved to your account.</p><Button asChild size="lg" className="mt-6"><Link to={`/login?next=${encodeURIComponent(`/book/${showId}?step=pay`)}`}>Sign in or create an account</Link></Button></div>)}
          </div>
          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            {at === 'seats' && <div className="panel overflow-hidden"><button onClick={() => setView3d(!view3d)} aria-expanded={view3d} className="flex w-full items-center gap-2 px-4 py-3 text-left font-medium"><Rotate3d className="h-5 w-5 text-primary" />{last ? `View from ${last}` : 'View from your seat'}<span className="ml-auto text-sm text-muted-foreground">{view3d ? 'Hide' : 'Show'}</span></button>{view3d && <div className="h-56 border-t bg-black"><Suspense fallback={<Loading />}><SeatView layout={screen.layout} seat={last && seats.picked.has(last) ? last : null} taken={seats.taken} picked={seats.picked} movie={movie} /></Suspense></div>}</div>}
            <div className="panel p-5">
              {none ? <p className="text-muted-foreground">Pick up to {s.tickets.maxSeats} seats. Everything you choose is held for {s.tickets.holdMinutes} minutes.</p> : <>
                <p className={`mb-4 flex items-center gap-2 text-sm font-medium ${left < 60 ? 'text-destructive' : 'text-warning'}`}><Clock className="h-4 w-4" />Held for {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
                {quote.error ? <p className="text-destructive">{quote.error.message}</p> : quote.data ? <Bill q={quote.data} /> : <Loading />}
                {at === 'pay' && <div className="mt-5 space-y-3 border-t pt-4">
                  {promo && quote.data?.promo ? <p className="flex items-center gap-2 text-sm"><Tag className="h-4 w-4" />{promo} applied<button className="ml-auto grid h-8 w-8 place-items-center" aria-label="Remove code" onClick={() => { setPromo(''); setCode(''); }}><X className="h-4 w-4" /></button></p>
                    : <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPromo(code.trim().toUpperCase()); }}><input id="promo" className="field uppercase placeholder:normal-case" placeholder="Promo code" aria-label="Promo code" value={code} onChange={(e) => setCode(e.target.value)} /><Button type="submit" variant="outline" className="h-11">Apply</Button></form>}
                  {promo && quote.data?.promoError && <p className="text-sm text-destructive" role="alert">{quote.data.promoError}</p>}
                  {s.loyalty.enabled && !!user?.points && <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={points} onChange={(e) => setPoints(e.target.checked)} />Use my {user.points} points</label>}
                </div>}
                {at === 'seats' && <Button size="lg" className="mt-5 w-full" disabled={seats.busy} onClick={() => go('snacks')}>Continue</Button>}
                {at === 'snacks' && <Button size="lg" className="mt-5 w-full" onClick={() => go('pay')}>{basketLines(basket).length ? 'Continue' : 'Skip snacks'}</Button>}
                {at === 'pay' && user && (s.payments.upi || s.payments.counter) && <Button form="pay" type="submit" size="lg" className="mt-5 w-full" disabled={busy || !quote.data || (!!promo && !!quote.data.promoError)}>{method === 'upi' ? 'Book and pay by UPI' : 'Book these seats'}</Button>}
              </>}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
const Radio = ({ on, set, t, d }: { on: boolean; set: () => void; t: string; d: string }) => <button type="button" role="radio" aria-checked={on} onClick={set} className={`flex w-full items-start gap-3 rounded-lg border p-4 text-left ${on ? 'border-primary bg-primary-light' : ''}`}><i className={`mt-1 h-4 w-4 shrink-0 rounded-full border-2 ${on ? 'border-primary bg-primary shadow-[inset_0_0_0_2px_hsl(var(--background))]' : 'border-input'}`} /><span><strong className="block">{t}</strong><span className="text-sm text-muted-foreground">{d}</span></span></button>;
