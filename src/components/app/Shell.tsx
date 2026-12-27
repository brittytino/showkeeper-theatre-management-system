import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Moon, Sun, Ticket, UserRound } from 'lucide-react';
import { useState } from 'react';
import { api, act, client, useLive, useMe, useSettings } from '@/lib/api';
import { Button } from '@/components/ui/button';

export function ThemeButton() {
  const [dark, set] = useState(() => document.documentElement.classList.contains('dark'));
  return <Button variant="ghost" size="icon" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => { document.documentElement.classList.toggle('dark', !dark); try { localStorage.setItem('showkeeper-theme', dark ? 'light' : 'dark'); } catch { /* storage blocked */ } set(!dark); }}>{dark ? <Sun /> : <Moon />}</Button>;
}
export const signOut = async () => { await act(() => api('/logout', 'POST', {})); client.setQueryData(['me', '/me'], { user: null }); client.invalidateQueries(); };

export const Mark = ({ onGreen }: { onGreen?: boolean }) => <svg viewBox="10 14 44 34" className="h-7 w-9 shrink-0" aria-hidden><path d="M12 46V30h8v-9h8v-7h8v7h8v9h8v16z" className={onGreen ? 'fill-[#12343b]' : 'fill-success'} /><path d="M22 46V34h20v12z" className={onGreen ? 'fill-[#a5d6ad]' : 'fill-background'} /><path d="M25 46V37h14v9z" className="fill-primary" /></svg>;

export default function Shell() {
  const { venue } = useSettings();
  const { user, staff } = useMe();
  const nav = useNavigate();
  useLive('settings', 'movies', 'shows', 'products');
  const item = ({ isActive }: { isActive: boolean }) => `shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-accent' : 'text-muted-foreground hover:text-foreground'}`;
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:px-6">
          <Link to="/" className="mr-auto flex min-w-0 items-center gap-2.5"><Mark /><span className="truncate font-display text-xl font-extrabold leading-tight sm:text-2xl">{venue.name}</span></Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main"><NavLink to="/" end className={item}>Films</NavLink><NavLink to="/food" className={item}>Snacks</NavLink><NavLink to="/hire" className={item}>Private hire</NavLink></nav>
          <ThemeButton />
          {user ? <>
            {staff && <Button variant="secondary" size="sm" className="h-9" onClick={() => nav('/admin')}><LayoutDashboard /><span className="hidden sm:inline">Staff area</span></Button>}
            <Button variant="ghost" size="icon" aria-label="My tickets" onClick={() => nav('/tickets')}><Ticket /></Button>
            <Button variant="ghost" size="icon" aria-label="My account" onClick={() => nav('/account')}><UserRound /></Button>
            <Button variant="ghost" size="icon" className="hidden sm:inline-flex" aria-label="Sign out" onClick={async () => { await signOut(); nav('/'); }}><LogOut /></Button>
          </> : <Button size="sm" className="h-9" onClick={() => nav('/login')}>Sign in</Button>}
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden" aria-label="Main"><NavLink to="/" end className={item}>Films</NavLink><NavLink to="/food" className={item}>Snacks</NavLink><NavLink to="/hire" className={item}>Private hire</NavLink></nav>
      </header>
      <main className="flex-1"><Outlet /></main>
      <footer className="no-print border-t"><div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-10 gap-y-2 px-4 py-8 text-sm text-muted-foreground sm:px-6"><p><strong className="text-foreground">{venue.name}</strong>{venue.address && <><br />{venue.address}</>}</p><p>{venue.phone && <a href={`tel:${venue.phone}`}>{venue.phone}</a>}{venue.email && <><br /><a href={`mailto:${venue.email}`}>{venue.email}</a></>}</p><p className="w-full border-t pt-4">Runs on Showkeeper</p></div></footer>
    </div>
  );
}
