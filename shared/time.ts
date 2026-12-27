/** Date helpers that always work in the theatre's own time zone. */
const cache = new Map<string, Intl.DateTimeFormat>();
function parts(ms: number, tz: string) {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    cache.set(tz, f);
  }
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(ms)) o[p.type] = p.value;
  return o;
}
export const dayKey = (ms: number, tz: string) => { const p = parts(ms, tz); return `${p.year}-${p.month}-${p.day}`; };
export const timeKey = (ms: number, tz: string) => { const p = parts(ms, tz); return `${p.hour}:${p.minute}`; };

/** "2026-01-31" + "19:30" in `tz` to epoch milliseconds. */
export function zonedToUtc(day: string, time: string, tz: string): number {
  const want = Date.parse(`${day}T${time}:00Z`);
  let guess = want;
  for (let i = 0; i < 3; i++) {
    const shown = Date.parse(`${dayKey(guess, tz)}T${timeKey(guess, tz)}:00Z`);
    if (shown === want) break;
    guess += want - shown;
  }
  return guess;
}
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const dayRange = (day: string, tz: string): [number, number] => [zonedToUtc(day, '00:00', tz), zonedToUtc(addDays(day, 1), '00:00', tz)];
export function isTimeZone(tz: string) { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true; } catch { return false; } }
