/** Everything that moves money, seats or stock. All writes run inside a transaction. */
import { seatsOf, type Layout } from '../shared/layout.ts';
import { dayKey } from '../shared/time.ts';
import type { BookedSeat, Booking, Order, OrderLine, PayMethod, Quote, Show, User } from '../shared/types.ts';
import { all, get, insert, run, settings, tx, update } from './db.ts';
import { fail, must, publish, shortCode } from './core.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const SHOW_SQL = `SELECT s.*, m.title, m.poster, m.duration, m.certificate, m.language, c.name AS screen_name, c.capacity,
  (SELECT COUNT(*) FROM seats_taken t WHERE t.show_id=s.id AND t.booking_id IS NOT NULL) AS sold,
  (SELECT COUNT(*) FROM seats_taken t WHERE t.show_id=s.id AND t.booking_id IS NULL AND t.expires_at>unixepoch()*1000) AS held,
  (SELECT COALESCE(SUM(json_array_length(b.seats)),0) FROM bookings b WHERE b.show_id=s.id AND b.status='confirmed' AND b.checked_in_at IS NOT NULL) AS checked_in
  FROM shows s JOIN movies m ON m.id=s.movie_id JOIN screens c ON c.id=s.screen_id`;
export const toShow = (r: Row): Show => ({
  id: r.id, movieId: r.movie_id, screenId: r.screen_id, startsAt: r.starts_at, endsAt: r.ends_at, format: r.format, prices: JSON.parse(r.prices), status: r.status, cleanedAt: r.cleaned_at,
  sold: r.sold, held: r.held, capacity: r.capacity, checkedIn: r.checked_in, movieTitle: r.title, poster: r.poster, duration: r.duration, certificate: r.certificate, language: r.language, screenName: r.screen_name,
});
export const listShows = (where: string, ...p: (string | number)[]) => all(`${SHOW_SQL} WHERE ${where} ORDER BY s.starts_at, s.screen_id`, ...p).map(toShow);
export const findShow = (id: number) => { const r = get(`${SHOW_SQL} WHERE s.id=?`, id); return r ? toShow(r) : undefined; };

const ORDER_SQL = `SELECT o.*, b.code AS booking_code, c.name AS screen_name FROM orders o LEFT JOIN bookings b ON b.id=o.booking_id LEFT JOIN shows s ON s.id=b.show_id LEFT JOIN screens c ON c.id=s.screen_id`;
const toOrder = (r: Row): Order => ({
  id: r.id, token: r.token, bookingId: r.booking_id, bookingCode: r.booking_code, channel: r.channel, seat: r.seat, customer: r.customer, lines: JSON.parse(r.lines), subtotal: r.subtotal, discount: r.discount, total: r.total, tax: r.tax,
  payMethod: r.pay_method, payStatus: r.pay_status, status: r.status, dueAt: r.due_at, createdAt: r.created_at, readyAt: r.ready_at, screenName: r.screen_name,
});
export const listOrders = (where: string, ...p: (string | number)[]) => all(`${ORDER_SQL} WHERE ${where} ORDER BY o.due_at, o.id`, ...p).map(toOrder);

export function toBooking(r: Row): Booking {
  const orders = listOrders('o.booking_id=?', r.id);
  return {
    id: r.id, code: r.code, userId: r.user_id, channel: r.channel, name: r.name, email: r.email, phone: r.phone, seats: JSON.parse(r.seats), subtotal: r.subtotal, discount: r.discount, fee: r.fee, tax: r.tax, total: r.total,
    grandTotal: r.total + orders.filter((o) => o.channel !== 'seat').reduce((a, o) => a + o.total, 0),
    promo: r.promo, pointsUsed: r.points_used, pointsEarned: r.points_earned, payMethod: r.pay_method, payStatus: r.pay_status, status: r.status, createdAt: r.created_at, checkedInAt: r.checked_in_at,
    show: findShow(r.show_id)!, orders,
  };
}
export const listBookings = (where: string, ...p: (string | number)[]) => all(`SELECT * FROM bookings WHERE ${where}`, ...p).map(toBooking);
export const bookingByCode = (code: string) => { const r = get('SELECT * FROM bookings WHERE code=?', code.toUpperCase()); return r ? toBooking(r) : undefined; };

export const layoutOf = (screenId: number): Layout => JSON.parse(must(get('SELECT layout FROM screens WHERE id=?', screenId), 'Screen').layout);

// Seat holds
const purgeHolds = (showId: number) => run('DELETE FROM seats_taken WHERE show_id=? AND booking_id IS NULL AND expires_at<=?', showId, Date.now());

export function seatStatus(showId: number, hold: string) {
  purgeHolds(showId);
  const taken: string[] = [], mine: string[] = [];
  let expiresAt = 0;
  for (const r of all('SELECT seat,hold,expires_at,booking_id FROM seats_taken WHERE show_id=?', showId)) {
    if (r.booking_id === null && r.hold === hold) { mine.push(r.seat); expiresAt = r.expires_at; } else taken.push(r.seat);
  }
  return { taken, mine, expiresAt };
}

/** Replaces everything `hold` has reserved on this show with `seats`. The timer starts at the first seat and is not extended. */
export function holdSeats(showId: number, hold: string, seats: string[], staff: boolean) {
  const result = tx(() => {
    const show = must(findShow(showId), 'Show');
    if (show.status !== 'scheduled') fail(409, 'This show has been cancelled.');
    if (Date.now() > (staff ? show.endsAt : show.startsAt)) fail(409, 'This show has already started.');
    const s = settings();
    if (seats.length > s.tickets.maxSeats && !staff) fail(400, `You can book up to ${s.tickets.maxSeats} seats at a time.`);
    const valid = new Set(seatsOf(layoutOf(show.screenId)).filter((x) => x.kind !== 'x').map((x) => x.id));
    for (const id of seats) if (!valid.has(id)) fail(400, `Seat ${id} is not on sale.`);
    const before = seatStatus(showId, hold);
    const taken = new Set(before.taken);
    const clash = seats.filter((id) => taken.has(id));
    if (clash.length) fail(409, `${clash.join(', ')} ${clash.length > 1 ? 'were' : 'was'} just taken. Please pick another seat.`, { taken: clash });
    const expires = before.expiresAt || Date.now() + s.tickets.holdMinutes * 60_000;
    run('DELETE FROM seats_taken WHERE show_id=? AND hold=? AND booking_id IS NULL', showId, hold);
    for (const id of seats) insert('seats_taken', { show_id: showId, seat: id, hold, expires_at: expires });
    return seatStatus(showId, hold);
  });
  publish(`show:${showId}`);
  return result;
}

// Pricing
export interface Cart { showId?: number; hold?: string; food?: { productId: number; qty: number }[]; promo?: string; points?: number; channel: 'web' | 'counter' | 'seat' }
const includedTax = (gross: number, pct: number) => Math.round(gross - gross / (1 + pct / 100));

function foodLines(food: Cart['food'] = []): OrderLine[] {
  const qty = new Map<number, number>();
  for (const f of food) qty.set(f.productId, (qty.get(f.productId) ?? 0) + f.qty);
  return [...qty].map(([id, n]) => {
    const p = get('SELECT * FROM products WHERE id=? AND deleted=0', id);
    if (!p?.available) return fail(409, `${p?.name ?? 'An item in your order'} is no longer available.`);
    return { productId: id, name: p.name, qty: n, price: p.price };
  });
}

export function quote(cart: Cart, user: User | null): Quote {
  const s = settings();
  let seats: BookedSeat[] = [];
  if (cart.showId) {
    const show = must(findShow(cart.showId), 'Show');
    const mine = new Set(seatStatus(show.id, cart.hold ?? '').mine);
    seats = seatsOf(layoutOf(show.screenId)).filter((x) => mine.has(x.id)).map((x) => ({ id: x.id, category: x.category, price: show.prices[x.category] ?? 0 }));
  }
  const lines = foodLines(cart.food);
  const ticketSubtotal = seats.reduce((a, x) => a + x.price, 0);
  const foodSubtotal = lines.reduce((a, l) => a + l.price * l.qty, 0);
  let ticketDiscount = 0, foodDiscount = 0, promo = '', promoError = '';
  const code = cart.promo?.trim().toUpperCase();
  if (code) {
    const p = get('SELECT * FROM promos WHERE code=?', code);
    const today = dayKey(Date.now(), s.venue.timezone);
    const t = p && p.applies_to !== 'food' ? ticketSubtotal : 0;
    const f = p && p.applies_to !== 'tickets' ? foodSubtotal : 0;
    if (!p || !p.active) promoError = 'That code is not valid.';
    else if ((p.starts_on && today < p.starts_on) || (p.ends_on && today > p.ends_on)) promoError = 'That code is not running today.';
    else if (p.usage_limit && p.used >= p.usage_limit) promoError = 'That code has been fully used.';
    else if (t + f === 0) promoError = `That code only applies to ${p.applies_to}.`;
    else if (t + f < p.min_spend) promoError = 'Your order is below the minimum for that code.';
    else {
      promo = p.code;
      let off = p.kind === 'percent' ? Math.round(((t + f) * p.value) / 100) : p.value;
      if (p.max_discount) off = Math.min(off, p.max_discount);
      off = Math.min(off, t + f);
      ticketDiscount = Math.round((off * t) / (t + f));
      foodDiscount = off - ticketDiscount;
    }
  }
  let left = ticketSubtotal + foodSubtotal - ticketDiscount - foodDiscount;
  let pointsUsed = 0;
  if (s.loyalty.enabled && user && cart.points && s.loyalty.pointValue > 0) {
    pointsUsed = Math.min(cart.points, user.points, Math.floor(left / s.loyalty.pointValue));
    const v = pointsUsed * s.loyalty.pointValue;
    const onTickets = Math.min(v, ticketSubtotal - ticketDiscount);
    ticketDiscount += onTickets;
    foodDiscount += v - onTickets;
    left -= v;
  }
  const fee = cart.channel === 'web' ? s.tickets.fee * seats.length : 0;
  return {
    seats, lines, ticketSubtotal, foodSubtotal, ticketDiscount, foodDiscount, promo, promoError, pointsUsed, pointsValue: pointsUsed * s.loyalty.pointValue, fee,
    tax: includedTax(ticketSubtotal - ticketDiscount, s.tickets.taxPct) + includedTax(foodSubtotal - foodDiscount, s.food.taxPct),
    total: left + fee, earns: s.loyalty.enabled && user ? Math.floor((left / 10_000) * s.loyalty.earnPer100) : 0,
  };
}

// Stock
function moveStock(lines: OrderLine[], sign: 1 | -1) {
  const need = new Map<number, number>();
  const add = (id: number, n: number) => need.set(id, (need.get(id) ?? 0) + n);
  for (const l of lines) {
    add(l.productId, l.qty);
    const p = get('SELECT combo FROM products WHERE id=?', l.productId);
    for (const c of JSON.parse(p?.combo ?? '[]')) add(c.productId, c.qty * l.qty);
  }
  for (const [id, n] of need) {
    const p = get('SELECT name,stock FROM products WHERE id=?', id);
    if (!p || p.stock === null) continue;
    if (sign === -1 && p.stock < n) fail(409, p.stock ? `Only ${p.stock} × ${p.name} left.` : `${p.name} has sold out.`);
    run('UPDATE products SET stock=stock+? WHERE id=?', sign * n, id);
  }
}

function addOrder(q: Quote, o: { bookingId?: number; userId: number | null; channel: string; seat?: string; customer?: string; method: PayMethod; paid: boolean; dueAt: number; seller?: number }) {
  moveStock(q.lines, -1);
  const s = settings();
  const day = dayKey(Date.now(), s.venue.timezone);
  const token = Number(get('SELECT COALESCE(MAX(token),0)+1 AS n FROM orders WHERE day=?', day)!.n);
  const total = q.foodSubtotal - q.foodDiscount;
  return insert('orders', {
    token, day, booking_id: o.bookingId ?? null, user_id: o.userId, channel: o.channel, seat: o.seat ?? '', customer: o.customer ?? '', lines: JSON.stringify(q.lines),
    subtotal: q.foodSubtotal, discount: q.foodDiscount, total, tax: includedTax(total, s.food.taxPct), pay_method: o.method, pay_status: o.paid ? 'paid' : 'pending', due_at: o.dueAt, seller_id: o.seller ?? null, created_at: Date.now(),
  });
}
const usePromo = (code: string) => { if (code) run('UPDATE promos SET used=used+1 WHERE code=?', code); };

export function createBooking(i: { showId: number; hold: string; food: { productId: number; qty: number }[]; promo?: string; points?: number; method: PayMethod; name: string; email: string; phone: string; expect?: number }, user: User | null, seller: User | null): Booking {
  const id = tx(() => {
    const show = must(findShow(i.showId), 'Show');
    if (show.status !== 'scheduled') fail(409, 'This show has been cancelled.');
    if (Date.now() > (seller ? show.endsAt : show.startsAt)) fail(409, 'This show has already started.');
    const s = settings();
    if (!seller) {
      if (i.method === 'counter' ? !s.payments.counter : i.method === 'upi' ? !s.payments.upi : true) fail(400, 'That payment method is not available.');
      if (i.method === 'counter' && show.startsAt - Date.now() < s.tickets.releaseMinutes * 60_000)
        fail(409, `Pay-at-counter bookings close ${s.tickets.releaseMinutes} minutes before the show. Please buy at the box office.`);
      if (Number(get("SELECT COUNT(*) AS n FROM bookings WHERE user_id=? AND status='confirmed' AND pay_status='pending'", user!.id)!.n) >= 3) fail(409, 'You have three unpaid bookings. Please pay for or cancel one first.');
    }
    const q = quote({ ...i, channel: seller ? 'counter' : 'web' }, user);
    if (!q.seats.length) fail(409, 'Your seat hold ran out. Please choose your seats again.');
    if (i.promo && q.promoError) fail(409, q.promoError);
    if (i.expect !== undefined && i.expect !== q.total) fail(409, 'A price changed while you were booking. Please check the new total.', { quote: q });
    const paid = !!seller || q.total === 0;
    const total = q.ticketSubtotal - q.ticketDiscount + q.fee;
    let code = shortCode(8);
    while (get('SELECT 1 FROM bookings WHERE code=?', code)) code = shortCode(8);
    const bookingId = insert('bookings', {
      code, user_id: user?.id ?? null, show_id: show.id, channel: seller ? 'counter' : 'web', name: i.name, email: i.email, phone: i.phone, seats: JSON.stringify(q.seats),
      subtotal: q.ticketSubtotal, discount: q.ticketDiscount, fee: q.fee, tax: includedTax(q.ticketSubtotal - q.ticketDiscount, s.tickets.taxPct), total, promo: q.promo, points_used: q.pointsUsed, points_earned: q.earns,
      pay_method: i.method, pay_status: paid ? 'paid' : 'pending', seller_id: seller?.id ?? null, created_at: Date.now(), paid_at: paid ? Date.now() : null,
    });
    run('UPDATE seats_taken SET booking_id=?, hold=NULL, expires_at=NULL WHERE show_id=? AND hold=? AND booking_id IS NULL', bookingId, show.id, i.hold);
    if (q.lines.length) addOrder(q, { bookingId, userId: user?.id ?? null, channel: seller ? 'counter' : 'web', customer: i.name, method: i.method, paid, dueAt: Math.max(Date.now(), show.startsAt - 10 * 60_000), seller: seller?.id });
    usePromo(q.promo);
    if (user && q.pointsUsed) run('UPDATE users SET points=points-? WHERE id=?', q.pointsUsed, user.id);
    if (user && paid) run('UPDATE users SET points=points+? WHERE id=?', q.earns, user.id);
    return bookingId;
  });
  publish(`show:${i.showId}`, 'shows', 'bookings', 'orders', 'products');
  return listBookings('id=?', id)[0];
}

export function createOrder(i: { food: { productId: number; qty: number }[]; promo?: string; method: PayMethod; customer?: string; booking?: Booking; expect?: number }, user: User | null, seller: User | null): Order {
  const id = tx(() => {
    const q = quote({ food: i.food, promo: i.promo, channel: seller ? 'counter' : 'seat' }, null);
    if (!q.lines.length) fail(400, 'Add at least one item.');
    if (i.promo && q.promoError) fail(409, q.promoError);
    if (i.expect !== undefined && i.expect !== q.total) fail(409, 'A price changed while you were ordering. Please check the new total.', { quote: q });
    usePromo(q.promo);
    return addOrder(q, {
      bookingId: i.booking?.id, userId: user?.id ?? null, channel: i.booking ? 'seat' : 'counter', seat: i.booking ? i.booking.seats.map((x) => x.id).join(', ') : '',
      customer: i.customer || i.booking?.name || '', method: i.method, paid: !!seller, dueAt: Date.now(), seller: seller?.id,
    });
  });
  publish('orders', 'products');
  return listOrders('o.id=?', id)[0];
}

export function markPaid(id: number, method: PayMethod) {
  tx(() => {
    const b = must(get('SELECT * FROM bookings WHERE id=?', id), 'Booking');
    if (b.status !== 'confirmed' || b.pay_status !== 'pending') fail(409, 'This booking is not waiting for payment.');
    update('bookings', id, { pay_status: 'paid', pay_method: method, paid_at: Date.now() });
    run("UPDATE orders SET pay_status='paid', pay_method=? WHERE booking_id=? AND channel!='seat' AND pay_status='pending'", method, id);
    if (b.user_id) run('UPDATE users SET points=points+? WHERE id=?', b.points_earned, b.user_id);
  });
  publish('bookings', 'orders');
}

/** Frees the seats, restocks food that was never started, and reverses points. Paid bookings become "refund due" for staff to settle. */
export function cancelBooking(id: number) {
  const showId = tx(() => {
    const b = must(get('SELECT * FROM bookings WHERE id=?', id), 'Booking');
    if (b.status !== 'confirmed') fail(409, 'This booking is already cancelled.');
    const wasPaid = b.pay_status === 'paid';
    const next = wasPaid ? 'refund_due' : 'void';
    update('bookings', id, { status: 'cancelled', pay_status: next });
    run('DELETE FROM seats_taken WHERE booking_id=?', id);
    for (const o of all("SELECT * FROM orders WHERE booking_id=? AND status='new'", id)) {
      moveStock(JSON.parse(o.lines), 1);
      update('orders', o.id, { status: 'cancelled', pay_status: o.pay_status === 'paid' ? 'refund_due' : 'void' });
    }
    if (b.user_id) run('UPDATE users SET points=MAX(0,points+?) WHERE id=?', b.points_used - (wasPaid ? b.points_earned : 0), b.user_id);
    if (b.promo) run('UPDATE promos SET used=MAX(0,used-1) WHERE code=?', b.promo);
    return b.show_id as number;
  });
  publish(`show:${showId}`, 'shows', 'bookings', 'orders', 'products');
}

export function markRefunded(id: number) {
  tx(() => {
    if (!run("UPDATE bookings SET pay_status='refunded' WHERE id=? AND pay_status='refund_due'", id).changes) fail(409, 'No refund is due on this booking.');
    run("UPDATE orders SET pay_status='refunded' WHERE booking_id=? AND pay_status='refund_due'", id);
  });
  publish('bookings', 'orders');
}

const FLOW: Record<string, string[]> = { new: ['preparing', 'ready', 'cancelled'], preparing: ['ready', 'new', 'cancelled'], ready: ['done', 'preparing'], done: ['ready'], cancelled: [] };
export function moveOrder(id: number, to: string) {
  tx(() => {
    const o = must(get('SELECT * FROM orders WHERE id=?', id), 'Order');
    if (!FLOW[o.status].includes(to)) fail(409, `An order that is ${o.status} cannot become ${to}.`);
    const patch: Record<string, string | number | null> = { status: to };
    if (to === 'ready') patch.ready_at = Date.now();
    if (to === 'done' && o.channel === 'seat' && o.pay_status === 'pending') patch.pay_status = 'paid'; // collected on delivery
    if (to === 'cancelled') { moveStock(JSON.parse(o.lines), 1); patch.pay_status = o.pay_status === 'paid' ? 'refund_due' : 'void'; }
    update('orders', id, patch);
  });
  publish('orders', 'products');
}
export function refundOrder(id: number) {
  if (!run("UPDATE orders SET pay_status='refunded' WHERE id=? AND pay_status='refund_due'", id).changes) fail(409, 'No refund is due on this order.');
  publish('orders');
}

/** Runs every minute: releases unpaid pay-at-counter seats close to showtime and clears stale holds. */
export function sweep() {
  const cutoff = Date.now() + settings().tickets.releaseMinutes * 60_000;
  for (const b of all("SELECT b.id FROM bookings b JOIN shows s ON s.id=b.show_id WHERE b.status='confirmed' AND b.pay_status='pending' AND b.pay_method='counter' AND s.starts_at<?", cutoff)) cancelBooking(b.id);
  for (const r of all('SELECT DISTINCT show_id FROM seats_taken WHERE booking_id IS NULL AND expires_at<=?', Date.now())) { purgeHolds(r.show_id); publish(`show:${r.show_id}`); }
  run('DELETE FROM sessions WHERE expires_at<?', Date.now());
}
