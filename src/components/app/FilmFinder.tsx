import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Film, Loader2, Search } from 'lucide-react';
import { act, api, ApiError, useGet, useMe } from '@/lib/api';
import { Tabs } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import type { FilmDraft, FilmHit } from '../../../shared/types';

/** Looks a film up in a public database and hands back its details for the form. */
export default function FilmFinder({ start = '', onPick, onManual }: { start?: string; onPick: (d: FilmDraft) => void; onManual: () => void }) {
  const db = useGet<{ tmdb: boolean }>('filmdb', '/filmdb');
  const { can } = useMe();
  const [text, setText] = useState(start), [q, setQ] = useState(start), [picking, setPicking] = useState('');
  const [chosen, setTab] = useState<'search' | 'now' | 'soon' | null>(start ? 'search' : null);
  const tmdb = !!db.data?.tmdb, tab = chosen ?? (tmdb ? 'now' : 'search');
  const path = tab === 'search' ? (q ? `/filmdb/search?q=${encodeURIComponent(q)}` : null) : `/filmdb/list/${tab}`;
  const r = useQuery<FilmHit[], ApiError>({ queryKey: ['filmdb', path], queryFn: () => api(path!), enabled: !!db.data && path !== null, staleTime: 6e5, retry: false });
  const pick = async (h: FilmHit) => { setPicking(h.id); const d = await act(() => api<FilmDraft>(`/filmdb/${h.source}/${h.id}`)); setPicking(''); if (d) onPick(d); };
  return (
    <div className="space-y-5">
      <form className="flex gap-2" role="search" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { setQ(text.trim()); setTab('search'); } }}>
        <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input className="field pl-9" autoFocus aria-label="Film title" placeholder="Type a film’s title" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <Button className="h-11">Search</Button>
      </form>
      {tmdb && <Tabs label="List" value={tab} onChange={setTab} items={[['now', 'In cinemas now'], ['soon', 'Coming up'], ['search', 'Search results']]} />}
      <div className="min-h-40" aria-live="polite">
        {r.isFetching ? <div className="grid place-items-center py-14" role="status" aria-label="Searching"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          : r.error ? <p className="py-10 text-center text-warning">{r.error.message}</p>
          : r.data && !r.data.length ? <p className="py-10 text-center text-muted-foreground">No film found with that title. Check the spelling, or enter the details by hand.</p>
          : r.data ? <ul className={tmdb ? 'grid grid-cols-3 gap-4 sm:grid-cols-5' : 'grid gap-2 sm:grid-cols-2'}>{r.data.map((h) => <li key={h.id}>
            <button type="button" disabled={!!picking} onClick={() => pick(h)} className={`group relative w-full text-left disabled:opacity-60 ${tmdb ? '' : 'flex h-full items-center gap-3 rounded-md border p-3 transition-colors hover:border-primary hover:bg-card-hover'}`}>
              {tmdb ? <span className="grid aspect-[2/3] w-full place-items-center overflow-hidden rounded-md bg-muted">{h.poster ? <img src={h.poster} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" /> : <Film className="h-8 w-8 text-muted-foreground" />}</span> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary-light text-primary"><Film className="h-5 w-5" /></span>}
              <span className={`min-w-0 ${tmdb ? 'mt-2 block' : ''}`}><strong className="block leading-tight">{h.title}</strong><span className="line-clamp-2 text-sm text-muted-foreground">{[h.year, h.note].filter(Boolean).join(', ')}</span></span>
              {picking === h.id && <Loader2 className="absolute right-3 top-3 h-5 w-5 animate-spin text-primary" />}
            </button></li>)}</ul>
          : <p className="py-10 text-center text-muted-foreground">Search for a film and its cast, director, running time and synopsis fill in for you.</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4 text-sm text-muted-foreground">
        <p className="max-w-md">{tmdb ? 'This product uses the TMDB API but is not endorsed or certified by TMDB.' : <>Details from Wikidata and Wikipedia. {can('settings') && <><Link className="underline" to="/admin/settings#filmdb">Connect TMDB</Link> for posters and trailers.</>}</>}</p>
        <Button type="button" variant="outline" onClick={onManual}>Enter by hand</Button>
      </div>
    </div>
  );
}
