import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Handshake, Receipt, Search } from 'lucide-react';
import { act, api, useGet } from '@/lib/api';
import { ago, date, dayName, money, time } from '@/lib/format';
import { Confirm, Empty, Loading, METHOD, PayChip, Select, Tabs } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { Page } from './Admin';
import type { Booking, Enquiry } from '../../../shared/types';

export function Bookings() {
  const [sp, setSp] = useSearchParams();
  const filter = (sp.get('filter') ?? 'all') as 'all' | 'unpaid' | 'refunds';
  const [q, setQ] = useState('');
  const list = useGet<Booking[]>('bookings', `/bookings?filter=${filter}&q=${encodeURIComponent(q)}`);
  const go = (b: Booking, what: string, body: object, done: string) => act(() => api(`/bookings/${b.code}/${what}`, 'POST', body), done, 'bookings', 'shows', 'orders');
  return (
    <Page title="Bookings">
      <div className="mb-5 flex flex-wrap gap-3"><Tabs label="Filter" value={filter} onChange={(f) => setSp(f === 'all' ? {} : { filter: f })} items={[['all', 'All'], ['unpaid', 'Payment due'], ['refunds', 'Refunds due']]} /><div className="relative min-w-60 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input id="booking-search" className="field pl-9" aria-label="Search bookings" placeholder="Code, name, phone or email" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      {!list.data ? <Loading /> : list.data.length ? <ul className="space-y-3">{list.data.map((b) => (
        <li key={b.id} className={`panel flex flex-wrap items-center gap-x-6 gap-y-3 p-4 ${b.status === 'cancelled' && b.payStatus !== 'refund_due' ? 'opacity-60' : ''}`}>
          <div className="w-32"><a href={`/ticket/${b.code}`} className="font-display text-2xl font-extrabold leading-none hover:text-primary">{b.code}</a><p className="text-sm text-muted-foreground">{METHOD[b.channel === 'web' ? 'web' : 'counter']}, {ago(b.createdAt)}</p></div>
          <div className="min-w-48 flex-1"><p className="font-semibold">{b.show.movieTitle}</p><p className="text-sm text-muted-foreground">{date(b.show.startsAt)}, {time(b.show.startsAt)}, {b.show.screenName}</p></div>
          <div className="min-w-32"><p>{b.name}</p><p className="text-sm text-muted-foreground">{b.phone || 'No phone'}</p></div>
          <div className="min-w-24"><p className="font-medium">{b.seats.map((s) => s.id).join(', ')}</p><p className="text-sm text-muted-foreground">{b.checkedInAt ? 'Checked in' : b.orders.length ? 'With snacks' : ''}</p></div>
          <div className="text-right"><p className="font-semibold">{money(b.grandTotal)}</p>{b.status === 'cancelled' && <span className="chip mr-1 bg-muted">Cancelled</span>}<PayChip s={b.payStatus} /></div>
          <div className="flex gap-2">
            {b.status === 'confirmed' && b.payStatus === 'pending' && (['cash', 'card', 'upi'] as const).map((m) => <Button key={m} size="sm" variant={m === b.payMethod ? 'default' : 'outline'} onClick={() => go(b, 'pay', { method: m }, `${b.code} is paid`)}>{METHOD[m]}</Button>)}
            {b.payStatus === 'refund_due' && <Confirm size="sm" title={`Refund ${b.code}?`} body={`Return the money to ${b.name} first (paid by ${METHOD[b.payMethod]}). This records that it was done.`} action="Mark as refunded" onConfirm={() => go(b, 'refund', {}, 'Refund recorded')}>Mark refunded</Confirm>}
            {b.status === 'confirmed' && <Confirm size="sm" variant="ghost" title={`Cancel ${b.code}?`} body="The seats go back on sale and any unmade snacks return to stock." action="Cancel booking" onConfirm={() => go(b, 'cancel', {}, 'Booking cancelled')}>Cancel</Confirm>}
          </div>
        </li>))}</ul> : <Empty icon={Receipt} title={q ? 'No bookings match' : filter === 'all' ? 'No bookings yet' : 'Nothing outstanding'} />}
    </Page>
  );
}
export function Enquiries() {
  const q = useGet<Enquiry[]>('enquiries', '/enquiries');
  return <Page title="Private hire" hint="Enquiries sent from your website.">{!q.data ? <Loading /> : q.data.length ? <ul className="space-y-3">{q.data.map((e) => <li key={e.id} className="panel flex flex-wrap items-start gap-5 p-5"><div className="min-w-56 flex-1"><p className="font-display text-2xl font-extrabold leading-none">{e.kind}, {e.guests} guests</p><p className="mt-1.5">{e.date ? dayName(e.date, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Date open'}</p>{e.message && <p className="mt-2 whitespace-pre-line text-muted-foreground">{e.message}</p>}</div><div><p className="font-medium">{e.name}</p><p><a className="underline underline-offset-4" href={`tel:${e.phone}`}>{e.phone}</a></p>{e.email && <p><a className="underline underline-offset-4" href={`mailto:${e.email}`}>{e.email}</a></p>}<p className="text-sm text-muted-foreground">{ago(e.createdAt)}</p></div><Select aria-label="Status" className="w-36" value={e.status} onChange={(x) => act(() => api(`/enquiries/${e.id}`, 'PATCH', { status: x.target.value }), 'Updated', 'enquiries')}><option value="new">New</option><option value="contacted">Contacted</option><option value="booked">Booked</option><option value="closed">Closed</option></Select></li>)}</ul> : <Empty icon={Handshake} title="No enquiries yet">They arrive here from the Private hire page.</Empty>}</Page>;
}
