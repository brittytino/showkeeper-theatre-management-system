import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import QRCode from 'qrcode';
import { Download, Popcorn, Printer } from 'lucide-react';
import { act, api, useGet, useLive, useSettings } from '@/lib/api';
import { date, fromMinor, length, money, showDay, time } from '@/lib/format';
import { Confirm, Loading, Oops, PayChip, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import Poster from '@/components/app/Poster';
import { downloadTicket } from '@/lib/ticket';
import type { Booking } from '../../shared/types';

export function Qr({ text, size = 220 }: { text: string; size?: number }) {
  const [src, set] = useState('');
  useEffect(() => { QRCode.toDataURL(text, { width: size * 2, margin: 1 }).then(set); }, [text, size]);
  return src ? <img src={src} alt="QR code" width={size} height={size} className="rounded-md" /> : <div style={{ width: size, height: size }} />;
}
const ORDER: Record<string, string> = { new: 'Order received', preparing: 'Being prepared', ready: 'Ready', done: 'Served', cancelled: 'Cancelled' };

export default function Ticket() {
  const { code } = useParams();
  const [sp] = useSearchParams();
  const s = useSettings();
  useLive('bookings', 'orders');
  const q = useGet<Booking>('bookings', `/bookings/${code}`);
  const orders = useGet<Booking>('orders', `/bookings/${code}`);
  const now = useNow(30_000);
  if (q.error) return <Oops error={q.error} />;
  if (!q.data) return <Loading />;
  const b = q.data, st = b.show, dead = b.status === 'cancelled', food = (orders.data ?? b).orders;
  const upi = b.payStatus === 'pending' && b.payMethod === 'upi' && !dead;
  const amount = fromMinor(b.grandTotal).toFixed(2);
  const upiLink = `upi://pay?pa=${encodeURIComponent(s.payments.upiId)}&pn=${encodeURIComponent(s.venue.name)}&am=${amount}&cu=INR&tn=${b.code}`;
  const canCancel = !dead && !b.checkedInAt && st.startsAt - now > s.tickets.cancelMinutes * 60_000;
  const canOrder = s.food.seatDelivery && !dead && b.payStatus === 'paid' && now > st.startsAt - 36e5 && now < st.endsAt;
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-5xl font-black sm:text-6xl">{dead ? 'Booking cancelled' : sp.get('new') ? (b.payStatus === 'paid' ? 'You’re booked' : 'Seats reserved') : 'Your ticket'}</h1>
      {dead ? <p className="mt-3 text-lg text-muted-foreground">{b.payStatus === 'refund_due' ? 'Your refund is being arranged by the box office.' : b.payStatus === 'refunded' ? 'Your refund has been made.' : 'You were not charged.'}</p>
        : b.payStatus === 'pending' && <p className="mt-3 text-lg text-warning">{upi ? 'Scan the payment code below to finish. Your ticket turns to paid once staff confirm it.' : `Pay ${money(b.grandTotal)} at the box office by ${time(st.startsAt - s.tickets.releaseMinutes * 60_000)} ${showDay(st.startsAt).toLowerCase()}, or the seats are released.`}</p>}
      <article className={`panel mt-7 grid overflow-hidden sm:grid-cols-[1fr_auto] ${dead ? 'opacity-60' : ''}`}>
        <div className="flex gap-5 p-6">
          <div className="hidden w-28 shrink-0 sm:block"><Poster movie={{ title: st.movieTitle, poster: st.poster }} className="rounded-md" /></div>
          <div className="min-w-0"><h2 className="text-4xl">{st.movieTitle}</h2><p className="mt-1 text-muted-foreground">{[st.certificate, st.language, st.format, length(st.duration)].filter(Boolean).join(', ')}</p>
            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-lg font-semibold [&_dt]:text-sm [&_dt]:font-normal [&_dt]:text-muted-foreground">
              <div><dt>Date</dt><dd>{date(st.startsAt)}</dd></div><div><dt>Time</dt><dd>{time(st.startsAt)}</dd></div><div><dt>Screen</dt><dd>{st.screenName}</dd></div><div><dt>Seats</dt><dd>{b.seats.map((x) => x.id).join(', ')}</dd></div>
              <div><dt>Total</dt><dd>{money(b.grandTotal)}</dd></div><div><dt>Payment</dt><dd><PayChip s={b.payStatus} /></dd></div>
            </dl></div>
        </div>
        <div className="flex flex-col items-center justify-center gap-2 border-t border-dashed bg-white p-6 text-[#12292e] sm:border-l sm:border-t-0"><Qr text={b.code} size={176} /><p className="font-display text-3xl font-extrabold">{b.code}</p><p className="text-sm">{b.checkedInAt ? `Checked in at ${time(b.checkedInAt)}` : 'Show this at the door'}</p></div>
      </article>
      {upi && <section className="panel mt-5 flex flex-wrap items-center gap-6 p-6"><div className="rounded-md bg-white p-2"><Qr text={upiLink} size={170} /></div><div><h2 className="text-3xl">Pay {money(b.grandTotal)}</h2><p className="mt-2 text-muted-foreground">Scan with any UPI app. Paying to {s.payments.upiId}.</p><Button asChild className="mt-4 sm:hidden"><a href={upiLink}>Open UPI app</a></Button></div></section>}
      {food.length > 0 && <section className="mt-9"><h2 className="mb-3 text-3xl">Snacks</h2><ul className="space-y-2">{food.map((o) => <li key={o.id} className="panel flex flex-wrap items-center gap-x-5 gap-y-1 p-4"><span className="font-display text-3xl font-extrabold">#{o.token}</span><span className="min-w-0 flex-1">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}<span className="block text-sm text-muted-foreground">{o.channel === 'seat' ? `Brought to ${o.seat}. Pay ${money(o.total)} on delivery` : 'Collect at the snack bar with this number'}</span></span><span className="chip bg-secondary-light text-warning">{b.payStatus === 'pending' && o.channel !== 'seat' && o.status === 'new' ? 'Made after you pay' : ORDER[o.status]}</span></li>)}</ul></section>}
      <div className="no-print mt-8 flex flex-wrap gap-2">
        {canOrder && <Button asChild size="lg"><Link to={`/food?booking=${b.code}`}><Popcorn />Order to my seat</Link></Button>}
        {!dead && <><Button size="lg" variant="outline" onClick={() => act(() => downloadTicket(b, s))}><Download />Save PDF</Button><Button size="lg" variant="outline" onClick={() => print()}><Printer />Print</Button></>}
        {canCancel && <Confirm variant="ghost" className="h-11" title="Cancel this booking?" body={`Your seats go back on sale${b.payStatus === 'paid' ? ' and the box office will arrange your refund' : ''}.`} action="Cancel booking" onConfirm={() => act(() => api(`/bookings/${b.code}/cancel`, 'POST', {}), 'Booking cancelled', 'bookings', 'me')}>Cancel booking</Confirm>}
      </div>
    </div>
  );
}
