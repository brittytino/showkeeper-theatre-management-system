import { useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Armchair, BarChart3, CalendarDays, ChefHat, Clapperboard, ExternalLink, Handshake, LogOut, Menu, MonitorPlay, Percent, Receipt, ScanLine, Settings, Store, Ticket, Users, UtensilsCrossed, Moon, X, type LucideIcon } from 'lucide-react';
import { useLive, useMe, useSettings } from '@/lib/api';
import { Mark, signOut, ThemeButton } from '@/components/app/Shell';
import { Button } from '@/components/ui/button';
import { Loading } from '@/components/app/kit';
import { ROLE_NAMES, type Area } from '../../../shared/types';

export const NAV: { group: string; items: [string, string, LucideIcon, Area][] }[] = [
  { group: 'Running tonight', items: [['', 'Tonight', Moon, 'floor'], ['box-office', 'Box office', Ticket, 'boxoffice'], ['counter', 'Snack counter', Store, 'counter'], ['kitchen', 'Kitchen', ChefHat, 'kitchen'], ['gate', 'Door check', ScanLine, 'gate'], ['bookings', 'Bookings', Receipt, 'bookings']] },
  { group: 'Programme', items: [['schedule', 'Schedule', CalendarDays, 'programme'], ['films', 'Films', Clapperboard, 'programme'], ['screens', 'Screens and seats', Armchair, 'programme'], ['menu', 'Food and drink', UtensilsCrossed, 'programme'], ['promos', 'Promo codes', Percent, 'programme'], ['signage', 'Signage', MonitorPlay, 'signage']] },
  { group: 'Business', items: [['reports', 'Reports', BarChart3, 'reports'], ['enquiries', 'Private hire', Handshake, 'bookings'], ['people', 'People', Users, 'people'], ['settings', 'Settings', Settings, 'settings']] },
];
export default function Admin() {
  const { user, can, staff, loading } = useMe();
  const { venue } = useSettings();
  const [open, setOpen] = useState(false);
  const loc = useLocation(), nav = useNavigate();
  useLive('settings', 'shows', 'bookings', 'orders', 'products', 'movies', 'screens', 'displays', 'signage', 'broadcast', 'enquiries');
  if (loading) return <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (!staff) return <Navigate to="/" replace />;
  const seg = loc.pathname.split('/')[2] ?? '', area = NAV.flatMap((g) => g.items).find((i) => i[0] === seg)?.[3];
  const first = NAV.flatMap((g) => g.items).find((i) => can(i[3]))!;
  if (area && !can(area)) return <Navigate to={`/admin/${first[0]}`} replace />;
  const menu = (
    <nav aria-label="Staff" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
      {NAV.map((g) => { const items = g.items.filter((i) => can(i[3])); return items.length > 0 && <div key={g.group}><p className="mb-1 px-3 text-sm text-muted-foreground">{g.group}</p>{items.map(([to, name, I]) => <NavLink key={to} end to={`/admin/${to}`} onClick={() => setOpen(false)} className={({ isActive }) => `flex h-10 items-center gap-3 rounded-md px-3 font-medium ${isActive ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}><I className="h-[1.15rem] w-[1.15rem]" strokeWidth={1.8} />{name === 'Screens and seats' && venue.type === 'single' ? 'Auditorium' : name}</NavLink>)}</div>; })}
    </nav>
  );
  const foot = <div className="flex items-center gap-1 border-t p-3"><div className="min-w-0 flex-1 px-2"><p className="truncate font-medium">{user.name}</p><p className="text-sm text-muted-foreground">{ROLE_NAMES[user.role]}</p></div><ThemeButton /><Button variant="ghost" size="icon" aria-label="Open public site" onClick={() => nav('/')}><ExternalLink /></Button><Button variant="ghost" size="icon" aria-label="Sign out" onClick={async () => { await signOut(); nav('/login'); }}><LogOut /></Button></div>;
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <aside className="no-print sticky top-0 hidden h-dvh flex-col border-r bg-card lg:flex"><div className="flex items-center gap-2.5 px-5 pt-5"><Mark /><span className="truncate font-display text-xl font-extrabold leading-tight">{venue.name}</span></div>{menu}{foot}</aside>
      <header className="no-print sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-card px-3 lg:hidden"><Button variant="ghost" size="icon" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(true)}><Menu /></Button><span className="truncate font-display text-xl font-extrabold">{venue.name}</span></header>
      {open && <div className="fixed inset-0 z-50 flex bg-black/60 lg:hidden" onClick={() => setOpen(false)}><div className="flex h-full w-72 max-w-[85vw] flex-col bg-card" onClick={(e) => e.stopPropagation()}><Button variant="ghost" size="icon" className="m-2 self-end" aria-label="Close menu" onClick={() => setOpen(false)}><X /></Button>{menu}{foot}</div></div>}
      <main className="min-w-0 px-4 py-6 sm:px-7 lg:py-8"><Outlet /></main>
    </div>
  );
}
export const Page = ({ title, hint, actions, children }: { title: string; hint?: string; actions?: React.ReactNode; children: React.ReactNode }) => (
  <div className="mx-auto max-w-7xl"><div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-5xl font-black">{title}</h1>{hint && <p className="mt-2 text-muted-foreground">{hint}</p>}</div>{actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}</div>{children}</div>
);
