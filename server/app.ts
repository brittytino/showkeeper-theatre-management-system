import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { rm, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { randomInt, randomUUID } from 'node:crypto';
import { capacityOf, makeLayout, seatsOf, type Layout, type PresetId } from '../shared/layout.ts';
import { addDays, dayKey, dayRange, isTimeZone, zonedToUtc } from '../shared/time.ts';
import type { Broadcast, Display, DisplayConfig, DisplayState, Enquiry, Media, Movie, Playlist, Product, Promo, Report, Role, Screen, Slide, SlideItem, User } from '../shared/types.ts';
import { DATA_DIR, MEDIA_DIR, all, backupTo, get, insert, isInstalled, run, setSetting, setting, settings, tx, update } from './db.ts';
import { HttpError, audit, can, checkPassword, clearLimit, currentUser, endSession, fail, guard, hashPassword, idOf, isStaff, limit, must, needUser, parse, publish, secret, sse, startSession, toUser } from './core.ts';
import * as sales from './sales.ts';
import { seedDemo } from './demo.ts';
import { checkTmdb, fetchArt, filmDetails, listFilms, searchFilms, tmdbKey } from './filmdb.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

// Row mappers
const toMovie = (r: Row): Movie => ({ id: r.id, title: r.title, synopsis: r.synopsis, duration: r.duration, genre: r.genre, language: r.language, certificate: r.certificate, cast: r.cast_list, director: r.director, poster: r.poster, backdrop: r.backdrop, source: r.source, trailer: r.trailer, releaseDate: r.release_date, status: r.status });
const toScreen = (r: Row): Screen => ({ id: r.id, name: r.name, kind: r.kind, layout: JSON.parse(r.layout), capacity: r.capacity, active: !!r.active });
const toProduct = (r: Row): Product => ({ id: r.id, name: r.name, category: r.category, price: r.price, image: r.image, description: r.description, veg: !!r.veg, available: !!r.available && (r.stock === null || r.stock > 0), stock: r.stock, lowStock: r.low_stock, combo: JSON.parse(r.combo) });
const toPromo = (r: Row): Promo => ({ id: r.id, code: r.code, kind: r.kind, value: r.value, maxDiscount: r.max_discount, minSpend: r.min_spend, appliesTo: r.applies_to, startsOn: r.starts_on, endsOn: r.ends_on, usageLimit: r.usage_limit, used: r.used, active: !!r.active });
const toMedia = (r: Row): Media => ({ id: r.id, name: r.name, file: r.file, url: `/media/${r.file}`, kind: r.kind, size: r.size, createdAt: r.created_at });
const toPlaylist = (r: Row): Playlist => ({ id: r.id, name: r.name, items: JSON.parse(r.items) });
const toDisplay = (r: Row): Display => ({ id: r.id, name: r.name, location: r.location, mode: r.mode, config: JSON.parse(r.config), lastSeen: r.last_seen, online: Date.now() - r.last_seen < 75_000 });
const toEnquiry = (r: Row): Enquiry => ({ id: r.id, name: r.name, phone: r.phone, email: r.email, date: r.date, guests: r.guests, kind: r.kind, message: r.message, status: r.status, createdAt: r.created_at });

// Request shapes
const text = (max = 200) => z.string().trim().max(max);
const need = (max = 200) => text(max).min(1, 'is required');
const money = z.number().int().min(0).max(100_000_000);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be a date').refine((d) => !Number.isNaN(Date.parse(d)), 'must be a date');
const dayOrEmpty = z.union([day, z.literal('')]);
const link = text(500).refine((v) => v === '' || /^(https?:\/\/|\/media\/)/.test(v), 'must be a web address or an uploaded file');
const email = text(200).email('must be a valid email');
const password = z.string().min(8, 'must be at least 8 characters').max(200);
const ids = z.object({ email, password, name: need(80), phone: text(30).default('') });
const food = z.array(z.object({ productId: z.number().int(), qty: z.number().int().min(1).max(50) })).max(50).default([]);
const cart = z.object({ showId: z.number().int().optional(), hold: text(64).optional(), food, promo: text(40).optional(), points: z.number().int().min(0).optional() });
const payStaff = z.enum(['cash', 'card', 'upi']);
const S = {
  settings: z.object({
    venue: z.object({ name: need(80), type: z.enum(['single', 'multi']), tagline: text(160), address: text(300), phone: text(40), email: text(200), currency: z.string().regex(/^[A-Z]{3}$/, 'must be a 3-letter code'), locale: need(20), timezone: text(60).refine(isTimeZone, 'is not a known time zone') }).partial(),
    tickets: z.object({ maxSeats: z.number().int().min(1).max(50), holdMinutes: z.number().int().min(1).max(60), fee: money, taxPct: z.number().min(0).max(100), cancelMinutes: z.number().int().min(0).max(10080), releaseMinutes: z.number().int().min(0).max(1440), turnaroundMinutes: z.number().int().min(0).max(240), formats: z.array(z.object({ name: need(20), extra: money })).min(1).max(12) }).partial(),
    food: z.object({ taxPct: z.number().min(0).max(100), seatDelivery: z.boolean() }).partial(),
    payments: z.object({ counter: z.boolean(), upi: z.boolean(), upiId: text(100) }).partial(),
    loyalty: z.object({ enabled: z.boolean(), earnPer100: z.number().min(0).max(100), pointValue: z.number().int().min(1).max(1_000_000) }).partial(),
  }).partial(),
  movie: z.object({ title: need(160), synopsis: text(3000).default(''), duration: z.number().int().min(1).max(600), genre: text(80).default(''), language: text(60).default(''), certificate: text(20).default(''), cast: text(500).default(''), director: text(160).default(''), poster: link.default(''), backdrop: link.default(''), source: z.string().regex(/^((tmdb:\d+)|(wikidata:Q\d+))?$/).default(''), trailer: link.default(''), releaseDate: dayOrEmpty.default(''), status: z.enum(['now', 'soon', 'archived']).default('now') }),
  layout: z.object({
    categories: z.array(z.object({ id: z.string().regex(/^[a-z0-9-]{1,30}$/), name: need(30), color: z.string().regex(/^#[0-9a-f]{6}$/i), price: money })).min(1).max(8),
    rows: z.array(z.object({ label: z.string().regex(/^[A-Z]{1,3}$/, 'must be 1 to 3 capital letters'), category: z.string(), cells: z.string().regex(/^[swx_]{1,60}$/) })).min(1).max(60),
  }).refine((l) => new Set(l.rows.map((r) => r.label)).size === l.rows.length, 'Row labels must be different.')
    .refine((l) => l.rows.every((r) => l.categories.some((c) => c.id === r.category)), 'Every row needs a category.')
    .refine((l) => capacityOf(l) > 0, 'Add at least one seat.'),
  product: z.object({ name: need(80), category: z.enum(['popcorn', 'drinks', 'combos', 'snacks', 'desserts']), price: money, image: link.default(''), description: text(400).default(''), veg: z.boolean().default(true), available: z.boolean().default(true), stock: z.number().int().min(0).nullable().default(null), lowStock: z.number().int().min(0).default(10), combo: z.array(z.object({ productId: z.number().int(), qty: z.number().int().min(1).max(20) })).max(12).default([]) }),
  promo: z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{3,20}$/, 'use 3 to 20 letters or numbers'), kind: z.enum(['percent', 'flat']), value: z.number().int().min(1), maxDiscount: money.default(0), minSpend: money.default(0), appliesTo: z.enum(['all', 'tickets', 'food']).default('all'), startsOn: dayOrEmpty.default(''), endsOn: dayOrEmpty.default(''), usageLimit: z.number().int().min(0).default(0), active: z.boolean().default(true) }).refine((p) => p.kind !== 'percent' || p.value <= 100, 'A percentage cannot be more than 100.'),
  playlist: z.object({
    name: need(80),
    items: z.array(z.intersection(
      z.object({ seconds: z.number().min(2).max(3600), from: dayOrEmpty.optional(), until: dayOrEmpty.optional() }),
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('media'), mediaId: z.number().int() }),
        z.object({ type: z.literal('film'), movieId: z.number().int() }),
        z.object({ type: z.literal('message'), title: need(120), body: text(400), tone: z.enum(['coral', 'butter', 'pistachio', 'dusk']) }),
      ]),
    )).max(100),
  }),
  display: z.object({ name: need(60), location: text(80).default(''), mode: z.enum(['timetable', 'boxoffice', 'door', 'menu', 'orders', 'flyers']), config: z.object({ screenId: z.number().int().nullable().optional(), playlistId: z.number().int().nullable().optional(), interleave: z.boolean().optional(), rotate: z.union([z.literal(0), z.literal(90), z.literal(270)]).optional(), category: text(20).optional() }).default({}) }),
};

export const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
app.use((_req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-src https://www.youtube-nocookie.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
  });
  next();
});

const api = express.Router();
api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
const me = (res: Response) => res.locals.user as User;
const theatreDay = () => dayKey(Date.now(), settings().venue.timezone);

// Health, venue, setup
api.get('/health', (_req, res) => { get('SELECT 1'); res.json({ ok: true }); });

// File upload streams straight to disk, so it must come before the JSON parser.
const LIMITS = { image: 25 * 2 ** 20, video: Number(process.env.MAX_VIDEO_MB || 1024) * 2 ** 20 };
function sniff(b: Buffer): { ext: string; kind: 'image' | 'video' } | null {
  const a = b.toString('latin1', 0, 16);
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', kind: 'image' };
  if (a.startsWith('\x89PNG')) return { ext: 'png', kind: 'image' };
  if (a.startsWith('GIF8')) return { ext: 'gif', kind: 'image' };
  if (a.startsWith('RIFF') && a.slice(8, 12) === 'WEBP') return { ext: 'webp', kind: 'image' };
  if (a.slice(4, 8) === 'ftyp') return a.slice(8, 12).startsWith('avif') ? { ext: 'avif', kind: 'image' } : { ext: 'mp4', kind: 'video' };
  if (b.readUInt32BE(0) === 0x1a45dfa3) return { ext: 'webm', kind: 'video' };
  return null;
}
api.put('/media', guard('programme', 'signage'), async (req, res) => {
  const tmp = join(MEDIA_DIR, `.upload-${randomUUID()}`);
  let type: ReturnType<typeof sniff> = null, size = 0, head = Buffer.alloc(0);
  try {
    await pipeline(req, async function* (src) {
      for await (const chunk of src as AsyncIterable<Buffer>) {
        size += chunk.length;
        if (!type) {
          head = Buffer.concat([head, chunk]);
          if (head.length < 16) continue;
          type = sniff(head) ?? fail(415, 'Please upload a JPG, PNG, WebP, GIF, AVIF, MP4 or WebM file.');
          yield head;
        } else yield chunk;
        if (size > LIMITS[type!.kind]) fail(413, `That ${type!.kind} is too large (limit ${LIMITS[type!.kind] / 2 ** 20} MB).`);
      }
    }, createWriteStream(tmp));
    if (!type) return fail(415, 'That file is empty or not a supported type.');
    const t = type as { ext: string; kind: 'image' | 'video' };
    const file = `${randomUUID()}.${t.ext}`;
    await rename(tmp, join(MEDIA_DIR, file));
    const id = insert('media', { name: String(req.query.name || 'Untitled').slice(0, 120), file, kind: t.kind, size, created_at: Date.now() });
    res.json(toMedia(get('SELECT * FROM media WHERE id=?', id)!));
  } finally { await rm(tmp, { force: true }); }
});

api.use(express.json({ limit: '1mb' }));

api.get('/venue', (_req, res) => { res.json({ installed: isInstalled(), settings: settings() }); });
api.post('/setup', async (req, res) => {
  if (isInstalled()) fail(409, 'This theatre is already set up.');
  const b = parse(z.object({
    admin: ids, venue: S.settings.shape.venue.unwrap(), demo: z.boolean(),
    screens: z.array(z.object({ name: need(40), preset: z.enum(['studio', 'standard', 'grand']) })).min(1).max(30),
  }), req.body);
  if (b.venue.type === 'single' && b.screens.length > 1) fail(400, 'A single-screen theatre has one screen.');
  const pass = await hashPassword(b.admin.password);
  const id = tx(() => {
    if (isInstalled()) fail(409, 'This theatre is already set up.');
    setSetting('settings', { venue: b.venue });
    for (const s of b.screens) { const l = makeLayout(s.preset as PresetId); insert('screens', { name: s.name, layout: JSON.stringify(l), capacity: capacityOf(l) }); }
    insert('playlists', { name: 'House playlist', items: '[]' });
    const uid = insert('users', { email: b.admin.email, name: b.admin.name, phone: b.admin.phone, role: 'admin', pass, created_at: Date.now() });
    if (b.demo) seedDemo();
    return uid;
  });
  startSession(req, res, id, true);
  res.json({ user: toUser(get('SELECT * FROM users WHERE id=?', id)!) });
});

// Accounts
api.get('/me', (req, res) => { res.json({ user: currentUser(req) }); });
api.post('/login', async (req, res) => {
  const b = parse(z.object({ email: text(200), password: z.string().max(200), remember: z.boolean().default(false) }), req.body);
  const key = `login:${b.email.toLowerCase()}`;
  limit(key, 8, 10 * 60_000); limit(`login-ip:${req.ip}`, 60, 10 * 60_000);
  const u = get('SELECT * FROM users WHERE email=?', b.email);
  const ok = await checkPassword(b.password, u?.pass ?? `${'0'.repeat(32)}:${'0'.repeat(128)}`);
  if (!u || !ok || !u.active) return fail(401, 'That email and password do not match.');
  clearLimit(key);
  startSession(req, res, u.id, b.remember);
  res.json({ user: toUser(u) });
});
api.post('/signup', async (req, res) => {
  limit(`signup:${req.ip}`, 20, 60 * 60_000);
  if (!isInstalled()) fail(409, 'Finish setup first.');
  const b = parse(ids, req.body);
  const pass = await hashPassword(b.password);
  if (get('SELECT 1 FROM users WHERE email=?', b.email)) fail(409, 'There is already an account with that email.');
  const id = insert('users', { email: b.email, name: b.name, phone: b.phone, pass, role: 'customer', created_at: Date.now() });
  startSession(req, res, id, false);
  res.json({ user: toUser(get('SELECT * FROM users WHERE id=?', id)!) });
});
api.post('/logout', (req, res) => { endSession(req, res); res.json({}); });
api.patch('/me', async (req, res) => {
  const u = needUser(req);
  const b = parse(z.object({ name: need(80).optional(), phone: text(30).optional(), password: password.optional(), current: z.string().max(200).optional() }), req.body);
  if (b.password) {
    limit(`pw:${u.id}`, 8, 10 * 60_000);
    if (!(await checkPassword(b.current ?? '', get('SELECT pass FROM users WHERE id=?', u.id)!.pass))) fail(403, 'Your current password is not right.');
    update('users', u.id, { pass: await hashPassword(b.password) });
    run('DELETE FROM sessions WHERE user_id=?', u.id);
    startSession(req, res, u.id, true);
  }
  if (b.name) update('users', u.id, { name: b.name });
  if (b.phone !== undefined) update('users', u.id, { phone: b.phone });
  res.json({ user: toUser(get('SELECT * FROM users WHERE id=?', u.id)!) });
});

// Live updates: topic names only, no data
api.get('/events', (req, res) => { const topics = new Set(String(req.query.topics ?? '').split(',').slice(0, 20)); sse(req, res, (t) => topics.has(t)); });

// Films
api.get('/movies', (req, res) => { res.json(all(`SELECT * FROM movies ${can(currentUser(req), 'programme') ? '' : "WHERE status!='archived'"} ORDER BY CASE status WHEN 'now' THEN 0 WHEN 'soon' THEN 1 ELSE 2 END, title`).map(toMovie)); });
api.get('/movies/:id', (req, res) => { res.json(toMovie(must(get('SELECT * FROM movies WHERE id=?', idOf(req)), 'Film'))); });
const movieRow = (b: z.infer<typeof S.movie>) => ({ title: b.title, synopsis: b.synopsis, duration: b.duration, genre: b.genre, language: b.language, certificate: b.certificate, cast_list: b.cast, director: b.director, poster: b.poster, backdrop: b.backdrop, source: b.source, trailer: b.trailer, release_date: b.releaseDate, status: b.status });
const changedFilms = () => publish('movies', 'shows', 'signage');
/** Copies film database artwork into the media library. Any other link, or a failed download, is left as it is. */
async function keepArt(url: string, name: string) {
  const b = await fetchArt(url, LIMITS.image), t = b && sniff(b);
  if (!b || t?.kind !== 'image') return url;
  const file = `${randomUUID()}.${t.ext}`;
  await writeFile(join(MEDIA_DIR, file), b);
  insert('media', { name: name.slice(0, 120), file, kind: 'image', size: b.length, created_at: Date.now() });
  return `/media/${file}`;
}
async function filmBody(req: Request) {
  const b = parse(S.movie, req.body);
  const [poster, backdrop] = await Promise.all([keepArt(b.poster, `${b.title} poster`), keepArt(b.backdrop, `${b.title} backdrop`)]);
  return movieRow({ ...b, poster, backdrop });
}
api.post('/movies', guard('programme'), async (req, res) => { const id = insert('movies', await filmBody(req)); changedFilms(); res.json({ id }); });
api.put('/movies/:id', guard('programme'), async (req, res) => {
  const id = idOf(req);
  must(get('SELECT id FROM movies WHERE id=?', id), 'Film');
  update('movies', id, await filmBody(req)); changedFilms(); res.json({});
});
api.delete('/movies/:id', guard('programme'), (req, res) => {
  const id = idOf(req);
  if (get("SELECT 1 FROM shows WHERE movie_id=? AND status='scheduled' AND ends_at>?", id, Date.now())) fail(409, 'This film still has upcoming shows. Cancel those first.');
  const used = !!get('SELECT 1 FROM shows WHERE movie_id=?', id);
  if (used) update('movies', id, { status: 'archived' }); else run('DELETE FROM movies WHERE id=?', id);
  audit(me(res), used ? 'Archived film' : 'Deleted film', String(id)); changedFilms();
  res.json({ archived: used });
});

// Film database lookup
const lookup = (res: Response) => limit(`filmdb:${me(res).id}`, 120, 60_000);
api.get('/filmdb', guard('programme'), (_req, res) => { res.json({ tmdb: !!tmdbKey() }); });
api.put('/filmdb', guard('settings'), async (req, res) => {
  const { key } = parse(z.object({ key: text(600).refine((k) => k === '' || /^[\w.-]{20,}$/.test(k), 'does not look like a TMDB key') }), req.body);
  if (key) await checkTmdb(key);
  setSetting('tmdb', key); audit(me(res), key ? 'Connected TMDB' : 'Disconnected TMDB'); publish('filmdb'); res.json({ tmdb: !!key });
});
api.get('/filmdb/search', guard('programme'), async (req, res) => { lookup(res); res.json(await searchFilms(parse(need(120), req.query.q))); });
api.get('/filmdb/list/:kind', guard('programme'), async (req, res) => { lookup(res); res.json(await listFilms(parse(z.enum(['now', 'soon']), req.params.kind))); });
api.get('/filmdb/:source/:id', guard('programme'), async (req, res) => {
  lookup(res);
  const p = parse(z.union([z.object({ source: z.literal('tmdb'), id: z.string().regex(/^\d{1,9}$/) }), z.object({ source: z.literal('wikidata'), id: z.string().regex(/^Q\d{1,12}$/) })]), req.params);
  res.json(await filmDetails(p.source, p.id));
});

// Screens
api.get('/screens', (req, res) => { res.json(all(`SELECT * FROM screens ${isStaff(currentUser(req)) ? '' : 'WHERE active=1'} ORDER BY id`).map(toScreen)); });
const screenBody = z.object({ name: need(40), kind: text(40).default(''), active: z.boolean().default(true), layout: S.layout });
api.post('/screens', guard('programme'), (req, res) => {
  const b = parse(screenBody, req.body);
  if (settings().venue.type === 'single' && get('SELECT 1 FROM screens WHERE active=1')) fail(409, 'This theatre is set up as single screen. Switch it to multi-screen in Settings to add another.');
  const id = insert('screens', { name: b.name, kind: b.kind, active: +b.active, layout: JSON.stringify(b.layout), capacity: capacityOf(b.layout) });
  audit(me(res), 'Added screen', b.name); publish('screens', 'signage'); res.json({ id });
});
api.put('/screens/:id', guard('programme'), (req, res) => {
  const id = idOf(req), b = parse(screenBody, req.body);
  tx(() => {
    must(get('SELECT 1 FROM screens WHERE id=?', id), 'Screen');
    const ok = new Set(seatsOf(b.layout as Layout).filter((x) => x.kind !== 'x').map((x) => x.id));
    const lost = all('SELECT DISTINCT t.seat FROM seats_taken t JOIN shows s ON s.id=t.show_id WHERE s.screen_id=? AND s.ends_at>? AND t.booking_id IS NOT NULL', id, Date.now()).map((r) => r.seat as string).filter((x) => !ok.has(x));
    if (lost.length) fail(409, `These seats are already sold for upcoming shows and cannot be removed: ${lost.slice(0, 8).join(', ')}${lost.length > 8 ? '…' : ''}.`);
    if (!b.active && get("SELECT 1 FROM shows WHERE screen_id=? AND status='scheduled' AND ends_at>?", id, Date.now())) fail(409, 'This screen still has upcoming shows. Cancel those first.');
    if (b.active && settings().venue.type === 'single' && get('SELECT 1 FROM screens WHERE active=1 AND id!=?', id)) fail(409, 'A single-screen theatre can only have one active screen.');
    update('screens', id, { name: b.name, kind: b.kind, active: +b.active, layout: JSON.stringify(b.layout), capacity: capacityOf(b.layout) });
    // New price categories need a price on shows that were already scheduled.
    for (const s of all('SELECT id,prices FROM shows WHERE screen_id=? AND ends_at>?', id, Date.now())) {
      const prices = JSON.parse(s.prices);
      for (const c of b.layout.categories) prices[c.id] ??= c.price;
      update('shows', s.id, { prices: JSON.stringify(prices) });
    }
  });
  audit(me(res), 'Changed screen', b.name); publish('screens', 'shows', 'signage'); res.json({});
});
api.delete('/screens/:id', guard('programme'), (req, res) => {
  const id = idOf(req);
  if (get('SELECT 1 FROM shows WHERE screen_id=?', id)) fail(409, 'This screen has show history, so it cannot be deleted. Turn it off instead.');
  run('DELETE FROM screens WHERE id=?', id); publish('screens', 'signage'); res.json({});
});

// Shows
api.get('/shows', (req, res) => {
  const tz = settings().venue.timezone;
  const q = parse(z.object({ date: day.optional(), days: z.coerce.number().int().min(1).max(31).default(1), movieId: z.coerce.number().int().optional() }), req.query);
  const from = q.date ?? theatreDay();
  const staff = isStaff(currentUser(req));
  res.json(sales.listShows(`s.starts_at>=? AND s.starts_at<? ${q.movieId ? 'AND s.movie_id=?' : 'AND ?=0'} ${staff ? '' : "AND s.status='scheduled'"}`, dayRange(from, tz)[0], dayRange(addDays(from, q.days - 1), tz)[1], q.movieId ?? 0));
});
api.get('/shows/:id', (req, res) => {
  const show = must(sales.findShow(idOf(req)), 'Show');
  res.json({ show, movie: toMovie(get('SELECT * FROM movies WHERE id=?', show.movieId)!), screen: toScreen(get('SELECT * FROM screens WHERE id=?', show.screenId)!) });
});
api.get('/shows/:id/seats', (req, res) => { res.json(sales.seatStatus(idOf(req), String(req.query.hold ?? ''))); });
api.post('/shows/:id/hold', (req, res) => {
  const b = parse(z.object({ hold: z.string().min(16).max(64), seats: z.array(text(8)).max(100) }), req.body);
  limit(`hold:${req.ip}`, 600, 60_000);
  res.json(sales.holdSeats(idOf(req), b.hold, [...new Set(b.seats)], can(currentUser(req), 'boxoffice')));
});
api.post('/shows', guard('programme'), (req, res) => {
  const b = parse(z.object({ movieId: z.number().int(), screenId: z.number().int(), dates: z.array(day).min(1).max(60), times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'must be a time')).min(1).max(12), format: need(20), prices: z.record(money) }), req.body);
  const s = settings();
  const n = tx(() => {
    const movie = must(get('SELECT * FROM movies WHERE id=?', b.movieId), 'Film'), screen = must(get('SELECT * FROM screens WHERE id=? AND active=1', b.screenId), 'Screen');
    const layout = JSON.parse(screen.layout) as Layout;
    const prices = Object.fromEntries(layout.categories.map((c) => [c.id, b.prices[c.id] ?? c.price]));
    const clashes: string[] = [];
    let count = 0;
    for (const d of new Set(b.dates)) for (const t of new Set(b.times)) {
      const start = zonedToUtc(d, t, s.venue.timezone), end = start + movie.duration * 60_000, gap = s.tickets.turnaroundMinutes * 60_000;
      if (start < Date.now()) fail(400, `${d} ${t} is in the past.`);
      const hit = get("SELECT m.title FROM shows s JOIN movies m ON m.id=s.movie_id WHERE s.screen_id=? AND s.status='scheduled' AND ?<s.ends_at+? AND ?>s.starts_at", b.screenId, start, gap, end + gap);
      if (hit) { clashes.push(`${d} ${t} (${hit.title})`); continue; }
      insert('shows', { movie_id: b.movieId, screen_id: b.screenId, starts_at: start, ends_at: end, format: b.format, prices: JSON.stringify(prices) });
      count++;
    }
    if (clashes.length) fail(409, `Nothing was added. ${screen.name} is busy at: ${clashes.slice(0, 4).join('; ')}${clashes.length > 4 ? ` and ${clashes.length - 4} more` : ''}.`);
    return count;
  });
  audit(me(res), 'Scheduled shows', `${n} added`); publish('shows', 'signage'); res.json({ added: n });
});
api.patch('/shows/:id', guard('programme'), (req, res) => {
  const b = parse(z.object({ prices: z.record(money), format: need(20) }), req.body);
  must(update('shows', idOf(req), { prices: JSON.stringify(b.prices), format: b.format }) || null, 'Show');
  audit(me(res), 'Changed show prices', req.params.id as string); publish('shows', 'signage'); res.json({});
});
api.post('/shows/:id/cancel', guard('programme'), (req, res) => {
  const id = idOf(req);
  const n = tx(() => {
    const s = must(sales.findShow(id), 'Show');
    if (s.status === 'cancelled') fail(409, 'This show is already cancelled.');
    if (s.endsAt < Date.now()) fail(409, 'This show has already finished.');
    update('shows', id, { status: 'cancelled' });
    const list = all("SELECT id FROM bookings WHERE show_id=? AND status='confirmed'", id);
    list.forEach((x) => sales.cancelBooking(x.id));
    run('DELETE FROM seats_taken WHERE show_id=?', id);
    return list.length;
  });
  audit(me(res), 'Cancelled show', `#${id}, ${n} bookings`); publish('shows', 'signage', `show:${id}`); res.json({ bookings: n });
});
api.post('/shows/:id/clean', guard('floor'), (req, res) => { must(update('shows', idOf(req), { cleaned_at: Date.now() }) || null, 'Show'); publish('shows'); res.json({}); });

// Checkout, for customers and staff
api.post('/quote', (req, res) => { const u = currentUser(req); res.json(sales.quote({ ...parse(cart, req.body), channel: can(u, 'counter') && req.query.till ? 'counter' : 'web' }, req.query.till ? null : u)); });
const contact = { name: need(80), email: z.union([email, z.literal('')]).default(''), phone: text(30).default('') };
api.post('/bookings', (req, res) => {
  const u = needUser(req);
  const b = parse(cart.extend({ ...contact, phone: need(30), showId: z.number().int(), hold: need(64), method: z.enum(['counter', 'upi']), expect: z.number().int() }), req.body);
  res.json(sales.createBooking(b, u, null));
});
api.post('/till/bookings', guard('boxoffice'), (req, res) => {
  const b = parse(cart.extend({ ...contact, name: text(80).default(''), showId: z.number().int(), hold: need(64), method: payStaff, expect: z.number().int() }), req.body);
  const member = b.phone ? get("SELECT * FROM users WHERE phone=? AND role='customer' AND active=1", b.phone) : undefined;
  res.json(sales.createBooking({ ...b, points: 0, name: b.name || member?.name || 'Walk-in' }, member ? toUser(member) : null, me(res)));
});
api.post('/till/orders', guard('counter'), (req, res) => { res.json(sales.createOrder(parse(z.object({ food, promo: text(40).optional(), method: payStaff, customer: text(80).default(''), expect: z.number().int() }), req.body), null, me(res))); });

// Bookings
api.get('/my/bookings', (req, res) => { res.json(sales.listBookings('user_id=? ORDER BY id DESC LIMIT 200', needUser(req).id)); });
const ownBooking = (req: Request) => {
  const u = needUser(req), b = must(sales.bookingByCode(String(req.params.code)), 'Booking');
  if (b.userId !== u.id && !can(u, 'bookings')) fail(404, 'Booking not found.');
  return { u, b };
};
api.get('/bookings/:code', (req, res) => { res.json(ownBooking(req).b); });
api.post('/bookings/:code/cancel', (req, res) => {
  const { u, b } = ownBooking(req);
  if (!can(u, 'bookings')) {
    const m = settings().tickets.cancelMinutes;
    if (b.checkedInAt) fail(409, 'This booking has already been used.');
    if (b.show.startsAt - Date.now() < m * 60_000) fail(409, `Bookings can be cancelled up to ${m} minutes before the show. Please ask at the box office.`);
  }
  sales.cancelBooking(b.id); audit(u, 'Cancelled booking', b.code); res.json({});
});
api.post('/bookings/:code/order', (req, res) => {
  const { u, b } = ownBooking(req);
  const x = parse(z.object({ food, expect: z.number().int() }), req.body);
  if (!settings().food.seatDelivery) fail(409, 'Ordering to your seat is switched off here.');
  if (b.status !== 'confirmed' || b.payStatus !== 'paid') fail(409, 'Your tickets need to be paid for before you can order to your seat.');
  if (Date.now() < b.show.startsAt - 60 * 60_000 || Date.now() > b.show.endsAt) fail(409, 'You can order to your seat from an hour before the show until it ends.');
  if (b.orders.filter((o) => o.channel === 'seat' && ['new', 'preparing'].includes(o.status)).length >= 3) fail(409, 'You already have three orders on the way.');
  res.json(sales.createOrder({ ...x, method: 'cash', booking: b }, u, null));
});
api.get('/bookings', guard('bookings'), (req, res) => {
  const q = parse(z.object({ q: text(100).default(''), show: z.coerce.number().int().optional(), filter: z.enum(['all', 'unpaid', 'refunds']).default('all') }), req.query);
  const like = `%${q.q.replace(/[%_\\]/g, '\\$&')}%`;
  const extra = { all: '', unpaid: "AND status='confirmed' AND pay_status='pending'", refunds: "AND pay_status='refund_due'" }[q.filter];
  res.json(sales.listBookings(`(code LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\' OR phone LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\') AND (?=0 OR show_id=?) ${extra} ORDER BY id DESC LIMIT 150`, like, like, like, like, q.show ?? 0, q.show ?? 0));
});
api.post('/bookings/:code/pay', guard('bookings'), (req, res) => { const { u, b } = ownBooking(req); sales.markPaid(b.id, parse(z.object({ method: payStaff }), req.body).method); audit(u, 'Took payment', b.code); res.json(sales.bookingByCode(b.code)); });
api.post('/bookings/:code/refund', guard('bookings'), (req, res) => { const { u, b } = ownBooking(req); sales.markRefunded(b.id); audit(u, 'Refunded booking', b.code); res.json({}); });

// Door
api.post('/gate', guard('gate'), (req, res) => {
  const code = parse(z.object({ code: need(300) }), req.body).code.toUpperCase().match(/[A-Z0-9]{8}(?=[^A-Z0-9]*$)/)?.[0] ?? '';
  const out = tx(() => {
    const b = sales.bookingByCode(code);
    if (!b) return { result: 'unknown' as const };
    if (b.status !== 'confirmed') return { result: 'cancelled' as const, booking: b };
    if (b.payStatus !== 'paid') return { result: 'unpaid' as const, booking: b };
    if (b.checkedInAt) return { result: 'used' as const, booking: b };
    if (Date.now() < b.show.startsAt - 90 * 60_000) return { result: 'early' as const, booking: b };
    if (Date.now() > b.show.endsAt) return { result: 'late' as const, booking: b };
    update('bookings', b.id, { checked_in_at: Date.now() });
    return { result: 'ok' as const, booking: sales.bookingByCode(code) };
  });
  if (out.result === 'ok') publish('bookings', 'shows');
  res.json(out);
});

// Food and drink
api.get('/products', (_req, res) => { res.json(all('SELECT * FROM products WHERE deleted=0 ORDER BY category, price').map(toProduct)); });
api.get('/admin/products', guard('counter'), (_req, res) => { res.json(all('SELECT * FROM products WHERE deleted=0 ORDER BY category, name').map((r) => ({ ...toProduct(r), available: !!r.available }))); });
const productRow = (b: z.infer<typeof S.product>) => ({ name: b.name, category: b.category, price: b.price, image: b.image, description: b.description, veg: +b.veg, available: +b.available, stock: b.stock, low_stock: b.lowStock, combo: JSON.stringify(b.combo) });
api.post('/products', guard('programme'), (req, res) => { const id = insert('products', productRow(parse(S.product, req.body))); publish('products'); res.json({ id }); });
api.put('/products/:id', guard('programme'), (req, res) => {
  const id = idOf(req), b = parse(S.product, req.body);
  if (b.combo.some((c) => c.productId === id)) fail(400, 'A combo cannot contain itself.');
  must(update('products', id, productRow(b)) || null, 'Item'); publish('products'); res.json({});
});
api.patch('/products/:id/stock', guard('kitchen'), (req, res) => {
  const b = parse(z.object({ available: z.boolean().optional(), stock: z.number().int().min(0).nullable().optional() }), req.body);
  const row: Record<string, number | null> = {};
  if (b.available !== undefined) row.available = +b.available;
  if (b.stock !== undefined) row.stock = b.stock;
  if (Object.keys(row).length) must(update('products', idOf(req), row) || null, 'Item');
  publish('products'); res.json({});
});
api.delete('/products/:id', guard('programme'), (req, res) => { update('products', idOf(req), { deleted: 1 }); publish('products'); res.json({}); });
api.get('/orders', guard('kitchen', 'counter'), (_req, res) => { res.json(sales.listOrders("o.created_at>? AND (o.status IN ('new','preparing','ready') OR (o.status IN ('done','cancelled') AND o.created_at>?)) AND NOT (o.channel='web' AND o.pay_status='pending')", Date.now() - 14 * 864e5, Date.now() - 6 * 36e5)); });
api.post('/orders/:id/status', guard('kitchen', 'counter'), (req, res) => { sales.moveOrder(idOf(req), parse(z.object({ status: z.enum(['new', 'preparing', 'ready', 'done', 'cancelled']) }), req.body).status); res.json({}); });
api.post('/orders/:id/refund', guard('bookings'), (req, res) => { sales.refundOrder(idOf(req)); audit(me(res), 'Refunded order', req.params.id as string); res.json({}); });

// Promo codes
const promoRow = (b: z.infer<typeof S.promo>) => ({ code: b.code, kind: b.kind, value: b.value, max_discount: b.maxDiscount, min_spend: b.minSpend, applies_to: b.appliesTo, starts_on: b.startsOn, ends_on: b.endsOn, usage_limit: b.usageLimit, active: +b.active });
const freeCode = (code: string, id = 0) => { if (get('SELECT 1 FROM promos WHERE code=? AND id!=?', code, id)) fail(409, 'That code already exists.'); };
api.get('/promos', guard('programme'), (_req, res) => { res.json(all('SELECT * FROM promos ORDER BY active DESC, code').map(toPromo)); });
api.post('/promos', guard('programme'), (req, res) => { const b = parse(S.promo, req.body); freeCode(b.code); res.json({ id: insert('promos', promoRow(b)) }); });
api.put('/promos/:id', guard('programme'), (req, res) => { const b = parse(S.promo, req.body); freeCode(b.code, idOf(req)); update('promos', idOf(req), promoRow(b)); res.json({}); });
api.delete('/promos/:id', guard('programme'), (req, res) => { run('DELETE FROM promos WHERE id=?', idOf(req)); res.json({}); });

// Signage library
api.get('/media', guard('signage', 'programme'), (_req, res) => { res.json(all('SELECT * FROM media ORDER BY id DESC').map(toMedia)); });
api.delete('/media/:id', guard('signage'), async (req, res) => {
  const m = must(get('SELECT * FROM media WHERE id=?', idOf(req)), 'File');
  tx(() => {
    for (const p of all('SELECT * FROM playlists')) update('playlists', p.id, { items: JSON.stringify((JSON.parse(p.items) as SlideItem[]).filter((i) => !(i.type === 'media' && i.mediaId === m.id))) });
    for (const [t, c] of [['movies', 'poster'], ['products', 'image'], ['movies', 'trailer']]) run(`UPDATE ${t} SET ${c}='' WHERE ${c}=?`, `/media/${m.file}`);
    run('DELETE FROM media WHERE id=?', m.id);
  });
  await rm(join(MEDIA_DIR, m.file), { force: true });
  publish('signage', 'movies', 'products'); res.json({});
});
api.get('/playlists', guard('signage'), (_req, res) => { res.json(all('SELECT * FROM playlists ORDER BY id').map(toPlaylist)); });
api.post('/playlists', guard('signage'), (req, res) => { const b = parse(S.playlist, req.body); const id = insert('playlists', { name: b.name, items: JSON.stringify(b.items) }); publish('signage'); res.json({ id }); });
api.put('/playlists/:id', guard('signage'), (req, res) => { const b = parse(S.playlist, req.body); must(update('playlists', idOf(req), { name: b.name, items: JSON.stringify(b.items) }) || null, 'Playlist'); publish('signage'); res.json({}); });
api.delete('/playlists/:id', guard('signage'), (req, res) => { run('DELETE FROM playlists WHERE id=?', idOf(req)); publish('signage'); res.json({}); });

// Displays. A TV opens /display, shows a six-digit code, and is adopted from the Signage page.
const waiting = new Map<string, { code: string; seen: number }>();
const tokenOf = (req: Request) => String(req.headers['x-display-token'] ?? req.query.token ?? '');
api.post('/display/register', (req, res) => {
  limit(`display:${req.ip}`, 60, 10 * 60_000);
  for (const [t, w] of waiting) if (Date.now() - w.seen > 15 * 60_000) waiting.delete(t);
  if (waiting.size > 500) fail(429, 'Too many displays are waiting to be paired.');
  let code = '';
  do code = String(randomInt(100_000, 1_000_000)); while ([...waiting.values()].some((w) => w.code === code));
  const token = secret();
  waiting.set(token, { code, seen: Date.now() });
  res.json({ token, code });
});
function resolveSlides(playlistId: number | null | undefined): Slide[] {
  const p = playlistId ? get('SELECT items FROM playlists WHERE id=?', playlistId) : undefined;
  if (!p) return [];
  const today = theatreDay();
  return (JSON.parse(p.items) as SlideItem[]).flatMap((i): Slide[] => {
    if ((i.from && today < i.from) || (i.until && today > i.until)) return [];
    if (i.type === 'message') return [{ type: 'message', seconds: i.seconds, title: i.title, body: i.body, tone: i.tone }];
    if (i.type === 'media') { const m = get('SELECT * FROM media WHERE id=?', i.mediaId); return m ? [{ type: 'media', seconds: i.seconds, kind: m.kind, url: `/media/${m.file}` }] : []; }
    const m = get("SELECT * FROM movies WHERE id=? AND status!='archived'", i.movieId);
    return m ? [{ type: 'film', seconds: i.seconds, movie: toMovie(m), times: sales.listShows("s.movie_id=? AND s.status='scheduled' AND s.starts_at>? AND s.starts_at<?", m.id, Date.now(), dayRange(today, settings().venue.timezone)[1]).map((x) => x.startsAt) }] : [];
  });
}
export function displayState(mode: Display['mode'], config: DisplayConfig, id = 0): DisplayState {
  const now = Date.now(), end = Math.max(dayRange(theatreDay(), settings().venue.timezone)[1], now + 6 * 36e5);
  const bc = setting<Broadcast>('broadcast');
  const out: DisplayState = { paired: true, now, settings: settings(), slides: mode === 'flyers' || config.interleave ? resolveSlides(config.playlistId) : [], broadcast: bc && (!bc.displayIds.length || bc.displayIds.includes(id)) ? bc : null };
  if (mode === 'timetable' || mode === 'boxoffice') out.shows = sales.listShows("s.status='scheduled' AND s.starts_at>? AND s.starts_at<?", now - 20 * 60_000, end).slice(0, 24);
  if (mode === 'door') {
    const sc = config.screenId ? get('SELECT * FROM screens WHERE id=?', config.screenId) : get('SELECT * FROM screens WHERE active=1 ORDER BY id LIMIT 1');
    out.screen = sc ? toScreen(sc) : null;
    out.shows = sc ? sales.listShows("s.status='scheduled' AND s.screen_id=? AND s.ends_at>? AND s.starts_at<?", sc.id, now, end).slice(0, 4) : [];
  }
  if (mode === 'boxoffice') out.categories = Object.fromEntries(all('SELECT id,layout FROM screens').map((r) => [r.id, JSON.parse(r.layout).categories.map((c: any) => ({ id: c.id, name: c.name }))]));
  if (mode === 'menu') out.products = all('SELECT * FROM products WHERE deleted=0 AND available=1 AND (?=\'\' OR category=?) ORDER BY category, price', config.category ?? '', config.category ?? '').map(toProduct).filter((p) => p.available);
  if (mode === 'orders') out.orders = sales.listOrders("o.status IN ('preparing','ready') AND o.channel!='seat' AND o.created_at>?", now - 864e5).filter((o) => o.status === 'preparing' || now - (o.readyAt ?? 0) < 45 * 60_000).map((o) => ({ token: o.token, status: o.status }));
  return out;
}
api.get('/display/state', (req, res) => {
  const t = tokenOf(req), d = t ? get('SELECT * FROM displays WHERE token=?', t) : undefined;
  if (d) {
    run('UPDATE displays SET last_seen=? WHERE id=?', Date.now(), d.id);
    if (Date.now() - d.last_seen > 75_000) publish('displays');
    const display = toDisplay(d);
    res.json({ ...displayState(display.mode, display.config, display.id), display, identify: d.identify });
    return;
  }
  const w = waiting.get(t);
  if (!w) return fail(404, 'This display is not registered.');
  w.seen = Date.now();
  res.json({ paired: false, code: w.code, now: Date.now() } satisfies DisplayState);
});
api.get('/displays', guard('signage'), (_req, res) => { res.json(all('SELECT * FROM displays ORDER BY name').map(toDisplay)); });
const checkDisplay = (b: z.infer<typeof S.display>) => { if (b.config.playlistId) must(get('SELECT 1 FROM playlists WHERE id=?', b.config.playlistId), 'Playlist'); if (b.config.screenId) must(get('SELECT 1 FROM screens WHERE id=?', b.config.screenId), 'Screen'); };
const displayRow = (b: z.infer<typeof S.display>) => ({ name: b.name, location: b.location, mode: b.mode, config: JSON.stringify(b.config) });
api.post('/displays', guard('signage'), (req, res) => {
  const b = parse(S.display.extend({ code: z.string().trim() }), req.body);
  checkDisplay(b);
  const hit = [...waiting].find(([, w]) => w.code === b.code.replace(/\s/g, ''));
  if (!hit) return fail(404, 'No display is showing that code. Check the six digits on the TV.');
  waiting.delete(hit[0]);
  const id = insert('displays', { ...displayRow(b), token: hit[0], last_seen: Date.now() });
  audit(me(res), 'Paired display', b.name); publish('signage', 'displays'); res.json({ id });
});
api.put('/displays/:id', guard('signage'), (req, res) => { const b = parse(S.display, req.body); checkDisplay(b); must(update('displays', idOf(req), displayRow(b)) || null, 'Display'); publish('signage', 'displays'); res.json({}); });
api.post('/displays/:id/identify', guard('signage'), (req, res) => { update('displays', idOf(req), { identify: Date.now() }); publish('signage'); res.json({}); });
api.delete('/displays/:id', guard('signage'), (req, res) => { run('DELETE FROM displays WHERE id=?', idOf(req)); audit(me(res), 'Removed display', req.params.id as string); publish('signage', 'displays'); res.json({}); });
api.get('/preview', guard('signage'), (req, res) => {
  const q = parse(z.object({ mode: S.display.shape.mode, screenId: z.coerce.number().int().optional(), playlistId: z.coerce.number().int().optional(), category: text(20).optional(), interleave: z.string().optional() }), req.query);
  res.json({ ...displayState(q.mode, { ...q, interleave: !!q.interleave }), broadcast: null, display: { id: 0, name: 'Preview', location: '', mode: q.mode, config: { ...q, interleave: !!q.interleave }, lastSeen: 0, online: true } });
});
api.get('/broadcast', guard('signage', 'floor'), (_req, res) => { res.json({ broadcast: setting<Broadcast>('broadcast') }); });
api.put('/broadcast', guard('signage'), (req, res) => {
  const b = parse(z.object({ message: text(300), level: z.enum(['info', 'emergency']), displayIds: z.array(z.number().int()).default([]) }), req.body);
  setSetting('broadcast', b.message ? { ...b, at: Date.now() } : null);
  audit(me(res), b.message ? `Broadcast (${b.level})` : 'Cleared broadcast', b.message); publish('signage', 'broadcast'); res.json({});
});

// Private hire enquiries
api.post('/enquiries', (req, res) => {
  limit(`enquiry:${req.ip}`, 6, 60 * 60_000);
  const b = parse(z.object({ name: need(80), phone: need(30), email: z.union([email, z.literal('')]).default(''), date: dayOrEmpty.default(''), guests: z.number().int().min(0).max(5000).default(0), kind: text(40).default(''), message: text(2000).default('') }), req.body);
  insert('enquiries', { ...b, created_at: Date.now() }); publish('enquiries'); res.json({});
});
api.get('/enquiries', guard('bookings'), (_req, res) => { res.json(all('SELECT * FROM enquiries ORDER BY id DESC LIMIT 300').map(toEnquiry)); });
api.patch('/enquiries/:id', guard('bookings'), (req, res) => { update('enquiries', idOf(req), parse(z.object({ status: z.enum(['new', 'contacted', 'booked', 'closed']) }), req.body)); publish('enquiries'); res.json({}); });

// Reports
function report(from: string, to: string): Report {
  const tz = settings().venue.timezone, a = dayRange(from, tz)[0], z2 = dayRange(to, tz)[1];
  const bookings = all("SELECT b.*, s.starts_at, m.title, c.name AS screen FROM bookings b JOIN shows s ON s.id=b.show_id JOIN movies m ON m.id=s.movie_id JOIN screens c ON c.id=s.screen_id WHERE b.status='confirmed' AND b.pay_status='paid' AND b.paid_at>=? AND b.paid_at<?", a, z2);
  const orders = all("SELECT * FROM orders WHERE pay_status='paid' AND created_at>=? AND created_at<?", a, z2);
  // Attendance figures follow the show date; money follows the payment date.
  const shows = sales.listShows("s.status='scheduled' AND s.starts_at>=? AND s.starts_at<?", a, z2);
  const sum = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  const days = new Map<string, { tickets: number; food: number }>();
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { tickets: 0, food: 0 });
  const method = new Map<string, number>(), channel = new Map<string, number>(), products = new Map<string, { qty: number; revenue: number }>(), revenue = new Map<string, number>();
  for (const b of bookings) { days.get(dayKey(b.paid_at, tz))!.tickets += b.total; sum(method, b.pay_method, b.total); sum(channel, b.channel, b.total); sum(revenue, b.title, b.total); }
  for (const o of orders) {
    days.get(dayKey(o.created_at, tz))!.food += o.total; sum(method, o.pay_method, o.total); sum(channel, o.channel, o.total);
    for (const l of JSON.parse(o.lines)) { const p = products.get(l.name) ?? { qty: 0, revenue: 0 }; p.qty += l.qty; p.revenue += l.qty * l.price; products.set(l.name, p); }
  }
  const film = new Map<string, { admissions: number; seats: number }>(), screen = new Map<string, { admissions: number; capacity: number }>(), hour = new Map<number, number>();
  for (const s of shows) {
    const f = film.get(s.movieTitle) ?? { admissions: 0, seats: 0 }; f.admissions += s.sold; f.seats += s.capacity; film.set(s.movieTitle, f);
    const c = screen.get(s.screenName) ?? { admissions: 0, capacity: 0 }; c.admissions += s.sold; c.capacity += s.capacity; screen.set(s.screenName, c);
    const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(s.startsAt)); hour.set(h, (hour.get(h) ?? 0) + s.sold);
  }
  const T = (l: Row[], k: string) => l.reduce((x, r) => x + r[k], 0);
  const sold = bookings.reduce((x, b) => x + JSON.parse(b.seats).length, 0);
  const tickets = T(bookings, 'total'), foodTotal = T(orders, 'total');
  return {
    from, to, tickets, food: foodTotal, fees: T(bookings, 'fee'), discounts: T(bookings, 'discount') + T(orders, 'discount'), tax: T(bookings, 'tax') + T(orders, 'tax'), admissions: sold, bookings: bookings.length,
    seatsOffered: shows.reduce((x, s) => x + s.capacity, 0), shows: shows.length, spendPerHead: sold ? Math.round(foodTotal / sold) : 0,
    byDay: [...days].map(([d, v]) => ({ day: d, ...v })),
    byFilm: [...new Set([...film.keys(), ...revenue.keys()])].map((t) => ({ title: t, admissions: film.get(t)?.admissions ?? 0, revenue: revenue.get(t) ?? 0, occupancy: film.get(t)?.seats ? film.get(t)!.admissions / film.get(t)!.seats : 0 })).sort((x, y) => y.revenue - x.revenue),
    byScreen: [...screen].map(([name, v]) => ({ name, ...v })), byHour: [...hour].map(([h, n]) => ({ hour: h, admissions: n })).sort((x, y) => x.hour - y.hour),
    byMethod: [...method].map(([m, total]) => ({ method: m, total })), byChannel: [...channel].map(([c, total]) => ({ channel: c, total })),
    topProducts: [...products].map(([name, v]) => ({ name, ...v })).sort((x, y) => y.qty - x.qty).slice(0, 10),
  };
}
const range = (req: Request) => { const r = parse(z.object({ from: day, to: day }), req.query); if (r.from > r.to || addDays(r.from, 400) < r.to) fail(400, 'Choose a range of up to 400 days.'); return r; };
api.get('/reports', guard('reports'), (req, res) => { const r = range(req); res.json(report(r.from, r.to)); });
api.get('/reports/bookings.csv', guard('reports'), (req, res) => {
  const r = range(req), s = settings(), tz = s.venue.timezone;
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: s.venue.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  const cell = (v: unknown) => { let t = String(v ?? ''); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(t)) t = `'${t}`; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const amt = (n: number) => Number((n / 10 ** digits).toFixed(digits));
  const rows = sales.listBookings('created_at>=? AND created_at<? ORDER BY id', dayRange(r.from, tz)[0], dayRange(r.to, tz)[1]);
  const out = [['Code', 'Booked', 'Show date', 'Film', 'Screen', 'Seats', 'Customer', 'Phone', 'Channel', 'Status', 'Payment', 'Method', 'Tickets', 'Food', 'Discount', 'Tax', 'Total'],
    ...rows.map((b) => { const own = b.orders.filter((o) => o.channel !== 'seat'); return [b.code, new Date(b.createdAt).toISOString(), dayKey(b.show.startsAt, tz), b.show.movieTitle, b.show.screenName, b.seats.map((x) => x.id).join(' '), b.name, b.phone, b.channel, b.status, b.payStatus, b.payMethod, amt(b.total), amt(b.grandTotal - b.total), amt(b.discount + own.reduce((x, o) => x + o.discount, 0)), amt(b.tax + own.reduce((x, o) => x + o.tax, 0)), amt(b.grandTotal)]; })];
  res.type('text/csv').attachment(`bookings-${r.from}-to-${r.to}.csv`).send('\ufeff' + out.map((l) => l.map(cell).join(',')).join('\r\n'));
});

// People and settings
api.get('/users', guard('people'), (_req, res) => { res.json(all("SELECT * FROM users ORDER BY role='customer', name LIMIT 1000").map(toUser)); });
const role = z.enum(['admin', 'manager', 'boxoffice', 'kitchen', 'usher', 'customer']);
api.post('/users', guard('people'), async (req, res) => {
  const b = parse(ids.extend({ role }), req.body);
  if (get('SELECT 1 FROM users WHERE email=?', b.email)) fail(409, 'There is already an account with that email.');
  const id = insert('users', { email: b.email, name: b.name, phone: b.phone, role: b.role, pass: await hashPassword(b.password), created_at: Date.now() });
  audit(me(res), 'Added person', `${b.name} (${b.role})`); res.json({ id });
});
api.patch('/users/:id', guard('people'), async (req, res) => {
  const id = idOf(req), b = parse(z.object({ role: role.optional(), active: z.boolean().optional(), password: password.optional(), points: z.number().int().min(0).max(10_000_000).optional() }), req.body);
  const pass = b.password ? await hashPassword(b.password) : null;
  tx(() => {
    must(get('SELECT 1 FROM users WHERE id=?', id), 'Person');
    if (b.role) update('users', id, { role: b.role as Role });
    if (b.active !== undefined) update('users', id, { active: +b.active });
    if (b.points !== undefined) update('users', id, { points: b.points });
    if (pass) update('users', id, { pass });
    if (!get("SELECT 1 FROM users WHERE role='admin' AND active=1")) fail(409, 'There has to be at least one active admin.');
    if (pass || b.active === false) run('DELETE FROM sessions WHERE user_id=?', id);
  });
  audit(me(res), 'Changed person', `#${id}`); res.json({});
});
api.put('/settings', guard('settings'), (req, res) => {
  const b = parse(S.settings, req.body), cur = settings();
  if (b.venue?.type === 'single' && Number(get('SELECT COUNT(*) AS n FROM screens WHERE active=1')!.n) > 1) fail(409, 'Turn off the extra screens before switching to single screen.');
  const next = { venue: { ...cur.venue, ...b.venue }, tickets: { ...cur.tickets, ...b.tickets }, food: { ...cur.food, ...b.food }, payments: { ...cur.payments, ...b.payments }, loyalty: { ...cur.loyalty, ...b.loyalty } };
  if (next.payments.upi && !/^[\w.-]+@[\w.-]+$/.test(next.payments.upiId)) fail(400, 'Enter a valid UPI ID, such as theatre@bank.');
  setSetting('settings', next); audit(me(res), 'Changed settings'); publish('settings', 'signage'); res.json(settings());
});
api.get('/audit', guard('settings'), (_req, res) => { res.json(all('SELECT at,who,action,detail FROM audit ORDER BY id DESC LIMIT 200')); });
api.get('/backup', guard('settings'), async (_req, res) => {
  const file = join(DATA_DIR, `.backup-${randomUUID()}.db`);
  backupTo(file);
  audit(me(res), 'Downloaded backup');
  res.attachment(`showkeeper-backup-${theatreDay()}.db`).type('application/vnd.sqlite3');
  try { await pipeline(createReadStream(file), res); } finally { await rm(file, { force: true }); }
});

api.use((_req, _res) => { fail(404, 'Not found.'); });
app.use('/api', api);
app.use('/media', express.static(MEDIA_DIR, { immutable: true, maxAge: '1y', dotfiles: 'ignore', index: false }), (_req, res) => { res.sendStatus(404); });

const DIST = join(import.meta.dirname, '..', 'dist');
if (existsSync(DIST)) {
  app.use('/assets', express.static(join(DIST, 'assets'), { immutable: true, maxAge: '1y' }), (_req, res) => { res.sendStatus(404); });
  app.use(express.static(DIST, { maxAge: 0 }));
  app.get('/{*path}', (_req, res) => { res.sendFile(join(DIST, 'index.html')); });
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((e: any, req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) { res.destroy(); return; }
  if (e instanceof HttpError) { res.status(e.status).json({ error: e.message, ...e.extra }); return; }
  if (e?.status >= 400 && e.status < 500) { res.status(e.status).json({ error: 'The request could not be read.' }); return; }
  console.error(req.method, req.path, e);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});
