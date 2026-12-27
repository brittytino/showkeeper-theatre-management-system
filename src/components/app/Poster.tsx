import type { Movie } from '../../../shared/types';

const INK = '#0f2a30';
const SETS = [['#ff7d5e', '#f7cd6b', '#173c44'], ['#a5d6ad', '#ff7d5e', '#14343b'], ['#f7cd6b', '#e4573d', '#1d4a52'], ['#7fc4c4', '#f7cd6b', '#8c2f3a'], ['#f4a9a0', '#1f6066', '#f7cd6b']];
const hash = (t: string) => [...t].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The scenery alone, wide enough to sit behind a headline. */
export function Backdrop({ movie, className = '' }: { movie: Pick<Movie, 'title' | 'backdrop'>; className?: string }) {
  if (movie.backdrop) return <img src={movie.backdrop} alt="" className={`h-full w-full object-cover object-top ${className}`} />;
  const h = hash(movie.title), [bg, a, b] = SETS[h % SETS.length], kind = (h >>> 4) % 4;
  return (
    <svg viewBox="0 0 1600 900" className={`h-full w-full ${className}`} preserveAspectRatio="xMaxYMid slice" aria-hidden>
      <rect width="1600" height="900" fill={bg} />
      {kind === 0 && <><circle cx="1080" cy="380" r="230" fill={a} /><path d="M0 640 330 380l210 170 260-300 240 260 210-170 350 330v230H0z" fill={b} /><path d="M0 760l380-160 300 120 420-190 500 220v150H0z" fill={INK} /></>}
      {kind === 1 && <>{[560, 460, 360, 260, 160].map((r, i) => <circle key={r} cx="1080" cy="640" r={r} fill={[b, bg, a, INK, bg][i]} />)}<path d="M0 640h1600v260H0z" fill={INK} /></>}
      {kind === 2 && <>{Array.from({ length: 13 }, (_, i) => <path key={i} d={`M1080 660 ${-500 + i * 240}-60h120z`} fill={i % 2 ? a : b} opacity=".92" />)}<path d="M0 660h1600v240H0z" fill={INK} /><circle cx="1080" cy="660" r="100" fill={bg} /></>}
      {kind === 3 && <><circle cx="1240" cy="230" r="110" fill={a} />{Array.from({ length: 14 }, (_, i) => <path key={i} d={`M${i * 118} ${330 + ((i * 97) % 260)}h112v600h-112z`} fill={i % 2 ? b : INK} />)}<path d="M0 740h1600v160H0z" fill={INK} /></>}
    </svg>
  );
}
/** Uploaded poster, or generated art so a film never shows a blank box (and nothing is fetched from the internet). */
export default function Poster({ movie, className = '', title = true }: { movie: Pick<Movie, 'title' | 'poster'>; className?: string; title?: boolean }) {
  if (movie.poster) return <img src={movie.poster} alt={`${movie.title} poster`} className={`aspect-[2/3] w-full object-cover ${className}`} loading="lazy" />;
  const h = hash(movie.title), [bg, a, b] = SETS[h % SETS.length], kind = (h >>> 4) % 4;
  const words = movie.title.toUpperCase().split(' ');
  const lines: string[] = [];
  for (const w of words) if (lines.length && (lines[lines.length - 1] + w).length < 9) lines[lines.length - 1] += ` ${w}`; else lines.push(w);
  const size = Math.min(62, 300 / Math.max(...lines.map((l) => l.length)) * 1.05);
  return (
    <svg viewBox="0 0 200 300" className={`aspect-[2/3] w-full ${className}`} role="img" aria-label={`${movie.title} poster`} preserveAspectRatio="xMidYMid slice">
      <rect width="200" height="300" fill={bg} />
      {kind === 0 && <><circle cx="100" cy="118" r="66" fill={a} /><path d="M0 190 60 120l34 44 40-62 66 88v110H0z" fill={b} /><path d="M0 226l70-46 52 34 78-52v138H0z" fill={INK} /></>}
      {kind === 1 && <>{[150, 122, 94, 66, 38].map((r, i) => <circle key={r} cx="100" cy="170" r={r} fill={[b, bg, a, INK, bg][i]} />)}<path d="M0 170h200v130H0z" fill={INK} /></>}
      {kind === 2 && <>{[0, 1, 2, 3, 4, 5, 6].map((i) => <path key={i} d={`M100 176 ${-60 + i * 50} -10h26z`} fill={i % 2 ? a : b} opacity=".92" />)}<path d="M0 176h200v124H0z" fill={INK} /><circle cx="100" cy="176" r="26" fill={bg} /></>}
      {kind === 3 && <><circle cx="146" cy="60" r="30" fill={a} />{[[8, 120], [44, 84], [80, 132], [112, 100], [150, 140]].map(([x, y], i) => <path key={x} d={`M${x} ${y}h38v180h-38z`} fill={i % 2 ? b : INK} />)}<path d="M0 214h200v86H0z" fill={INK} /></>}
      {title && lines.map((l, i) => <text key={i} x="14" y={284 - (lines.length - 1 - i) * size * 0.86} fontSize={size} fontWeight="900" fontFamily='"Big Shoulders Display", sans-serif' fill="#f6f3e6">{l}</text>)}
    </svg>
  );
}
