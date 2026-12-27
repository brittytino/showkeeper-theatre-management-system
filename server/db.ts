import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Settings } from '../shared/types.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL, pass TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS movies (
  id INTEGER PRIMARY KEY, title TEXT NOT NULL, synopsis TEXT NOT NULL DEFAULT '', duration INTEGER NOT NULL, genre TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '', certificate TEXT NOT NULL DEFAULT '', cast_list TEXT NOT NULL DEFAULT '', director TEXT NOT NULL DEFAULT '',
  poster TEXT NOT NULL DEFAULT '', backdrop TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', trailer TEXT NOT NULL DEFAULT '', release_date TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'now');
CREATE TABLE IF NOT EXISTS screens (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT '', layout TEXT NOT NULL, capacity INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS shows (
  id INTEGER PRIMARY KEY, movie_id INTEGER NOT NULL REFERENCES movies(id), screen_id INTEGER NOT NULL REFERENCES screens(id),
  starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL, format TEXT NOT NULL, prices TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'scheduled', cleaned_at INTEGER);
CREATE INDEX IF NOT EXISTS shows_time ON shows(starts_at);
CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, user_id INTEGER REFERENCES users(id), show_id INTEGER NOT NULL REFERENCES shows(id), channel TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', seats TEXT NOT NULL,
  subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, fee INTEGER NOT NULL, tax INTEGER NOT NULL, total INTEGER NOT NULL,
  promo TEXT NOT NULL DEFAULT '', points_used INTEGER NOT NULL DEFAULT 0, points_earned INTEGER NOT NULL DEFAULT 0,
  pay_method TEXT NOT NULL, pay_status TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'confirmed',
  seller_id INTEGER, created_at INTEGER NOT NULL, paid_at INTEGER, checked_in_at INTEGER);
CREATE INDEX IF NOT EXISTS bookings_show ON bookings(show_id);
CREATE INDEX IF NOT EXISTS bookings_user ON bookings(user_id);
-- One row per occupied seat. The primary key is what makes double-selling impossible.
CREATE TABLE IF NOT EXISTS seats_taken (
  show_id INTEGER NOT NULL REFERENCES shows(id), seat TEXT NOT NULL, hold TEXT, expires_at INTEGER, booking_id INTEGER REFERENCES bookings(id),
  PRIMARY KEY (show_id, seat)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, price INTEGER NOT NULL, image TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
  veg INTEGER NOT NULL DEFAULT 1, available INTEGER NOT NULL DEFAULT 1, stock INTEGER, low_stock INTEGER NOT NULL DEFAULT 10, combo TEXT NOT NULL DEFAULT '[]', deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, token INTEGER NOT NULL, day TEXT NOT NULL, booking_id INTEGER REFERENCES bookings(id), user_id INTEGER, channel TEXT NOT NULL,
  seat TEXT NOT NULL DEFAULT '', customer TEXT NOT NULL DEFAULT '', lines TEXT NOT NULL, subtotal INTEGER NOT NULL, discount INTEGER NOT NULL, total INTEGER NOT NULL, tax INTEGER NOT NULL,
  pay_method TEXT NOT NULL, pay_status TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', due_at INTEGER NOT NULL,
  seller_id INTEGER, created_at INTEGER NOT NULL, ready_at INTEGER);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
CREATE TABLE IF NOT EXISTS promos (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE COLLATE NOCASE, kind TEXT NOT NULL, value INTEGER NOT NULL, max_discount INTEGER NOT NULL DEFAULT 0, min_spend INTEGER NOT NULL DEFAULT 0,
  applies_to TEXT NOT NULL DEFAULT 'all', starts_on TEXT NOT NULL DEFAULT '', ends_on TEXT NOT NULL DEFAULT '', usage_limit INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS media (id INTEGER PRIMARY KEY, name TEXT NOT NULL, file TEXT NOT NULL, kind TEXT NOT NULL, size INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS playlists (id INTEGER PRIMARY KEY, name TEXT NOT NULL, items TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS displays (
  id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, name TEXT NOT NULL, location TEXT NOT NULL DEFAULT '', mode TEXT NOT NULL,
  config TEXT NOT NULL DEFAULT '{}', last_seen INTEGER NOT NULL DEFAULT 0, identify INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS enquiries (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', guests INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'new', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user_id INTEGER, who TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '');
`;

export const DATA_DIR = process.env.DATA_DIR || join(import.meta.dirname, '..', 'data');
export const MEDIA_DIR = join(DATA_DIR, 'media');
mkdirSync(MEDIA_DIR, { recursive: true });

const db = new DatabaseSync(join(DATA_DIR, 'showkeeper.db'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
db.exec(SCHEMA);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
const cache = new Map<string, ReturnType<typeof db.prepare>>();
const prep = (sql: string) => {
  let s = cache.get(sql);
  if (!s) cache.set(sql, (s = db.prepare(sql)));
  return s;
};
export const all = (sql: string, ...p: SQLInputValue[]) => prep(sql).all(...p) as Row[];
export const get = (sql: string, ...p: SQLInputValue[]) => prep(sql).get(...p) as Row | undefined;
export const run = (sql: string, ...p: SQLInputValue[]) => {
  const r = prep(sql).run(...p);
  return { id: Number(r.lastInsertRowid), changes: Number(r.changes) };
};
export const backupTo = (file: string) => db.prepare('VACUUM INTO ?').run(file);
export const closeDb = () => db.close();

/** Runs `fn` atomically. Nested calls join the outer transaction. */
let depth = 0;
export function tx<T>(fn: () => T): T {
  if (depth) return fn();
  db.exec('BEGIN IMMEDIATE');
  depth++;
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
  }
}

/** Column names come only from our own validated schemas, never from raw request keys. */
export function insert(table: string, row: Record<string, SQLInputValue>) {
  const k = Object.keys(row);
  return run(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, ...Object.values(row)).id;
}
export function update(table: string, id: number, row: Record<string, SQLInputValue>) {
  const k = Object.keys(row);
  return run(`UPDATE ${table} SET ${k.map((c) => `${c}=?`).join(',')} WHERE id=?`, ...Object.values(row), id).changes;
}

const DEFAULTS: Settings = {
  venue: { name: 'Divine Cinemas', type: 'multi', tagline: 'Films, snacks and a good seat.', address: '', phone: '', email: '', currency: 'INR', locale: 'en-IN', timezone: 'Asia/Kolkata' },
  tickets: { maxSeats: 10, holdMinutes: 8, fee: 0, taxPct: 18, cancelMinutes: 120, releaseMinutes: 30, turnaroundMinutes: 20, formats: [{ name: '2D', extra: 0 }, { name: '3D', extra: 3000 }] },
  food: { taxPct: 5, seatDelivery: true },
  payments: { counter: true, upi: false, upiId: '' },
  loyalty: { enabled: true, earnPer100: 5, pointValue: 100 },
};
export function setting<T>(key: string): T | null {
  const r = get('SELECT value FROM settings WHERE key=?', key);
  return r ? JSON.parse(r.value) : null;
}
export const setSetting = (key: string, value: unknown) =>
  run('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value));
export function settings(): Settings {
  const s = setting<Partial<Settings>>('settings') ?? {};
  return {
    venue: { ...DEFAULTS.venue, ...s.venue }, tickets: { ...DEFAULTS.tickets, ...s.tickets }, food: { ...DEFAULTS.food, ...s.food },
    payments: { ...DEFAULTS.payments, ...s.payments }, loyalty: { ...DEFAULTS.loyalty, ...s.loyalty },
  };
}
export const isInstalled = () => !!get("SELECT 1 FROM users WHERE role='admin' LIMIT 1");
