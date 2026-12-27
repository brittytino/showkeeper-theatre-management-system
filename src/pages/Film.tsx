import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarX, Play } from 'lucide-react';
import { useGet, useSettings } from '@/lib/api';
import { Empty, Loading, Modal, Oops, useNow } from '@/components/app/kit';
import Poster, { Backdrop } from '@/components/app/Poster';
import { Button } from '@/components/ui/button';
import { dayName, length, today, tz } from '@/lib/format';
import { dayKey } from '../../shared/time';
import type { Movie, Show } from '../../shared/types';
import { DayStrip, ShowButton } from './Home';

const youtube = (u: string) => u.match(/(?:youtu\.be\/|v=|embed\/)([\w-]{11})/)?.[1];
/** Both databases ask to be credited wherever their details appear. */
function Credit({ source }: { source: string }) {
  const [db, id] = source.split(':');
  if (db === 'tmdb') return <p className="mt-10 text-sm text-muted-foreground">Film details and artwork from <a className="underline" href={`https://www.themoviedb.org/movie/${id}`} rel="noreferrer" target="_blank">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.</p>;
  if (db === 'wikidata') return <p className="mt-10 text-sm text-muted-foreground">Synopsis from <a className="underline" href={`https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${id}`} rel="noreferrer" target="_blank">Wikipedia</a>, shortened, under <a className="underline" href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noreferrer" target="_blank">CC BY-SA 4.0</a>. Facts from Wikidata.</p>;
  return null;
}
export default function Film() {
  const { id } = useParams();
  const { venue } = useSettings();
  const film = useGet<Movie>('movies', `/movies/${id}`);
  const shows = useGet<Show[]>('shows', `/shows?date=${today()}&days=14&movieId=${id}`);
  const now = useNow(30_000);
  const [picked, setPicked] = useState(''), [play, setPlay] = useState(false);
  if (film.error) return <Oops error={film.error} />;
  if (!film.data) return <Loading />;
  const m = film.data, key = (s: Show) => dayKey(s.startsAt, tz());
  const open = (shows.data ?? []).filter((s) => s.startsAt > now), days = [...new Set(open.map(key))], day = days.includes(picked) ? picked : days[0], list = open.filter((s) => key(s) === day);
  const facts = [['Director', m.director], ['Cast', m.cast], ['Release', m.releaseDate && dayName(m.releaseDate, { day: 'numeric', month: 'long', year: 'numeric' })]].filter(([, v]) => v);
  return <>
    <section className="dark relative isolate overflow-hidden bg-background text-foreground">
      <div className="drift absolute inset-0 -z-10"><Backdrop movie={m} /></div><div className="hero-shade absolute inset-0 -z-10" />
      <div className="mx-auto grid max-w-7xl items-end gap-8 px-4 pb-10 pt-10 sm:px-6 md:min-h-[34rem] md:grid-cols-[15rem_1fr] lg:gap-12">
        <div className="w-40 overflow-hidden rounded-lg shadow-2xl md:w-full"><Poster movie={m} /></div>
        <div className="rise min-w-0">
          <h1 className={`font-black ${m.title.length > 22 ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-8xl'}`}>{m.title}</h1>
          <p className="mt-4 text-lg">{[m.certificate, m.language, m.genre, length(m.duration)].filter(Boolean).join(', ')}</p>
          {m.trailer && <Button size="lg" variant="outline" className="mt-6 h-12 bg-background/60 px-6" onClick={() => setPlay(true)}><Play />Watch the trailer</Button>}
        </div>
      </div>
    </section>
    <div className="mx-auto grid max-w-7xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.5fr_1fr]">
      <section className="min-w-0"><h2 className="mb-5 text-5xl">Showtimes</h2>
        {shows.isLoading ? <Loading /> : days.length ? <><DayStrip value={day} onChange={setPicked} days={days} />
          <div className="mt-5 space-y-3">{[...new Set(list.map((s) => s.screenName))].map((sc) => <div key={sc} className="panel p-5">{venue.type === 'multi' && <h3 className="mb-3 font-semibold">{sc}</h3>}<div className="flex flex-wrap gap-2">{list.filter((s) => s.screenName === sc).map((s) => <ShowButton key={s.id} s={s} />)}</div></div>)}</div>
        </> : <Empty icon={CalendarX} title="No showtimes yet">New times appear here as soon as they are scheduled.</Empty>}
      </section>
      <section className="min-w-0"><h2 className="mb-5 text-5xl">The film</h2>
        <p className="whitespace-pre-line text-lg">{m.synopsis || 'Details are on their way.'}</p>
        {facts.length > 0 && <dl className="mt-6">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[6rem_1fr] gap-3 border-t py-3"><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl>}
        <Credit source={m.source} />
      </section>
    </div>
    <Modal open={play} onClose={() => setPlay(false)} title={`${m.title} trailer`} wide>{youtube(m.trailer) ? <iframe className="aspect-video w-full rounded-lg" src={`https://www.youtube-nocookie.com/embed/${youtube(m.trailer)}?autoplay=1`} allow="autoplay; encrypted-media; fullscreen" title={`${m.title} trailer`} allowFullScreen /> : <video className="aspect-video w-full rounded-lg bg-black" src={m.trailer} controls autoPlay />}</Modal>
  </>;
}
