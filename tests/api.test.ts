import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'showkeeper-test-'));
const { app } = await import('../server/app.ts');
const db = await import('../server/db.ts');
const { sweep } = await import('../server/sales.ts');
const { addDays, dayKey, zonedToUtc, timeKey } = await import('../shared/time.ts');

/* eslint-disable @typescript-eslint/no-explicit-any */
let server: Server, base = '';
class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown, raw = false): Promise<{ status: number; body: any; res: Response }> {
    const res = await fetch(base + path, { method, headers: { ...(this.cookie ? { cookie: this.cookie } : {}), ...(body && !raw ? { 'content-type': 'application/json' } : {}) }, body: raw ? (body as Buffer) : body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    const t = await res.text();
    let j: any = t;
    try { j = JSON.parse(t); } catch { /* not JSON */ }
    return { status: res.status, body: j, res };
  }
  async ok(method: string, path: string, body?: unknown) { const r = await this.req(method, path, body); assert.equal(r.status, 200, `${method} ${path}: ${JSON.stringify(r.body)}`); return r.body; }
  async no(status: number, method: string, path: string, body?: unknown) { const r = await this.req(method, path, body); assert.equal(r.status, status, `${method} ${path}: ${JSON.stringify(r.body)}`); return r.body; }
}
const admin = new Client(), guest = new Client(), asha = new Client(), ravi = new Client(), kitchen = new Client();
const H = (n: number) => `hold-token-number-${n}`;
let show: any, screen: any, movie: any, combo: any, cola: any;
const tomorrow = addDays(dayKey(Date.now(), 'Asia/Kolkata'), 1);

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(() => { server.closeAllConnections(); server.close(); db.closeDb(); rmSync(process.env.DATA_DIR!, { recursive: true, force: true }); });

test('time zones convert both ways, including across daylight saving', () => {
  for (const tz of ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'Australia/Lord_Howe']) for (const d of ['2026-03-08', '2026-03-29', '2026-07-01', '2026-11-01']) {
    const ms = zonedToUtc(d, '19:30', tz);
    assert.equal(`${dayKey(ms, tz)} ${timeKey(ms, tz)}`, `${d} 19:30`);
  }
});

test('setup runs once and creates the first admin', async () => {
  assert.equal((await guest.ok('GET', '/venue')).installed, false);
  const body = { admin: { email: 'owner@test.in', password: 'correct-horse', name: 'Owner' }, venue: { name: 'Test Talkies', type: 'multi' }, demo: true, screens: [{ name: 'Screen 1', preset: 'standard' }, { name: 'Screen 2', preset: 'studio' }] };
  await guest.no(400, 'POST', '/setup', { ...body, venue: { ...body.venue, type: 'single' } });
  await admin.ok('POST', '/setup', body);
  await guest.no(409, 'POST', '/setup', body);
  [screen] = await admin.ok('GET', '/screens');
  assert.equal(screen.capacity, 150);
  [show] = await admin.ok('GET', `/shows?date=${tomorrow}`);
  screen = (await admin.ok('GET', '/screens')).find((s: any) => s.id === show.screenId);
  [movie] = await admin.ok('GET', '/movies');
  const p = await admin.ok('GET', '/products');
  combo = p.find((x: any) => x.name === 'Movie combo'); cola = p.find((x: any) => x.name.startsWith('Cola'));
});

test('accounts: sign up, sign in, wrong password, no password leaks', async () => {
  const r = await asha.ok('POST', '/signup', { email: 'asha@test.in', password: 'password1', name: 'Asha', phone: '5550101' });
  assert.equal(r.user.role, 'customer'); assert.equal('pass' in r.user, false);
  await ravi.ok('POST', '/signup', { email: 'ravi@test.in', password: 'password1', name: 'Ravi', phone: '5550102' });
  await guest.no(409, 'POST', '/signup', { email: 'ASHA@test.in', password: 'password1', name: 'X' });
  await guest.no(401, 'POST', '/login', { email: 'asha@test.in', password: 'nope' });
  assert.equal((await guest.ok('GET', '/me')).user, null);
});

test('roles are enforced by the server', async () => {
  for (const [m, p] of [['GET', '/users'], ['GET', '/reports?from=2026-01-01&to=2026-01-02'], ['GET', '/backup'], ['PUT', '/settings'], ['POST', '/movies'], ['GET', '/bookings'], ['GET', '/orders'], ['POST', '/gate'], ['GET', '/displays']]) {
    await guest.no(401, m, p); await asha.no(403, m, p);
  }
  await admin.ok('POST', '/users', { email: 'cook@test.in', password: 'password1', name: 'Cook', role: 'kitchen' });
  await kitchen.ok('POST', '/login', { email: 'cook@test.in', password: 'password1' });
  await kitchen.ok('GET', '/orders'); await kitchen.no(403, 'GET', '/reports?from=2026-01-01&to=2026-01-02');
  await admin.no(409, 'PATCH', '/users/1', { role: 'manager' });
});

test('two people can never hold or buy the same seat', async () => {
  const both = await Promise.all([asha.req('POST', `/shows/${show.id}/hold`, { hold: H(1), seats: ['C1', 'C2'] }), ravi.req('POST', `/shows/${show.id}/hold`, { hold: H(2), seats: ['C2', 'C3'] })]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const loser = both[0].status === 409 ? H(1) : H(2);
  assert.deepEqual((await guest.ok('GET', `/shows/${show.id}/seats?hold=${loser}`)).mine, []);
  await asha.ok('POST', `/shows/${show.id}/hold`, { hold: H(1), seats: [] }); await ravi.ok('POST', `/shows/${show.id}/hold`, { hold: H(2), seats: [] });
  await guest.no(400, 'POST', `/shows/${show.id}/hold`, { hold: H(3), seats: ['Z99'] });
  await guest.no(400, 'POST', `/shows/${show.id}/hold`, { hold: H(3), seats: Array.from({ length: 11 }, (_, i) => `D${i + 1}`) });
});

test('full booking: price, promo, stock, points, payment, entry, cancellation', async () => {
  await asha.ok('POST', `/shows/${show.id}/hold`, { hold: H(1), seats: ['C1', 'C2'] });
  const cart = { showId: show.id, hold: H(1), food: [{ productId: combo.id, qty: 2 }], promo: 'save10' };
  const q = await asha.ok('POST', '/quote', cart);
  const gross = 2 * show.prices.gold + 2 * combo.price;
  assert.equal(q.total, gross - Math.round(gross * 0.1)); assert.equal(q.promo, 'SAVE10');
  const body = { ...cart, method: 'counter', name: 'Asha', phone: '5550101', expect: q.total };
  await asha.no(409, 'POST', '/bookings', { ...body, expect: q.total - 100 });
  await ravi.no(409, 'POST', '/bookings', { ...body, hold: H(2) });
  const b = await asha.ok('POST', '/bookings', body);
  assert.equal(b.payStatus, 'pending'); assert.equal(b.grandTotal, q.total); assert.equal(b.orders.length, 1);
  await asha.no(409, 'POST', '/bookings', body);
  const stock = async () => (await admin.ok('GET', '/products')).find((x: any) => x.id === cola.id).stock;
  assert.equal(await stock(), cola.stock - 2);
  await ravi.no(404, 'GET', `/bookings/${b.code}`);
  await ravi.no(409, 'POST', `/shows/${show.id}/hold`, { hold: H(2), seats: ['C1'] });
  assert.equal((await kitchen.ok('GET', '/orders')).length, 0, 'unpaid pre-orders stay out of the kitchen');
  assert.equal((await admin.ok('POST', '/gate', { code: b.code })).result, 'unpaid');
  await asha.no(403, 'POST', `/bookings/${b.code}/pay`, { method: 'cash' });
  await admin.ok('POST', `/bookings/${b.code}/pay`, { method: 'upi' });
  await admin.no(409, 'POST', `/bookings/${b.code}/pay`, { method: 'upi' });
  assert.equal((await kitchen.ok('GET', '/orders')).length, 1);
  assert.equal((await asha.ok('GET', '/me')).user.points, q.earns); assert.ok(q.earns > 0);
  assert.equal((await admin.ok('POST', '/gate', { code: b.code })).result, 'early');
  db.run('UPDATE shows SET starts_at=?, ends_at=? WHERE id=?', Date.now() + 60_000, Date.now() + 9e6, show.id);
  assert.equal((await admin.ok('POST', '/gate', { code: `https://x/ticket/${b.code}` })).result, 'ok');
  assert.equal((await admin.ok('POST', '/gate', { code: b.code })).result, 'used');
  assert.equal((await admin.ok('POST', '/gate', { code: 'AAAABBBB' })).result, 'unknown');
  const seat = await asha.ok('POST', `/bookings/${b.code}/order`, { food: [{ productId: cola.id, qty: 1 }], expect: cola.price });
  assert.equal(seat.seat, 'C1, C2'); assert.equal(seat.payStatus, 'pending');
  for (const status of ['preparing', 'ready', 'done']) await kitchen.ok('POST', `/orders/${seat.id}/status`, { status });
  await kitchen.no(409, 'POST', `/orders/${seat.id}/status`, { status: 'new' });
  await asha.no(409, 'POST', `/bookings/${b.code}/cancel`);
  db.run('UPDATE shows SET starts_at=?, ends_at=? WHERE id=?', show.startsAt, show.endsAt, show.id);
  await admin.ok('POST', `/bookings/${b.code}/cancel`);
  assert.equal((await admin.ok('GET', `/bookings/${b.code}`)).payStatus, 'refund_due');
  assert.equal(await stock(), cola.stock - 1); assert.equal((await asha.ok('GET', '/me')).user.points, 0);
  await admin.ok('POST', `/bookings/${b.code}/refund`);
  await ravi.ok('POST', `/shows/${show.id}/hold`, { hold: H(2), seats: ['C1'] });
});

test('loyalty points can be spent but never overspent', async () => {
  db.run("UPDATE users SET points=50 WHERE email='ravi@test.in'");
  const q = await ravi.ok('POST', '/quote', { showId: show.id, hold: H(2), points: 9999 });
  assert.equal(q.pointsUsed, 50); assert.equal(q.total, show.prices.gold - 5000);
});

test('expired holds are released, and unpaid counter bookings are freed near showtime', async () => {
  db.run('UPDATE seats_taken SET expires_at=1 WHERE hold=?', H(2));
  await ravi.no(409, 'POST', '/bookings', { showId: show.id, hold: H(2), method: 'counter', name: 'R', phone: '1', expect: 0 });
  await asha.ok('POST', `/shows/${show.id}/hold`, { hold: H(5), seats: ['E5'] });
  const b = await asha.ok('POST', '/bookings', { showId: show.id, hold: H(5), method: 'counter', name: 'Asha', phone: '1', expect: show.prices.gold });
  db.run('UPDATE shows SET starts_at=? WHERE id=?', Date.now() + 5 * 60_000, show.id);
  sweep();
  const after = await asha.ok('GET', `/bookings/${b.code}`);
  assert.equal(after.status, 'cancelled'); assert.equal(after.payStatus, 'void');
  db.run('UPDATE shows SET starts_at=? WHERE id=?', show.startsAt, show.id);
});

test('schedule refuses clashes, past dates and unsafe layout edits', async () => {
  const at = timeKey(show.startsAt + 30 * 60_000, 'Asia/Kolkata');
  const r = await admin.no(409, 'POST', '/shows', { movieId: movie.id, screenId: show.screenId, dates: [tomorrow], times: [at], format: '2D', prices: {} });
  assert.match(r.error, /busy at/);
  await admin.no(400, 'POST', '/shows', { movieId: movie.id, screenId: show.screenId, dates: ['2020-01-01'], times: ['10:00'], format: '2D', prices: {} });
  const far = addDays(tomorrow, 20);
  assert.equal((await admin.ok('POST', '/shows', { movieId: movie.id, screenId: show.screenId, dates: [far], times: ['10:00', '15:00'], format: '2D', prices: { gold: 25000 } })).added, 2);
  const h = await admin.ok('POST', `/shows/${show.id}/hold`, { hold: H(7), seats: ['J1'].filter(() => screen.layout.rows.length >= 10).concat(screen.layout.rows.length >= 10 ? [] : ['G1']) });
  await admin.ok('POST', '/till/bookings', { showId: show.id, hold: H(7), method: 'cash', expect: show.prices.gold });
  assert.equal(h.mine.length, 1);
  await admin.no(409, 'PUT', `/screens/${screen.id}`, { ...screen, layout: { ...screen.layout, rows: screen.layout.rows.slice(0, 3) } });
  await admin.no(400, 'PUT', `/screens/${screen.id}`, { ...screen, layout: { ...screen.layout, rows: [{ label: 'A', category: 'nope', cells: 'sss' }] } });
});

test('till food order goes through the kitchen; stock cannot go negative', async () => {
  const o = await kitchen.ok('POST', '/till/orders', { food: [{ productId: cola.id, qty: 1 }], method: 'cash', expect: cola.price });
  assert.equal(o.payStatus, 'paid'); assert.ok(o.token > 0);
  await admin.ok('PATCH', `/products/${cola.id}/stock`, { stock: 1 });
  await kitchen.no(409, 'POST', '/till/orders', { food: [{ productId: combo.id, qty: 2 }], method: 'cash', expect: combo.price * 2 });
  assert.equal((await admin.ok('GET', '/products')).find((x: any) => x.id === cola.id).stock, 1);
});

test('displays pair by code, follow remote changes and show broadcasts', async () => {
  const { token, code } = await guest.ok('POST', '/display/register');
  assert.equal((await guest.ok('GET', `/display/state?token=${token}`)).code, code);
  await admin.no(404, 'POST', '/displays', { code: '000000', name: 'X', mode: 'menu' });
  const [pl] = await admin.ok('GET', '/playlists');
  const { id } = await admin.ok('POST', '/displays', { code, name: 'Lobby', mode: 'timetable', config: { playlistId: pl.id, interleave: true } });
  let st = await guest.ok('GET', `/display/state?token=${token}`);
  assert.equal(st.paired, true); assert.ok(st.shows.length); assert.equal(st.slides.length, 4);
  for (const mode of ['boxoffice', 'door', 'menu', 'orders', 'flyers']) {
    await admin.ok('PUT', `/displays/${id}`, { name: 'Lobby', mode, config: { playlistId: pl.id } });
    st = await guest.ok('GET', `/display/state?token=${token}`); assert.equal(st.display.mode, mode);
  }
  await admin.ok('PUT', '/broadcast', { message: 'Please leave by the nearest exit', level: 'emergency', displayIds: [] });
  assert.equal((await guest.ok('GET', `/display/state?token=${token}`)).broadcast.level, 'emergency');
  await admin.ok('PUT', '/broadcast', { message: '', level: 'info' });
  assert.equal((await guest.ok('GET', `/display/state?token=${token}`)).broadcast, null);
  assert.equal((await admin.ok('GET', '/displays'))[0].online, true);
  await admin.ok('DELETE', `/displays/${id}`); await guest.no(404, 'GET', `/display/state?token=${token}`);
});

test('uploads accept real images only and are removed cleanly', async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  assert.equal((await admin.req('PUT', '/media?name=x', '<script>alert(1)</script>', true)).status, 415);
  assert.equal((await admin.req('PUT', '/media?name=x', 'tiny', true)).status, 415);
  const m = await admin.req('PUT', '/media?name=Flyer', png, true);
  assert.equal(m.status, 200); assert.equal(m.body.kind, 'image');
  const url = base.replace('/api', '') + m.body.url;
  const f = await fetch(url); assert.equal(f.headers.get('content-type'), 'image/png'); await f.arrayBuffer();
  await admin.ok('DELETE', `/media/${m.body.id}`); assert.equal((await fetch(url)).status, 404);
});

test('cancelling a show cancels its bookings; reports, CSV and backup work', async () => {
  const today = dayKey(Date.now(), 'Asia/Kolkata');
  const r = await admin.ok('GET', `/reports?from=${today}&to=${today}`);
  assert.equal(r.admissions, 1); assert.equal(r.tickets, show.prices.gold); assert.ok(r.food > 0);
  assert.equal(r.byDay[0].tickets + r.byDay[0].food, r.byMethod.reduce((a: number, x: any) => a + x.total, 0));
  const csv = (await admin.req('GET', `/reports/bookings.csv?from=${today}&to=${today}`)).body; assert.match(csv, /Walk-in/);
  assert.equal((await admin.ok('POST', `/shows/${show.id}/cancel`)).bookings, 1);
  assert.equal((await admin.ok('GET', `/reports?from=${today}&to=${today}`)).tickets, 0);
  const res = await fetch(base + '/backup', { headers: { cookie: admin.cookie } });
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('latin1', 0, 15), 'SQLite format 3');
});

test('film lookup: Wikidata needs no key, TMDB adds artwork, and only known art hosts are fetched', async () => {
  const real = globalThis.fetch, asked: string[] = [];
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const claim = (v: unknown) => ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value: v } } });
  const name = (n: string) => ({ labels: { en: { value: n } } });
  const fake = (u: URL): unknown => {
    const q = u.searchParams;
    if (u.host === 'www.wikidata.org') {
      if (q.get('list') === 'search') return { query: { search: [{ title: 'Q1' }] } };
      if (q.get('ids') === 'Q1') return { entities: { Q1: { id: 'Q1', ...name('Test Film'), descriptions: { en: { value: '2024 film' } }, sitelinks: { enwiki: { title: 'Test Film' } }, claims: { P577: [claim({ time: '+2024-10-31T00:00:00Z', precision: 11 }), claim({ time: '+2024-00-00T00:00:00Z', precision: 9 })], P2047: [claim({ amount: '+169', unit: 'http://www.wikidata.org/entity/Q7727' })], P57: [claim({ id: 'Q2' })], P161: [claim({ id: 'Q3' }), claim({ id: 'Q4' })], P136: [claim({ id: 'Q5' })] } } } };
      return { entities: { Q2: name('A Director'), Q3: name('First Star'), Q4: name('Second Star'), Q5: name('action film') } };
    }
    if (u.host === 'en.wikipedia.org') return { query: { pages: [{ extract: 'Test Film is a film.' }] } };
    if (u.host === 'image.tmdb.org') return png;
    if (q.get('api_key') === 'b'.repeat(32)) return 401;
    if (u.pathname === '/3/configuration') return {};
    if (u.pathname === '/3/movie/now_playing') { assert.equal(q.get('region'), 'IN'); return { results: [{ id: 7, title: 'Now Film', original_language: 'ta', release_date: '2026-12-20', poster_path: '/p.jpg' }] }; }
    if (u.pathname === '/3/movie/7') return { title: 'Now Film', overview: 'A story.', runtime: 141, original_language: 'ta', release_date: '2026-12-01', genres: [{ name: 'Drama' }], poster_path: '/p.jpg', backdrop_path: '/b.jpg', credits: { cast: [{ name: 'Star' }], crew: [{ job: 'Director', name: 'Boss' }] }, videos: { results: [{ site: 'YouTube', type: 'Teaser', key: 'aaaaaaaaaaa' }, { site: 'YouTube', type: 'Trailer', key: 'bbbbbbbbbbb' }] }, release_dates: { results: [{ iso_3166_1: 'IN', release_dates: [{ type: 3, certification: 'U/A', release_date: '2026-12-20T00:00:00.000Z' }] }] } };
    return 404;
  };
  globalThis.fetch = (async (u: string | URL | Request, o?: RequestInit) => {
    const url = new URL(String(u));
    if (url.hostname === '127.0.0.1') return real(u as string, o);
    asked.push(url.host);
    const r = fake(url);
    return typeof r === 'number' ? new Response('{}', { status: r }) : Buffer.isBuffer(r) ? new Response(new Uint8Array(r)) : Response.json(r);
  }) as typeof fetch;
  try {
    await asha.no(403, 'GET', '/filmdb/search?q=test');
    await admin.no(409, 'GET', '/filmdb/list/now');
    assert.deepEqual(await admin.ok('GET', '/filmdb/search?q=test'), [{ source: 'wikidata', id: 'Q1', title: 'Test Film', year: '2024', note: '2024 film', poster: '' }]);
    const w = await admin.ok('GET', '/filmdb/wikidata/Q1');
    assert.deepEqual([w.duration, w.releaseDate, w.cast, w.director, w.genre, w.synopsis, w.status], [169, '2024-10-31', 'First Star, Second Star', 'A Director', 'action', 'Test Film is a film.', 'now']);
    await admin.no(400, 'GET', '/filmdb/wikidata/7'); await admin.no(400, 'GET', '/filmdb/tmdb/..%2Faccount');

    await admin.no(400, 'PUT', '/filmdb', { key: 'b'.repeat(32) });
    assert.equal((await admin.ok('GET', '/filmdb')).tmdb, false);
    await admin.ok('PUT', '/filmdb', { key: 'a'.repeat(32) });
    assert.equal(JSON.stringify(await guest.ok('GET', '/venue')).includes('a'.repeat(32)), false);
    assert.equal((await admin.ok('GET', '/filmdb/list/now'))[0].note, 'Tamil');
    const d = await admin.ok('GET', '/filmdb/tmdb/7');
    assert.deepEqual([d.certificate, d.releaseDate, d.language, d.director, d.trailer], ['U/A', '2026-12-20', 'Tamil', 'Boss', 'https://www.youtube.com/watch?v=bbbbbbbbbbb']);
    const { id } = await admin.ok('POST', '/movies', d), saved = await admin.ok('GET', `/movies/${id}`);
    assert.match(saved.poster, /^\/media\/.+\.png$/); assert.match(saved.backdrop, /^\/media\//); assert.equal(saved.source, 'tmdb:7');
    asked.length = 0;
    await admin.ok('PUT', `/movies/${id}`, { ...saved, poster: 'http://169.254.169.254/x', backdrop: 'https://image.tmdb.org.evil.test/x' });
    assert.deepEqual(asked, []); assert.equal((await admin.ok('GET', `/movies/${id}`)).poster, 'http://169.254.169.254/x');
  } finally { globalThis.fetch = real; }
});

test('single-screen mode allows exactly one active screen', async () => {
  await admin.no(409, 'PUT', '/settings', { venue: { type: 'single' } });
  const list = await admin.ok('GET', '/screens');
  db.run('UPDATE screens SET active=0 WHERE id=?', list[1].id);
  await admin.ok('PUT', '/settings', { venue: { type: 'single' } });
  await admin.no(409, 'POST', '/screens', { name: 'Extra', layout: list[0].layout });
  await admin.no(400, 'PUT', '/settings', { payments: { upi: true, upiId: 'nope' } });
});
