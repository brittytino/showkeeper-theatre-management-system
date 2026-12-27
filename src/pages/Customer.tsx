import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { ShoppingBag, Ticket as TicketIcon } from 'lucide-react';
import { act, api, ApiError, client, useGet, useLive, useMe, useSettings } from '@/lib/api';
import { money, showDay, time } from '@/lib/format';
import { Empty, Field, Loading, PayChip, Select, Submit, Tabs, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import FoodMenu, { basketLines, type Basket } from '@/components/app/FoodMenu';
import Poster from '@/components/app/Poster';
import { signOut } from '@/components/app/Shell';
import { Bill } from './Book';
import type { Booking, Product, Quote, User } from '../../shared/types';

export function Login() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { user } = useMe();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', remember: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const raw = sp.get('next') ?? '', next = /^\/(?![/\\])/.test(raw) ? raw : '';
  if (user && !busy) return <Navigate to={next || (user.role === 'customer' ? '/' : '/admin')} replace />;
  const go = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await api<{ user: User }>(mode === 'in' ? '/login' : '/signup', 'POST', f);
      client.setQueryData(['me', '/me'], r); client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
      nav(next || (r.user.role === 'customer' ? '/' : '/admin'), { replace: true });
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-5xl font-black">{mode === 'in' ? 'Welcome back' : 'Create your account'}</h1>
      <div className="my-6 w-fit"><Tabs label="Account" value={mode} onChange={(m) => { setMode(m); setErr(''); }} items={[['in', 'Sign in'], ['up', 'New here']]} /></div>
      <form onSubmit={go} className="space-y-4">
        {mode === 'up' && <><Field label="Full name"><input className="field" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Phone"><input className="field" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field></>}
        <Field label="Email"><input className="field" type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Password" hint={mode === 'up' ? 'At least 8 characters' : undefined}><input className="field" type="password" required minLength={mode === 'up' ? 8 : 1} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        {mode === 'in' && <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={f.remember} onChange={(e) => setF({ ...f, remember: e.target.checked })} />Keep me signed in</label>}
        {err && <p role="alert" className="text-destructive">{err}</p>}
        <Submit busy={busy} className="w-full">{mode === 'in' ? 'Sign in' : 'Create account'}</Submit>
        {mode === 'in' && <p className="text-sm text-muted-foreground">Forgotten your password? Ask the theatre to reset it.</p>}
      </form>
    </div>
  );
}

export function Tickets() {
  useLive('bookings');
  const q = useGet<Booking[]>('bookings', '/my/bookings');
  const now = useNow(60_000);
  const [tab, setTab] = useState<'next' | 'past'>('next');
  if (!q.data) return <Loading />;
  const list = q.data.filter((b) => (b.status === 'confirmed' && b.show.endsAt > now) === (tab === 'next'));
  if (tab === 'next') list.sort((a, b) => a.show.startsAt - b.show.startsAt);
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-5xl font-black">My tickets</h1>
      <div className="my-6 w-fit"><Tabs label="Tickets" value={tab} onChange={setTab} items={[['next', 'Upcoming'], ['past', 'Past and cancelled']]} /></div>
      {list.length ? <ul className="space-y-3">{list.map((b) => <li key={b.id}><Link to={`/ticket/${b.code}`} className="panel flex items-center gap-5 p-4 transition-colors hover:bg-card-hover"><div className="w-16 shrink-0"><Poster movie={{ title: b.show.movieTitle, poster: b.show.poster }} className="rounded" /></div><div className="min-w-0 flex-1"><p className="font-display text-2xl font-extrabold leading-none">{b.show.movieTitle}</p><p className="mt-1.5">{showDay(b.show.startsAt)}, {time(b.show.startsAt)}, {b.show.screenName}</p><p className="text-muted-foreground">Seats {b.seats.map((s) => s.id).join(', ')}</p></div><div className="text-right"><p className="font-semibold">{money(b.grandTotal)}</p>{b.status === 'cancelled' ? <span className="chip bg-muted">Cancelled</span> : <PayChip s={b.payStatus} />}</div></Link></li>)}</ul>
        : <Empty icon={TicketIcon} title={tab === 'next' ? 'No upcoming tickets' : 'Nothing here yet'}>{tab === 'next' && <Button asChild className="mt-2"><Link to="/">See what’s on</Link></Button>}</Empty>}
    </div>
  );
}

export function Food() {
  const [sp] = useSearchParams();
  const code = sp.get('booking');
  const nav = useNavigate();
  const products = useGet<Product[]>('products', '/products');
  const b = useGet<Booking>('bookings', code ? `/bookings/${code}` : null);
  const [basket, setBasket] = useState<Basket>({});
  const [busy, setBusy] = useState(false);
  const food = basketLines(basket);
  const q = useQuery<Quote, ApiError>({ queryKey: ['quote', 'seat', food], queryFn: () => api('/quote', 'POST', { food }), enabled: food.length > 0, placeholderData: keepPreviousData });
  if (products.isLoading || (code && b.isLoading)) return <Loading />;
  const seat = b.data?.seats.map((s) => s.id).join(', ');
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-5xl font-black sm:text-6xl">{seat ? `Snacks to ${seat}` : 'Snacks and drinks'}</h1>
      <p className="mb-7 mt-3 text-lg text-muted-foreground">{seat ? 'We’ll bring your order to your seat. Pay when it arrives.' : 'Add these while you book, collect at the snack bar, or order to your seat from your ticket.'}</p>
      <div className={seat ? 'grid gap-8 lg:grid-cols-[1fr_22rem]' : ''}>
        <FoodMenu products={products.data ?? []} {...(seat ? { basket, onChange: setBasket } : {})} />
        {seat && <aside className="panel h-fit p-5 lg:sticky lg:top-24">{food.length && q.data ? <><Bill q={{ ...q.data, earns: 0 }} /><Button size="lg" className="mt-5 w-full" disabled={busy} onClick={async () => { setBusy(true); const r = await act(() => api(`/bookings/${code}/order`, 'POST', { food, expect: q.data!.total }), 'Order sent to the kitchen', 'orders', 'bookings', 'quote'); setBusy(false); if (r) nav(`/ticket/${code}`); }}>Send order</Button></> : <Empty icon={ShoppingBag} title="Your order is empty" />}</aside>}
      </div>
    </div>
  );
}

export function Hire() {
  const { venue } = useSettings();
  const [f, setF] = useState({ name: '', phone: '', email: '', date: '', guests: 50, kind: 'Private screening', message: '' });
  const [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: k === 'guests' ? Number(e.target.value) : e.target.value });
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <h1 className="text-5xl font-black sm:text-6xl">Hire {venue.type === 'single' ? 'the theatre' : 'a screen'}</h1>
      <p className="mt-3 text-lg text-muted-foreground">Birthdays, school trips, company events, live matches. Tell us what you have in mind and we’ll call you back.</p>
      {sent ? <div className="panel mt-8 p-8"><h2 className="text-3xl">Thanks, {f.name.split(' ')[0]}</h2><p className="mt-2 text-muted-foreground">We have your enquiry and will call you on {f.phone}.</p></div> : (
        <form className="mt-8 grid gap-4 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); if (await act(() => api('/enquiries', 'POST', f))) setSent(true); setBusy(false); }}>
          <Field label="Name"><input className="field" required value={f.name} onChange={set('name')} autoComplete="name" /></Field><Field label="Phone"><input className="field" required type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" /></Field>
          <Field label="Email"><input className="field" type="email" value={f.email} onChange={set('email')} autoComplete="email" /></Field><Field label="Occasion"><Select value={f.kind} onChange={set('kind')}>{['Private screening', 'Birthday', 'Company event', 'School visit', 'Live sport or concert', 'Something else'].map((k) => <option key={k}>{k}</option>)}</Select></Field>
          <Field label="Date"><input className="field" type="date" value={f.date} onChange={set('date')} /></Field><Field label="Guests"><input className="field" type="number" min={1} max={5000} value={f.guests} onChange={set('guests')} /></Field>
          <Field label="Anything else?" className="sm:col-span-2"><textarea className="field" value={f.message} onChange={set('message')} /></Field>
          <Submit busy={busy} className="sm:w-fit">Send enquiry</Submit>
        </form>
      )}
    </div>
  );
}

export function Account() {
  const { user } = useMe();
  const { loyalty } = useSettings();
  const nav = useNavigate();
  const [f, setF] = useState({ name: user?.name ?? '', phone: user?.phone ?? '' }), [p, setP] = useState({ current: '', password: '' });
  if (!user) return null;
  return (
    <div className="mx-auto max-w-xl space-y-10 px-4 py-12">
      <div><h1 className="text-5xl font-black">{user.name}</h1><p className="mt-2 text-muted-foreground">{user.email}</p>{loyalty.enabled && user.role === 'customer' && <p className="mt-4 text-lg"><strong className="font-display text-4xl text-warning">{user.points}</strong> points, worth {money(user.points * loyalty.pointValue)} off your next booking</p>}</div>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(() => api('/me', 'PATCH', f), 'Saved', 'me'); }}><h2 className="text-3xl">Details</h2><Field label="Name"><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Phone"><input className="field" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Submit>Save</Submit></form>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api('/me', 'PATCH', p), 'Password changed')) setP({ current: '', password: '' }); }}><h2 className="text-3xl">Password</h2><Field label="Current password"><input className="field" type="password" required autoComplete="current-password" value={p.current} onChange={(e) => setP({ ...p, current: e.target.value })} /></Field><Field label="New password" hint="Other devices will be signed out"><input className="field" type="password" required minLength={8} autoComplete="new-password" value={p.password} onChange={(e) => setP({ ...p, password: e.target.value })} /></Field><Submit>Change password</Submit></form>
      <Button variant="outline" onClick={async () => { await signOut(); nav('/'); }}>Sign out</Button>
    </div>
  );
}
