import { useState, type ReactNode } from 'react';
import { Download, UserPlus } from 'lucide-react';
import { act, api, useGet, useMe, useSettings } from '@/lib/api';
import { ago, dayName, money, today } from '@/lib/format';
import { Field, Loading, METHOD, Modal, MoneyInput, NumInput, Select, Submit, Tabs, Toggle } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { addDays } from '../../../shared/time';
import { Page } from './Admin';
import { ROLE_NAMES, type Report, type Role, type Settings, type User } from '../../../shared/types';

const Bars = ({ rows }: { rows: { name: string; v: number; label: string; max?: number }[] }) => { const top = Math.max(1, ...rows.map((r) => r.max ?? r.v)); return rows.length ? <ul className="space-y-3">{rows.map((r) => <li key={r.name} title={`${r.name}: ${r.label}`}><div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate">{r.name}</span><span className="whitespace-nowrap font-medium">{r.label}</span></div><div className="h-2.5 rounded-r bg-muted"><div className="h-full rounded-r bg-[var(--c1)]" style={{ width: `${(r.v / top) * 100}%` }} /></div></li>)}</ul> : <p className="text-muted-foreground">Nothing in these dates.</p>; };
const Card = ({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) => <section className={`panel p-5 ${className}`}><h2 className="mb-4 text-2xl">{title}</h2>{children}</section>;
function Daily({ r }: { r: Report }) {
  const [at, setAt] = useState<number | null>(null), [table, setTable] = useState(false);
  const max = Math.max(1, ...r.byDay.map((d) => d.tickets + d.food)), step = Math.ceil(r.byDay.length / 8), d = at === null ? null : r.byDay[at];
  return <Card title="Takings by day"><div className="-mt-2 mb-4 flex flex-wrap items-center gap-5 text-sm"><span className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[var(--c1)]" />Tickets</span><span className="flex items-center gap-2"><i className="h-3 w-3 rounded-sm bg-[var(--c2)]" />Food and drink</span><button className="ml-auto underline underline-offset-4" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button></div>
    {table ? <div className="max-h-72 overflow-auto"><table className="tbl"><thead><tr><th>Day</th><th>Tickets</th><th>Food</th><th>Total</th></tr></thead><tbody>{r.byDay.map((x) => <tr key={x.day}><td>{dayName(x.day)}</td><td>{money(x.tickets)}</td><td>{money(x.food)}</td><td>{money(x.tickets + x.food)}</td></tr>)}</tbody></table></div> : <>
      <p className="h-6 text-sm" aria-live="polite">{d ? <><strong>{dayName(d.day)}</strong>: {money(d.tickets)} tickets, {money(d.food)} food</> : <span className="text-muted-foreground">Highest day {money(max === 1 ? 0 : max)}</span>}</p>
      <div className="flex h-56 items-end gap-[2px] border-b" onPointerLeave={() => setAt(null)}>{r.byDay.map((x, i) => <div key={x.day} className={`flex h-full flex-1 flex-col justify-end gap-[2px] ${at !== null && at !== i ? 'opacity-45' : ''}`} onPointerEnter={() => setAt(i)}>{x.food > 0 && <i className="mx-auto w-full max-w-10 rounded-t bg-[var(--c2)]" style={{ height: `${(x.food / max) * 100}%` }} />}{x.tickets > 0 && <i className={`mx-auto w-full max-w-10 bg-[var(--c1)] ${x.food ? '' : 'rounded-t'}`} style={{ height: `${(x.tickets / max) * 100}%` }} />}</div>)}</div>
      <div className="flex gap-[2px] pt-2 text-sm text-muted-foreground">{r.byDay.map((x, i) => <span key={x.day} className="flex-1 overflow-visible whitespace-nowrap text-center">{i % step === 0 ? dayName(x.day, { day: 'numeric', month: 'short' }) : ''}</span>)}</div></>}
  </Card>;
}
export function Reports() {
  const [r, setR] = useState({ from: addDays(today(), -6), to: today() });
  const q = useGet<Report>('bookings', `/reports?from=${r.from}&to=${r.to}`);
  const presets: [string, number][] = [['Today', 0], ['7 days', 6], ['30 days', 29], ['90 days', 89]], d = q.data;
  const stat = (l: string, v: string, n: string) => <div className="min-w-36 flex-1"><p className="text-sm text-muted-foreground">{l}</p><p className="font-display text-5xl font-extrabold leading-none">{v}</p><p className="mt-1 text-sm text-muted-foreground">{n}</p></div>;
  return (
    <Page title="Reports" actions={<Button variant="outline" size="lg" asChild><a href={`/api/reports/bookings.csv?from=${r.from}&to=${r.to}`} download><Download />Bookings as CSV</a></Button>}>
      <div className="mb-6 flex flex-wrap items-center gap-3"><Tabs label="Range" value={r.to === today() ? String(presets.find(([, n]) => addDays(today(), -n) === r.from)?.[1] ?? '') : ''} onChange={(n) => setR({ from: addDays(today(), -Number(n)), to: today() })} items={presets.map(([n, x]) => [String(x), n])} /><input id="report-from" type="date" aria-label="From" className="field w-40" value={r.from} max={r.to} onChange={(e) => e.target.value && setR({ ...r, from: e.target.value })} /><span>to</span><input id="report-to" type="date" aria-label="To" className="field w-40" value={r.to} min={r.from} onChange={(e) => e.target.value && setR({ ...r, to: e.target.value })} /></div>
      {q.error ? <p className="text-destructive">{q.error.message}</p> : !d ? <Loading /> : <div className="space-y-5 [--c1:#c5472a] [--c2:#009199] dark:[--c1:#e0603f] dark:[--c2:#00a0a6]">
        <div className="panel flex flex-wrap gap-x-8 gap-y-6 p-6">{stat('Total taken', money(d.tickets + d.food), `Includes ${money(d.tax)} tax`)}{stat('Tickets', money(d.tickets), `${d.admissions} seats in ${d.bookings} bookings`)}{stat('Food and drink', money(d.food), `${money(d.spendPerHead)} per guest`)}{stat('Seats filled', `${d.seatsOffered ? Math.round((d.byScreen.reduce((a, s) => a + s.admissions, 0) / d.seatsOffered) * 100) : 0}%`, `${d.shows} shows in these dates`)}{stat('Discounts given', money(d.discounts), 'Codes and points')}</div>
        <Daily r={d} />
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Films"><Bars rows={d.byFilm.map((f) => ({ name: f.title, v: f.revenue, label: `${money(f.revenue)}, ${Math.round(f.occupancy * 100)}% full` }))} /></Card>
          <Card title="Best sellers at the snack bar"><Bars rows={d.topProducts.map((p) => ({ name: p.name, v: p.qty, label: `${p.qty} sold, ${money(p.revenue)}` }))} /></Card>
          <Card title="Screens"><Bars rows={d.byScreen.map((s) => ({ name: s.name, v: s.admissions, max: s.capacity, label: `${s.admissions} of ${s.capacity} seats` }))} /></Card>
          <Card title="How people paid"><Bars rows={d.byMethod.map((m) => ({ name: METHOD[m.method] ?? m.method, v: m.total, label: money(m.total) }))} /><h2 className="mb-4 mt-7 text-2xl">Where they bought</h2><Bars rows={d.byChannel.map((m) => ({ name: METHOD[m.channel] ?? m.channel, v: m.total, label: money(m.total) }))} /></Card>
        </div>
      </div>}
    </Page>
  );
}

export function People() {
  const { user } = useMe();
  const q = useGet<User[]>('users', '/users');
  const [tab, setTab] = useState<'staff' | 'customers'>('staff'), [find, setFind] = useState(''), [add, setAdd] = useState(false), [edit, setEdit] = useState<User | null>(null), [pw, setPw] = useState('');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', role: 'boxoffice' as Role });
  if (!q.data) return <Loading />;
  const list = q.data.filter((u) => (u.role === 'customer') === (tab === 'customers') && `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(find.toLowerCase()));
  const roles = (Object.keys(ROLE_NAMES) as Role[]);
  const HINT: Record<Role, string> = { admin: 'Everything', manager: 'Everything except people and settings', boxoffice: 'Sell tickets and snacks, bookings, door', kitchen: 'Kitchen and snack counter', usher: 'Tonight board and door check', customer: 'No staff access' };
  return (
    <Page title="People" actions={<Button size="lg" onClick={() => setAdd(true)}><UserPlus />Add staff</Button>}>
      <div className="mb-5 flex flex-wrap gap-3"><Tabs label="Group" value={tab} onChange={setTab} items={[['staff', 'Staff'], ['customers', 'Customers']]} /><input id="people-search" className="field w-64" aria-label="Search people" placeholder="Name, email or phone" value={find} onChange={(e) => setFind(e.target.value)} /></div>
      <div className="panel overflow-x-auto"><table className="tbl"><thead><tr><th>Name</th><th>Contact</th><th>{tab === 'staff' ? 'Role' : 'Points'}</th><th>Joined</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>{list.map((u) => <tr key={u.id} className={u.active ? '' : 'opacity-50'}><td className="font-semibold">{u.name}{!u.active && ' (blocked)'}</td><td>{u.email}<br /><span className="text-muted-foreground">{u.phone}</span></td><td>{tab === 'staff' ? ROLE_NAMES[u.role] : u.points}</td><td>{ago(u.createdAt)}</td><td className="text-right"><Button size="sm" variant="outline" onClick={() => { setEdit(u); setPw(''); }}>Manage</Button></td></tr>)}</tbody></table>{!list.length && <p className="p-8 text-center text-muted-foreground">No one here yet.</p>}</div>
      <Modal open={add} onClose={() => setAdd(false)} title="Add staff"><form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api('/users', 'POST', f), `${f.name} can sign in now`, 'users')) { setAdd(false); setF({ name: '', email: '', phone: '', password: '', role: 'boxoffice' }); } }}><Field label="Name"><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Email"><input className="field" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field><Field label="Role" hint={HINT[f.role]}><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{roles.filter((r) => r !== 'customer').map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}</Select></Field><Field label="First password" hint="At least 8 characters. They can change it under My account."><input className="field" required minLength={8} autoComplete="off" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field><Submit>Add</Submit></form></Modal>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.name ?? ''} hint={edit?.email}>{edit && <div className="space-y-5"><Field label="Role" hint={HINT[edit.role]}><Select value={edit.role} onChange={async (e) => { const role = e.target.value as Role; if (await act(() => api(`/users/${edit.id}`, 'PATCH', { role }), 'Role changed', 'users', 'me')) setEdit({ ...edit, role }); }}>{roles.map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}</Select></Field><form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act(() => api(`/users/${edit.id}`, 'PATCH', { password: pw }), 'Password reset. They are signed out everywhere')) setPw(''); }}><Field label="Set a new password" className="flex-1"><input className="field" minLength={8} required autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} /></Field><Button type="submit" variant="outline" className="h-11">Reset</Button></form>{edit.id !== user!.id && <Toggle on={edit.active} onChange={async (active) => { if (await act(() => api(`/users/${edit.id}`, 'PATCH', { active }), active ? 'Access restored' : 'Access blocked', 'users')) setEdit({ ...edit, active }); }} label="Can sign in" />}</div>}</Modal>
    </Page>
  );
}

function FilmDb() {
  const db = useGet<{ tmdb: boolean }>('filmdb', '/filmdb'), [key, setKey] = useState(''), [busy, setBusy] = useState(false);
  const save = async (k: string) => { setBusy(true); if (await act(() => api('/filmdb', 'PUT', { key: k.trim() }), k ? 'TMDB connected' : 'TMDB disconnected', 'filmdb')) setKey(''); setBusy(false); };
  return <Card title="Film database" className="lg:col-span-2"><div id="filmdb" className="grid scroll-mt-24 gap-6 md:grid-cols-2">
    <p className="text-muted-foreground">Film lookup works straight away with Wikidata and Wikipedia. Connect TMDB to add posters, backdrops, trailers and a list of what is in cinemas. TMDB is free for non-commercial use; a theatre that sells tickets needs TMDB’s written permission.</p>
    {db.data?.tmdb ? <div className="flex flex-wrap items-center gap-3"><span className="chip bg-success-light text-success">TMDB connected</span><Button type="button" variant="outline" disabled={busy} onClick={() => save('')}>Disconnect</Button></div>
      : <div className="flex items-end gap-2"><Field label="TMDB API key" hint="From your TMDB account, under Settings, API" className="flex-1"><input className="field" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (key.trim()) void save(key); } }} /></Field><Button type="button" className="h-11 self-center" disabled={busy || !key.trim()} onClick={() => save(key)}>Connect</Button></div>}
  </div></Card>;
}
export function SettingsPage() {
  const cur = useSettings();
  const log = useGet<{ at: number; who: string; action: string; detail: string }[]>('settings', '/audit');
  const [s, setS] = useState<Settings>(cur), [busy, setBusy] = useState(false);
  const v = (k: keyof Settings['venue'], label: string, hint?: string) => <Field label={label} hint={hint}><input className="field" value={s.venue[k]} onChange={(e) => setS({ ...s, venue: { ...s.venue, [k]: e.target.value } })} /></Field>;
  const n = (k: 'maxSeats' | 'holdMinutes' | 'taxPct' | 'cancelMinutes' | 'releaseMinutes' | 'turnaroundMinutes', label: string, hint?: string) => <Field label={label} hint={hint}><NumInput value={s.tickets[k]} onChange={(x) => setS({ ...s, tickets: { ...s.tickets, [k]: x } })} /></Field>;
  return (
    <Page title="Settings">
      <form className="space-y-5" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await act(() => api('/settings', 'PUT', s), 'Settings saved', 'settings'); setBusy(false); }}>
        <Card title="Theatre"><div className="grid gap-4 md:grid-cols-3">{v('name', 'Name')}<Field label="Type" hint="Switch any time. Your data stays."><Select value={s.venue.type} onChange={(e) => setS({ ...s, venue: { ...s.venue, type: e.target.value as 'single' } })}><option value="single">Single screen</option><option value="multi">Multi-screen</option></Select></Field>{v('tagline', 'Tagline')}{v('address', 'Address')}{v('phone', 'Phone')}{v('email', 'Email')}{v('timezone', 'Time zone', 'Such as Asia/Kolkata')}{v('currency', 'Currency', 'Three letters, such as INR')}{v('locale', 'Number and date style', 'Such as en-IN or ta-IN')}</div></Card>
        <Card title="Tickets"><div className="grid gap-4 md:grid-cols-3">{n('maxSeats', 'Seats per booking')}{n('holdMinutes', 'Hold seats for (minutes)')}{n('turnaroundMinutes', 'Cleaning gap (minutes)')}{n('cancelMinutes', 'Customers can cancel until (minutes before)')}{n('releaseMinutes', 'Release unpaid seats (minutes before)')}{n('taxPct', 'Ticket tax %', 'Included in your prices')}<Field label="Online booking fee, per seat"><MoneyInput value={s.tickets.fee} onChange={(fee) => setS({ ...s, tickets: { ...s.tickets, fee } })} /></Field></div>
          <p className="mb-2 mt-6 text-sm font-medium">Formats and surcharges</p><div className="flex flex-wrap gap-3">{s.tickets.formats.map((f, i) => { const set = (x: Partial<typeof f>) => setS({ ...s, tickets: { ...s.tickets, formats: s.tickets.formats.map((y, j) => (j === i ? { ...y, ...x } : y)) } }); return <div key={i} className="flex gap-1"><input aria-label="Format name" className="field w-28" value={f.name} onChange={(e) => set({ name: e.target.value })} /><MoneyInput label={`${f.name} surcharge`} className="w-28" value={f.extra} onChange={(extra) => set({ extra })} />{s.tickets.formats.length > 1 && <Button type="button" variant="ghost" className="h-11" onClick={() => setS({ ...s, tickets: { ...s.tickets, formats: s.tickets.formats.filter((_, j) => j !== i) } })}>Remove</Button>}</div>; })}<Button type="button" variant="outline" className="h-11" onClick={() => setS({ ...s, tickets: { ...s.tickets, formats: [...s.tickets.formats, { name: 'IMAX', extra: 10000 }] } })}>Add format</Button></div></Card>
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Online payment"><Toggle on={s.payments.counter} onChange={(counter) => setS({ ...s, payments: { ...s.payments, counter } })} label="Pay at the box office" hint="Reserve now, pay on arrival" /><Toggle on={s.payments.upi} onChange={(upi) => setS({ ...s, payments: { ...s.payments, upi } })} label="UPI" hint="Shows a QR code for your UPI ID. Staff confirm each payment in Bookings. INR only." />{s.payments.upi && <Field label="UPI ID"><input className="field" value={s.payments.upiId} placeholder="theatre@bank" onChange={(e) => setS({ ...s, payments: { ...s.payments, upiId: e.target.value } })} /></Field>}</Card>
          <Card title="Food and drink"><Toggle on={s.food.seatDelivery} onChange={(seatDelivery) => setS({ ...s, food: { ...s.food, seatDelivery } })} label="Order to seat" hint="Guests order from their ticket during the show" /><Field label="Food tax %" hint="Included in your prices"><NumInput value={s.food.taxPct} onChange={(taxPct) => setS({ ...s, food: { ...s.food, taxPct } })} /></Field></Card>
          <Card title="Loyalty points"><Toggle on={s.loyalty.enabled} onChange={(enabled) => setS({ ...s, loyalty: { ...s.loyalty, enabled } })} label="Points for customers" /><div className="grid grid-cols-2 gap-4"><Field label="Points per 100 spent"><NumInput value={s.loyalty.earnPer100} onChange={(earnPer100) => setS({ ...s, loyalty: { ...s.loyalty, earnPer100 } })} /></Field><Field label="One point is worth"><MoneyInput value={s.loyalty.pointValue} onChange={(pointValue) => setS({ ...s, loyalty: { ...s.loyalty, pointValue } })} /></Field></div></Card>
          <FilmDb />
          <Card title="Backup"><p className="mb-4 text-muted-foreground">A single file with every booking, film, seat plan and account. Keep it somewhere safe: it contains customer details. Uploaded images and videos are in the media folder next to the database.</p><Button type="button" variant="outline" asChild><a href="/api/backup" download><Download />Download backup</a></Button></Card>
        </div>
        <div className="sticky bottom-0 -mx-4 border-t bg-background px-4 py-4"><Submit busy={busy}>Save settings</Submit></div>
      </form>
      {log.data && log.data.length > 0 && <Card title="Activity" className="mt-5"><div className="max-h-96 overflow-auto"><table className="tbl"><tbody>{log.data.map((a, i) => <tr key={i}><td className="whitespace-nowrap text-muted-foreground">{ago(a.at)}</td><td>{a.who}</td><td>{a.action}</td><td className="text-muted-foreground">{a.detail}</td></tr>)}</tbody></table></div></Card>}
    </Page>
  );
}
