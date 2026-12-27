import { randomBytes, scrypt, timingSafeEqual, createHash, randomInt } from 'node:crypto';
import { promisify } from 'node:util';
import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import type { ZodType, ZodTypeDef } from 'zod';
import { ACCESS, type Area, type Role, type User } from '../shared/types.ts';
import { get, insert, run } from './db.ts';

export class HttpError extends Error {
  status: number;
  extra: object;
  constructor(status: number, message: string, extra: object = {}) { super(message); this.status = status; this.extra = extra; }
}
export const fail = (status: number, message: string, extra?: object): never => { throw new HttpError(status, message, extra); };
export function must<T>(v: T | undefined | null, what: string): T { return v ?? fail(404, `${what} not found.`); }
export const idOf = (req: Request, key = 'id') => { const n = Number(req.params[key]); return Number.isSafeInteger(n) && n > 0 ? n : fail(404, 'Not found.'); };
export function parse<T>(schema: ZodType<T, ZodTypeDef, unknown>, data: unknown): T {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const i = r.error.issues[0];
  return fail(400, i.path.length ? `${i.path.join(' › ')}: ${i.message}` : i.message);
}

// Passwords and sessions
const kdf = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;
export async function hashPassword(p: string) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await kdf(p, salt, 64)).toString('hex')}`; }
export async function checkPassword(p: string, stored: string) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await kdf(p, Buffer.from(salt, 'hex'), 64), Buffer.from(hash, 'hex'));
}
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');
export const secret = () => randomBytes(32).toString('base64url');
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const shortCode = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const COOKIE = 'showkeeper_session';
const readCookie = (req: Request) => req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
export function startSession(req: Request, res: Response, userId: number, remember: boolean) {
  const token = secret();
  const ms = remember ? 30 * 864e5 : 864e5;
  run('INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,?)', sha(token), userId, Date.now() + ms);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, path: '/', ...(remember ? { maxAge: ms } : {}) });
}
export function endSession(req: Request, res: Response) {
  const t = readCookie(req);
  if (t) run('DELETE FROM sessions WHERE token=?', sha(t));
  res.clearCookie(COOKIE, { path: '/' });
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const toUser = (r: Record<string, any>): User => ({ id: r.id, email: r.email, name: r.name, phone: r.phone, role: r.role as Role, points: r.points, active: !!r.active, createdAt: r.created_at });
export function currentUser(req: Request): User | null {
  const t = readCookie(req);
  if (!t) return null;
  const r = get('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>? AND u.active=1', sha(t), Date.now());
  return r ? toUser(r) : null;
}
export const needUser = (req: Request): User => currentUser(req) ?? fail(401, 'Please sign in first.');
export const can = (u: User | null, area: Area) => !!u && ACCESS[u.role].includes(area);
export const isStaff = (u: User | null) => !!u && u.role !== 'customer';
export const guard = (...areas: Area[]) => (req: Request, res: Response, next: NextFunction) => {
  const u = needUser(req);
  if (!areas.some((a) => can(u, a))) fail(403, 'Your role does not have access to this.');
  res.locals.user = u;
  next();
};
export function audit(user: User | null, action: string, detail = '') {
  insert('audit', { at: Date.now(), user_id: user?.id ?? null, who: user?.name ?? 'System', action, detail });
}

// Simple in-memory limiter for sign-in, sign-up and public forms
const hits = new Map<string, { n: number; until: number }>();
export function limit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + windowMs }); return; }
  if (++h.n > max) fail(429, 'Too many attempts. Please wait a few minutes and try again.');
}
export const clearLimit = (key: string) => hits.delete(key);
setInterval(() => { const n = Date.now(); for (const [k, h] of hits) if (h.until < n) hits.delete(k); }, 60_000).unref();

/** Live updates. Events carry only a topic name; clients refetch through the normal, permission-checked API. */
export const bus = new EventEmitter().setMaxListeners(0);
export const publish = (...topics: string[]) => topics.forEach((t) => bus.emit('event', t));
export function sse(req: Request, res: Response, want: (topic: string) => boolean) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  const send = (t: string) => { if (want(t)) res.write(`data: ${t}\n\n`); };
  const beat = setInterval(() => res.write(': ping\n\n'), 25_000);
  bus.on('event', send);
  req.on('close', () => { clearInterval(beat); bus.off('event', send); });
}
