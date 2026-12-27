import type { Settings } from '../../shared/types';
import { addDays, dayKey } from '../../shared/time';

let s: Settings['venue'] = { name: '', type: 'multi', tagline: '', address: '', phone: '', email: '', currency: 'INR', locale: 'en-IN', timezone: 'Asia/Kolkata' };
export const setFormat = (x: Settings) => { s = x.venue; };

export const digits = () => new Intl.NumberFormat('en', { style: 'currency', currency: s.currency }).resolvedOptions().maximumFractionDigits ?? 2;
/** Minor units to a display price. Drops the decimals on whole amounts. */
export function money(minor: number) {
  const d = digits(), v = minor / 10 ** d, whole = Number.isInteger(v);
  return new Intl.NumberFormat(s.locale, { style: 'currency', currency: s.currency, minimumFractionDigits: whole ? 0 : d, maximumFractionDigits: whole ? 0 : d }).format(v);
}
export const toMinor = (v: string | number) => Math.round(Number(v || 0) * 10 ** digits());
export const fromMinor = (n: number) => n / 10 ** digits();
export const symbol = () => new Intl.NumberFormat(s.locale, { style: 'currency', currency: s.currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? s.currency;

export const tz = () => s.timezone;
export const time = (ms: number) => new Intl.DateTimeFormat(s.locale, { timeZone: s.timezone, hour: 'numeric', minute: '2-digit' }).format(ms).replace(/\s?([ap])\.?m\.?/i, (_, a) => ` ${a.toLowerCase()}m`);
export const date = (ms: number, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(s.locale, { timeZone: s.timezone, ...o }).format(ms);
export const dayName = (key: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(s.locale, { timeZone: 'UTC', ...o }).format(Date.parse(`${key}T12:00:00Z`));
export const today = () => dayKey(Date.now(), s.timezone);
export const relDay = (key: string) => (key === today() ? 'Today' : key === addDays(today(), 1) ? 'Tomorrow' : dayName(key));
export const showDay = (ms: number) => relDay(dayKey(ms, s.timezone));
export const length = (min: number) => `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m`;
export const ago = (ms: number) => { const m = Math.round((Date.now() - ms) / 60_000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
