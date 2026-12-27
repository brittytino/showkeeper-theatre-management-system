/**
 * Film details from public databases.
 * Wikidata (CC0) with a Wikipedia summary (CC BY-SA) is the default: no key, and commercial use is allowed.
 * TMDB adds posters, backdrops, trailers and local release lists once the theatre enters its own key.
 */
import { dayKey } from '../shared/time.ts';
import type { FilmDraft, FilmHit } from '../shared/types.ts';
import { setting, settings } from './db.ts';
import { fail } from './core.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
const TMDB = 'https://api.themoviedb.org/3', IMG = 'https://image.tmdb.org/t/p', WD = 'https://www.wikidata.org/w/api.php', WP = 'https://en.wikipedia.org/w/api.php';
// Wikimedia gives clients that name a contact a higher request limit. It is the theatre's choice to share one.
const CONTACT = (process.env.FILMDB_CONTACT ?? '').replace(/[^\x20-\x7e]|[()]/g, '').trim();
const UA = `Showkeeper/2.0 (self-hosted theatre software${CONTACT ? `; ${CONTACT}` : ''})`;
export const tmdbKey = () => setting<string>('tmdb') ?? '';

const cache = new Map<string, { at: number; data: any }>();
async function load(name: string, url: string, headers: Record<string, string> = {}): Promise<any> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.data;
  const ask = () => fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(12_000) });
  let res: Response;
  try {
    res = await ask();
    const wait = Number(res.headers.get('retry-after') ?? 2);
    if (res.status === 429 && wait <= 5) { await new Promise((r) => setTimeout(r, wait * 1000)); res = await ask(); }
  }
  catch { return fail(502, `${name} did not answer. Check this computer’s internet connection, or enter the details by hand.`); }
  if (res.status === 401) fail(400, `${name} did not accept the key. Check it in Settings.`);
  if (res.status === 404) fail(404, `${name} no longer has that film.`);
  if (res.status === 429) fail(503, `${name} is busy. Wait a minute and try again.`);
  if (!res.ok) fail(502, `${name} returned an error (${res.status}). Try again later.`);
  let data: any;
  try { data = await res.json(); } catch { return fail(502, `${name} sent an answer that could not be read.`); }
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  cache.set(url, { at: Date.now(), data });
  return data;
}
const query = (base: string, q: Record<string, string>) => `${base}?${new URLSearchParams(q)}`;

// TMDB
const region = () => settings().venue.locale.match(/-([A-Z]{2})$/)?.[1] ?? 'IN';
const language = () => { const l = settings().venue.locale; return l.startsWith('en') ? 'en-US' : l; };
/** Accepts either kind of key TMDB hands out: the short API key or the long read access token. */
function tmdb(path: string, q: Record<string, string> = {}, key = tmdbKey()) {
  const token = key.length > 60;
  return load('TMDB', query(TMDB + path, { language: language(), ...q, ...(token ? {} : { api_key: key }) }), token ? { Authorization: `Bearer ${key}` } : {});
}
export const checkTmdb = (key: string) => tmdb('/configuration', {}, key);
const tmdbHit = (m: any): FilmHit => ({ source: 'tmdb', id: String(m.id), title: m.title, year: String(m.release_date ?? '').slice(0, 4), note: m.original_title && m.original_title !== m.title ? m.original_title : langName(m.original_language), poster: m.poster_path ? `${IMG}/w342${m.poster_path}` : '' });
const langName = (code: string) => { try { return new Intl.DisplayNames('en', { type: 'language' }).of(code) ?? ''; } catch { return ''; } };

async function tmdbFilm(id: string): Promise<FilmDraft> {
  const m = await tmdb(`/movie/${id}`, { append_to_response: 'credits,videos,release_dates' });
  const local: any[] = (m.release_dates?.results ?? []).find((r: any) => r.iso_3166_1 === region())?.release_dates ?? [];
  const cinema = local.filter((r) => r.type === 3 || r.type === 2).sort((a, b) => a.release_date.localeCompare(b.release_date));
  const clips: any[] = (m.videos?.results ?? []).filter((v: any) => v.site === 'YouTube' && /^[\w-]{11}$/.test(v.key) && ['Trailer', 'Teaser'].includes(v.type));
  const clip = clips.sort((a, b) => Number(b.type === 'Trailer') - Number(a.type === 'Trailer') || Number(b.official) - Number(a.official))[0];
  return draft({
    title: m.title, synopsis: m.overview, duration: m.runtime, language: langName(m.original_language), releaseDate: (cinema[0]?.release_date ?? m.release_date ?? '').slice(0, 10),
    genre: (m.genres ?? []).slice(0, 3).map((g: any) => g.name).join(', '), certificate: [...cinema, ...local].find((r) => r.certification)?.certification,
    cast: (m.credits?.cast ?? []).slice(0, 6).map((c: any) => c.name).join(', '), director: (m.credits?.crew ?? []).filter((c: any) => c.job === 'Director').map((c: any) => c.name).join(', '),
    poster: m.poster_path ? `${IMG}/w780${m.poster_path}` : '', backdrop: m.backdrop_path ? `${IMG}/w1280${m.backdrop_path}` : '', trailer: clip ? `https://www.youtube.com/watch?v=${clip.key}` : '', source: `tmdb:${id}`,
  });
}

// Wikidata and Wikipedia
const entities = async (ids: string[], props: string): Promise<Record<string, any>> => (ids.length ? (await load('Wikidata', query(WD, { action: 'wbgetentities', ids: ids.slice(0, 50).join('|'), props, languages: 'en|mul', languagefallback: '1', sitefilter: 'enwiki', format: 'json' }))).entities ?? {} : {});
const values = (e: any, p: string): any[] => { const c: any[] = (e.claims?.[p] ?? []).filter((x: any) => x.rank !== 'deprecated' && x.mainsnak?.snaktype === 'value'), best = c.filter((x) => x.rank === 'preferred'); return (best.length ? best : c).map((x) => x.mainsnak.datavalue.value); };
/** Earliest full date, or the year alone when that is all Wikidata has. */
function released(e: any) {
  const all = values(e, 'P577').filter((v) => v.precision >= 9).map((v) => ({ day: String(v.time).slice(1, 11), full: v.precision === 11 })).sort((a, b) => a.day.localeCompare(b.day));
  return { year: all[0]?.day.slice(0, 4) ?? '', day: all.find((d) => d.full)?.day ?? '' };
}
async function wikiSearch(q: string): Promise<FilmHit[]> {
  const kinds = ['Q11424', 'Q202866', 'Q29168811', 'Q93204'].map((k) => `P31=${k}`).join('|');
  const r = await load('Wikidata', query(WD, { action: 'query', list: 'search', srsearch: `${q} haswbstatement:${kinds}`, srlimit: '12', format: 'json' }));
  const ids = (r.query?.search ?? []).map((x: any) => x.title as string).filter((x: string) => /^Q\d+$/.test(x)), found = await entities(ids, 'labels|descriptions|claims');
  return ids.map((id: string) => found[id]).filter((e: any) => e?.labels?.en || e?.labels?.mul).map((e: any) => ({ source: 'wikidata' as const, id: e.id, title: (e.labels.en ?? e.labels.mul).value, year: released(e).year, note: e.descriptions?.en?.value ?? '', poster: '' }));
}
async function wikiFilm(id: string): Promise<FilmDraft> {
  const e = (await entities([id], 'labels|claims|sitelinks'))[id];
  if (!e || 'missing' in e) return fail(404, 'Wikidata no longer has that film.');
  const refs = (p: string, n: number) => values(e, p).map((v) => v.id as string).filter(Boolean).slice(0, n);
  const people = { director: refs('P57', 3), cast: refs('P161', 6), genre: refs('P136', 3), language: refs('P364', 2) };
  const page = e.sitelinks?.enwiki?.title as string | undefined;
  const [names, wiki] = await Promise.all([
    entities([...new Set(Object.values(people).flat())], 'labels'),
    // The facts are still useful when Wikipedia is unreachable.
    page ? load('Wikipedia', query(WP, { action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', redirects: '1', titles: page, format: 'json', formatversion: '2' })).catch(() => null) : null,
  ]);
  const list = (ids: string[]) => ids.map((x) => (names[x]?.labels?.en ?? names[x]?.labels?.mul)?.value).filter(Boolean).join(', ');
  const mins = values(e, 'P2047')[0], unit = String(mins?.unit ?? '').split('/').pop(), scale = unit === 'Q11574' ? 1 / 60 : unit === 'Q25235' ? 60 : 1;
  const art = values(e, 'P3383')[0], video = values(e, 'P1651')[0];
  return draft({
    title: (e.labels.en ?? e.labels.mul)?.value, synopsis: wiki?.query?.pages?.[0]?.extract, duration: mins ? Number(mins.amount) * scale : 0, releaseDate: released(e).day,
    genre: list(people.genre).replace(/ films?\b/g, ''), language: list(people.language), cast: list(people.cast), director: list(people.director),
    poster: art ? `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(art)}?width=780` : '', trailer: /^[\w-]{11}$/.test(video ?? '') ? `https://www.youtube.com/watch?v=${video}` : '', source: `wikidata:${id}`,
  });
}

/** Fits an answer to the limits of the film form. */
function draft(d: Partial<FilmDraft>): FilmDraft {
  const cut = (v: string | undefined | null, n: number) => { const t = (v ?? '').trim(); if (t.length <= n) return t; const s = t.slice(0, n), end = Math.max(s.lastIndexOf('. ') + 1, s.lastIndexOf('.\n') + 1); return (end > n / 2 ? s.slice(0, end) : s.slice(0, s.lastIndexOf(' '))).trim(); };
  const releaseDate = /^\d{4}-\d{2}-\d{2}$/.test(d.releaseDate ?? '') ? d.releaseDate! : '';
  return {
    title: cut(d.title, 160), synopsis: cut(d.synopsis, 900), duration: Math.min(600, Math.max(0, Math.round(d.duration || 0))), genre: cut(d.genre, 80), language: cut(d.language, 60), certificate: cut(d.certificate, 20), cast: cut(d.cast, 500), director: cut(d.director, 160),
    poster: d.poster ?? '', backdrop: d.backdrop ?? '', trailer: d.trailer ?? '', source: d.source ?? '', releaseDate, status: releaseDate > dayKey(Date.now(), settings().venue.timezone) ? 'soon' : 'now',
  };
}

export const searchFilms = async (q: string): Promise<FilmHit[]> => (tmdbKey() ? ((await tmdb('/search/movie', { query: q, include_adult: 'false', region: region() })).results ?? []).slice(0, 18).map(tmdbHit) : wikiSearch(q));
export async function listFilms(kind: 'now' | 'soon'): Promise<FilmHit[]> {
  if (!tmdbKey()) fail(409, 'Add a TMDB key in Settings to list films in cinemas.');
  return ((await tmdb(kind === 'now' ? '/movie/now_playing' : '/movie/upcoming', { region: region() })).results ?? []).map(tmdbHit);
}
export const filmDetails = (source: FilmHit['source'], id: string) => (source === 'tmdb' ? (tmdbKey() ? tmdbFilm(id) : fail(409, 'Add a TMDB key in Settings to update this film.')) : wikiFilm(id));

const ART = new Set(['image.tmdb.org', 'commons.wikimedia.org', 'upload.wikimedia.org']);
/** Downloads artwork from the film databases only, so displays keep working offline. Returns null for any other link. */
export async function fetchArt(url: string, max: number): Promise<Buffer | null> {
  if (!URL.canParse(url) || !ART.has(new URL(url).hostname) || !url.startsWith('https:')) return null;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok || Number(res.headers.get('content-length') ?? 0) > max) return null;
    const b = Buffer.from(await res.arrayBuffer());
    return b.length > 16 && b.length <= max ? b : null;
  } catch { return null; }
}
