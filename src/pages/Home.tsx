import { useEffect, useMemo, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clapperboard, Search } from 'lucide-react';
import { useGet, useSettings } from '@/lib/api';
import Poster, { Backdrop } from '@/components/app/Poster';
import { Empty, Loading, useNow } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { dayName, length, relDay, time, today } from '@/lib/format';
import { addDays } from '../../shared/time';
import type { Movie, Show } from '../../shared/types';

export function ShowButton({ s }: { s: Show }) {
  const left = s.capacity - s.sold - s.held, full = left <= 0, few = !full && left < s.capacity * 0.2;
  const note = full ? 'Sold out' : few ? `${left} left` : s.format;
  const cls = 'relative flex min-w-24 flex-col items-center overflow-hidden rounded-md border px-3.5 pb-2.5 pt-2 leading-tight';
  const inner = <><span className="text-base font-semibold">{time(s.startsAt)}</span><span className={`text-sm ${few ? 'text-warning' : 'text-muted-foreground'}`}>{note}</span><i aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-muted"><i className={`block h-full ${few || full ? 'bg-warning' : 'bg-success'}`} style={{ width: `${Math.max(4, ((s.capacity - Math.max(0, left)) / s.capacity) * 100)}%` }} /></i></>;
  return full ? <span className={`${cls} opacity-50`}>{inner}</span> : <Link to={`/book/${s.id}`} className={`${cls} border-input bg-background transition-colors hover:border-primary hover:bg-primary-light`}>{inner}</Link>;
}
/** A week of days, drawn like a tear-off calendar. */
export function DayStrip({ value, onChange, days }: { value: string; onChange: (d: string) => void; days: string[] }) {
  return <div role="group" aria-label="Day" className="-mx-1 flex max-w-full gap-2 overflow-x-auto p-1">{days.map((d) => <button key={d} type="button" aria-pressed={d === value} aria-label={relDay(d)} onClick={() => onChange(d)} className={`flex w-[4.6rem] shrink-0 flex-col items-center rounded-lg border py-2 transition-colors ${d === value ? 'border-foreground bg-foreground text-background' : 'bg-card hover:border-primary'}`}>
    <span className="text-sm font-medium">{d === today() ? 'Today' : dayName(d, { weekday: 'short' })}</span><span className="font-display text-3xl font-extrabold leading-none">{dayName(d, { day: 'numeric' })}</span><span className={`text-xs ${d === value ? '' : 'text-muted-foreground'}`}>{dayName(d, { month: 'short' })}</span>
  </button>)}</div>;
}

function Marquee({ films, shows }: { films: Movie[]; shows: Show[] }) {
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const n = films.length, i = at % n;
  useEffect(() => { if (hold || n < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const t = setInterval(() => setAt((a) => a + 1), 6500); return () => clearInterval(t); }, [hold, n]);
  const film = films[i], next = shows.filter((s) => s.movieId === film.id).slice(0, 4);
  let x0 = 0;
  return (
    <section className="dark relative isolate overflow-hidden bg-background text-foreground" onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)} aria-label="Now showing highlights">
      {films.map((f, k) => <div key={f.id} aria-hidden className={`backdrop absolute inset-0 -z-10 ${k === i ? 'on' : ''}`}>{(k === i || k === (i + 1) % n || k === (i + n - 1) % n) && <Backdrop movie={f} />}</div>)}
      <div className="hero-shade absolute inset-0 -z-10" />
      <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 pb-12 pt-8 sm:px-6 md:min-h-[min(44rem,82dvh)] md:grid-cols-[1.1fr_1fr] md:gap-10 md:py-14">
        <div key={film.id} className="rise order-2 md:order-1">
          <h1 className={`font-black ${film.title.length > 22 ? 'text-5xl sm:text-6xl lg:text-7xl' : 'text-6xl sm:text-7xl lg:text-8xl'}`}>{film.title}</h1>
          <p className="mt-4 text-lg text-muted-foreground">{[film.certificate, film.language, film.genre, length(film.duration)].filter(Boolean).join(', ')}</p>
          <p className="mt-3 line-clamp-3 max-w-xl text-lg">{film.synopsis}</p>
          {next.length > 0 && <div className="mt-6"><p className="mb-2 font-medium">Today</p><div className="flex flex-wrap gap-2">{next.map((s) => <ShowButton key={s.id} s={s} />)}</div></div>}
          <div className="mt-7 flex items-center gap-2"><Button asChild size="lg" className="h-12 px-7 text-base"><Link to={`/film/${film.id}`}>{next.length ? 'All times' : 'Choose a time'}</Link></Button>
            {n > 1 && <><Button variant="outline" size="icon" className="h-12 w-12 rounded-full bg-background/60" aria-label="Previous film" onClick={() => setAt(at + n - 1)}><ChevronLeft /></Button><Button variant="outline" size="icon" className="h-12 w-12 rounded-full bg-background/60" aria-label="Next film" onClick={() => setAt(at + 1)}><ChevronRight /></Button></>}</div>
        </div>
        <div className="wheel order-1 mx-auto w-40 touch-pan-y sm:w-56 md:order-2 lg:w-72" onPointerDown={(e: PointerEvent) => { x0 = e.clientX; }} onPointerUp={(e: PointerEvent) => { const d = e.clientX - x0; if (Math.abs(d) > 40) setAt(at + (d < 0 ? 1 : n - 1)); }}>
          <div className="relative aspect-[2/3]">
            {films.map((f, k) => {
              let d = (k - i + n) % n; if (d > n / 2) d -= n;
              const far = Math.abs(d);
              return <div key={f.id} aria-hidden={d !== 0} className="wheel-card overflow-hidden rounded-lg shadow-2xl" style={{ transform: `translateX(${d * 74}%) translateZ(${-far * 240}px) rotateY(${d * -38}deg)`, zIndex: 10 - far, opacity: far > 1 ? 0 : 1, filter: far ? 'brightness(.6)' : undefined, pointerEvents: far ? 'none' : 'auto' }}><Link to={`/film/${f.id}`} tabIndex={-1} draggable={false}><Poster movie={f} title={!far} /></Link></div>;
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { venue } = useSettings();
  const movies = useGet<Movie[]>('movies', '/movies');
  const [day, setDay] = useState(today());
  const shows = useGet<Show[]>('shows', `/shows?date=${day}`), tonight = useGet<Show[]>('shows', `/shows?date=${today()}`);
  const [q, setQ] = useState('');
  const [lang, setLang] = useState('');
  const now = useNow(30_000);
  const live = useMemo(() => (movies.data ?? []).filter((m) => m.status !== 'archived'), [movies.data]);
  if (movies.isLoading) return <Loading />;
  const featured = live.filter((m) => m.status === 'now').slice(0, 7);
  const langs = [...new Set(live.map((m) => m.language).filter(Boolean))];
  const open = (shows.data ?? []).filter((s) => s.startsAt > now);
  const match = (m: Movie) => (!lang || m.language === lang) && `${m.title} ${m.genre} ${m.cast} ${m.language}`.toLowerCase().includes(q.toLowerCase());
  const on = live.filter((m) => match(m) && open.some((s) => s.movieId === m.id));
  const soon = live.filter((m) => m.status === 'soon' && match(m));
  const tilt = (e: PointerEvent<HTMLElement>) => { if (e.pointerType !== 'mouse') return; const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 16}deg`); e.currentTarget.style.setProperty('--rx', `${(0.5 - (e.clientY - r.top) / r.height) * 12}deg`); };
  const flat = (e: PointerEvent<HTMLElement>) => { e.currentTarget.style.removeProperty('--rx'); e.currentTarget.style.removeProperty('--ry'); };
  return <>
    {featured.length ? <Marquee films={featured} shows={(tonight.data ?? []).filter((s) => s.startsAt > now)} /> : <section className="border-b bg-card px-4 py-20 text-center"><h1 className="text-6xl font-black">{venue.name}</h1><p className="mt-3 text-lg text-muted-foreground">{venue.tagline}</p></section>}
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-5xl">What’s on</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input id="film-search" className="field w-56 pl-9" placeholder="Film, actor or genre" aria-label="Search films" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {langs.length > 1 && <select id="film-language" aria-label="Language" className="field w-auto" value={lang} onChange={(e) => setLang(e.target.value)}><option value="">All languages</option>{langs.map((l) => <option key={l}>{l}</option>)}</select>}
        </div>
      </div>
      <div className="mt-6"><DayStrip value={day} onChange={setDay} days={Array.from({ length: 7 }, (_, i) => addDays(today(), i))} /></div>
      {shows.isLoading ? <Loading /> : on.length ? (
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          {on.map((m, i) => (
            <article key={m.id} className="rise panel flex gap-5 p-4 sm:p-5" style={{ animationDelay: `${i * 60}ms` }}>
              <Link to={`/film/${m.id}`} className="tilt h-fit w-24 shrink-0 overflow-hidden rounded-md shadow-lg sm:w-36" onPointerMove={tilt} onPointerLeave={flat}><Poster movie={m} /></Link>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-3xl font-extrabold leading-none"><Link to={`/film/${m.id}`} className="hover:text-primary">{m.title}</Link></h3>
                <p className="mt-1.5 text-muted-foreground">{[m.certificate, m.language, length(m.duration)].filter(Boolean).join(', ')}</p>
                {[...new Set(open.filter((s) => s.movieId === m.id).map((s) => s.screenName))].map((sc) => (
                  <div key={sc} className="mt-4">{venue.type === 'multi' && <p className="mb-1.5 text-sm font-medium">{sc}</p>}<div className="flex flex-wrap gap-2">{open.filter((s) => s.movieId === m.id && s.screenName === sc).map((s) => <ShowButton key={s.id} s={s} />)}</div></div>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : <Empty icon={Clapperboard} title={q || lang ? 'No films match' : 'No more shows this day'}>{q || lang ? 'Try a different search.' : 'Pick another day above.'}</Empty>}
      {soon.length > 0 && <><h2 className="mb-6 mt-16 text-5xl">Coming soon</h2><div className="grid grid-cols-2 gap-5 sm:grid-cols-4 lg:grid-cols-6">{soon.map((m) => <Link key={m.id} to={`/film/${m.id}`} className="group"><div className="overflow-hidden rounded-lg"><Poster movie={m} className="transition-transform duration-500 group-hover:scale-105" /></div><p className="mt-2 font-medium">{m.title}</p>{m.releaseDate && <p className="text-sm text-muted-foreground">{relDay(m.releaseDate)}</p>}</Link>)}</div></>}
    </div>
  </>;
}
