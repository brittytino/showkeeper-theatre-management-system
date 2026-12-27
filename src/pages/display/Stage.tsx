/** Everything a theatre display can show. Sized in container units, so the same component fills a TV or a preview card. */
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { dayName, length, money, time } from '@/lib/format';
import Poster from '@/components/app/Poster';
import { VegMark } from '@/components/app/FoodMenu';
import { FOOD_CATEGORIES, type DisplayState, type FoodCategory, type Show, type Slide } from '../../../shared/types';

const TONES: Record<string, [string, string]> = { coral: ['#e4573d', '#fff8e6'], butter: ['#f7cd6b', '#12292e'], pistachio: ['#a5d6ad', '#12292e'], dusk: ['#12343b', '#fff8e6'] };
const px = (n: number) => `${n}cqmin`;
const big: CSSProperties = { fontFamily: '"Big Shoulders Display", sans-serif', fontWeight: 900, lineHeight: 0.92 };

export function showState(s: Show, now: number): [string, string] {
  const left = s.capacity - s.sold, m = (s.startsAt - now) / 60_000;
  if (m <= 0) return ['Started', '#8ba3a3'];
  if (left <= 0) return ['Sold out', '#ff8b90'];
  if (m <= 20) return ['Doors open', '#a5d6ad'];
  if (left < s.capacity * 0.2) return [`${left} seats left`, '#f7cd6b'];
  return ['On sale', '#9fc9cb'];
}
function useTick(ms: number) { const [n, set] = useState(Date.now); useEffect(() => { const t = setInterval(() => set(Date.now()), ms); return () => clearInterval(t); }, [ms]); return n; }

const Head = ({ st, title, now }: { st: DisplayState; title: string; now: number }) => (
  <header style={{ display: 'flex', alignItems: 'baseline', gap: px(3), padding: `${px(4)} ${px(5)} ${px(3)}` }}>
    <h1 style={{ ...big, fontSize: px(9) }}>{title}</h1>
    <span style={{ marginLeft: 'auto', fontSize: px(3), color: '#9fb5b4', textAlign: 'right' }}>{st.settings!.venue.name}</span>
    <time style={{ ...big, fontSize: px(9), color: '#f7cd6b', whiteSpace: 'nowrap' }}>{time(now)}</time>
  </header>
);
const Nothing = ({ children }: { children: ReactNode }) => <div style={{ flex: 1, display: 'grid', placeItems: 'center', fontSize: px(5), color: '#9fb5b4', textAlign: 'center', padding: px(8) }}>{children}</div>;

/** Shows as many rows as fit, turning the page every few seconds when there are more. */
function usePage<T>(items: T[], per: number) { const tick = useTick(9000); const pages = Math.max(1, Math.ceil(items.length / per)); const p = Math.floor(tick / 9000) % pages; return { rows: items.slice(p * per, p * per + per), pages, p }; }
const Dots = ({ pages, p }: { pages: number; p: number }) => (pages > 1 ? <div style={{ display: 'flex', justifyContent: 'center', gap: px(1.2), padding: px(2) }}>{Array.from({ length: pages }, (_, i) => <i key={i} style={{ width: px(1.4), height: px(1.4), borderRadius: 9, background: i === p ? '#f7cd6b' : '#2c4a50' }} />)}</div> : null);

function Timetable({ st, now, tall }: { st: DisplayState; now: number; tall: boolean }) {
  const { rows, pages, p } = usePage(st.shows!, tall ? 9 : 6);
  const multi = st.settings!.venue.type === 'multi';
  return <><Head st={st} title="Now showing" now={now} />{rows.length ? <div style={{ flex: 1, padding: `0 ${px(5)}`, display: 'grid', gridAutoRows: `minmax(0, ${tall ? '1fr' : px(12.6)})`, alignContent: 'start' }}>{rows.map((s) => {
    const [label, color] = showState(s, now);
    return <div key={s.id} style={{ display: 'grid', gridTemplateColumns: tall ? `${px(19)} 1fr auto` : `${px(26)} 1fr ${multi ? px(34) : ''} ${px(27)}`, gap: px(3), alignItems: 'center', borderTop: '1px solid #21424a', minHeight: 0 }}>
      <span style={{ ...big, fontSize: px(tall ? 6 : 8), whiteSpace: 'nowrap' }}>{time(s.startsAt)}</span>
      <span style={{ minWidth: 0 }}><span style={{ ...big, display: 'block', fontSize: px(tall ? 5.4 : 7), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.05 }}>{s.movieTitle}</span><span style={{ fontSize: px(2.5), color: '#9fb5b4' }}>{[s.certificate, s.language, s.format, tall && multi && s.screenName].filter(Boolean).join(', ')}</span></span>
      {!tall && multi && <span style={{ fontSize: px(3.8) }}>{s.screenName}</span>}
      <span style={{ fontSize: px(3.6), fontWeight: 700, color, textAlign: 'right', whiteSpace: 'nowrap' }}>{label}</span>
    </div>;
  })}</div> : <Nothing>No more shows today. See you tomorrow.</Nothing>}<Dots pages={pages} p={p} /></>;
}
function BoxOffice({ st, now, tall }: { st: DisplayState; now: number; tall: boolean }) {
  const { rows, pages, p } = usePage(st.shows!.filter((s) => s.startsAt > now), tall ? 6 : 4);
  return <><Head st={st} title="Tickets" now={now} />{rows.length ? <div style={{ flex: 1, minHeight: 0, padding: `0 ${px(5)}`, display: 'grid', gridTemplateColumns: tall ? '1fr' : '1fr 1fr', gridAutoRows: tall ? '1fr' : `minmax(0, ${px(36)})`, gap: px(2.4), alignContent: 'start' }}>{rows.map((s) => {
    const [label, color] = showState(s, now);
    return <div key={s.id} style={{ background: '#15343b', borderRadius: px(1.6), display: 'flex', overflow: 'hidden', minHeight: 0 }}>
      <div style={{ width: px(tall ? 14 : 22), flexShrink: 0 }}><Poster movie={{ title: s.movieTitle, poster: s.poster }} className="h-full object-cover" title={false} /></div>
      <div style={{ padding: px(2.4), minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ ...big, fontSize: px(5), overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: 1.05 }}>{s.movieTitle}</div>
        <div style={{ fontSize: px(2.8), marginTop: px(0.6) }}><b style={{ color: '#f7cd6b' }}>{time(s.startsAt)}</b> {s.screenName}, {s.format} <b style={{ color }}>{label}</b></div>
        <div style={{ marginTop: 'auto', display: 'flex', gap: px(3), flexWrap: 'wrap' }}>{(st.categories?.[s.screenId] ?? []).map((c) => <div key={c.id}><div style={{ fontSize: px(2.4), color: '#9fb5b4' }}>{c.name}</div><div style={{ ...big, fontSize: px(5) }}>{money(s.prices[c.id] ?? 0)}</div></div>)}</div>
      </div>
    </div>;
  })}</div> : <Nothing>No more shows today.</Nothing>}<Dots pages={pages} p={p} /></>;
}
function Door({ st, now, tall }: { st: DisplayState; now: number; tall: boolean }) {
  const [cur, next] = st.shows!;
  if (!cur) return <><Head st={st} title={st.screen?.name ?? 'Auditorium'} now={now} /><Nothing>No more shows in here today.</Nothing></>;
  const on = now >= cur.startsAt, mins = Math.ceil((cur.startsAt - now) / 60_000);
  const [msg, bg, fg] = on ? ['Film in progress', '#e4573d', '#fff8e6'] : mins <= 20 ? ['Please take your seats', '#a5d6ad', '#12292e'] : [`Doors open at ${time(cur.startsAt - 20 * 60_000)}`, '#f7cd6b', '#12292e'];
  return <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: tall ? 'column' : 'row' }}>
    <div style={tall ? { height: '52%', overflow: 'hidden' } : { height: '100%', aspectRatio: '2/3', flexShrink: 0 }}><Poster movie={{ title: cur.movieTitle, poster: cur.poster }} className="h-full object-cover" title={false} /></div>
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', padding: px(5) }}>
      <div style={{ ...big, fontSize: px(6), color: '#a5d6ad' }}>{st.screen?.name}</div>
      <div style={{ ...big, fontSize: px(cur.movieTitle.length > 14 ? 11 : 15), marginTop: px(2) }}>{cur.movieTitle}</div>
      <div style={{ fontSize: px(3.4), color: '#9fb5b4', marginTop: px(2) }}>{[cur.certificate, cur.language, cur.format, length(cur.duration)].filter(Boolean).join(', ')}</div>
      <div style={{ ...big, fontSize: px(9), marginTop: px(3) }}>{time(cur.startsAt)} <span style={{ color: '#5f8086' }}>to {time(cur.endsAt)}</span></div>
      {on && <div style={{ height: px(1.2), background: '#21424a', borderRadius: 99, marginTop: px(3) }}><div style={{ height: '100%', borderRadius: 99, background: '#ff7d5e', width: `${Math.min(100, ((now - cur.startsAt) / (cur.endsAt - cur.startsAt)) * 100)}%` }} /></div>}
      <div style={{ marginTop: 'auto', background: bg, color: fg, borderRadius: px(1.4), padding: `${px(2.6)} ${px(3)}`, fontSize: px(4.4), fontWeight: 700 }}>{msg}</div>
      {next && <div style={{ fontSize: px(3.2), marginTop: px(2.4), color: '#9fb5b4' }}>Next: <b style={{ color: '#f3efe4' }}>{next.movieTitle}</b>, {time(next.startsAt)}</div>}
    </div>
  </div>;
}
function Menu({ st, now, tall }: { st: DisplayState; now: number; tall: boolean }) {
  const cats = (Object.keys(FOOD_CATEGORIES) as FoodCategory[]).filter((c) => st.products!.some((p) => p.category === c));
  const lines = st.products!.length + cats.length * 1.6, k = Math.min(1, (tall ? 24 : 26) / lines);
  return <><Head st={st} title="Snack bar" now={now} />{cats.length ? <div style={{ flex: 1, minHeight: 0, padding: `0 ${px(5)} ${px(4)}`, columns: tall ? 1 : 2, columnGap: px(7), columnFill: 'auto', overflow: 'hidden' }}>{cats.map((c) => <section key={c} style={{ breakInside: 'avoid', marginBottom: px(2.6 * k) }}>
    <h2 style={{ ...big, fontSize: px(6.4 * k), color: '#ff7d5e', marginBottom: px(0.8 * k) }}>{FOOD_CATEGORIES[c]}</h2>
    {st.products!.filter((p) => p.category === c).map((p) => <div key={p.id} style={{ display: 'flex', alignItems: 'baseline', gap: px(1.4), fontSize: px(4 * k), lineHeight: 1.42 }}><VegMark veg={p.veg} /><span style={{ fontWeight: 600 }}>{p.name}</span><i style={{ flex: 1, borderBottom: '2px dotted #35575e' }} /><b style={{ color: '#f7cd6b' }}>{money(p.price)}</b></div>)}
  </section>)}</div> : <Nothing>The snack bar is closed.</Nothing>}</>;
}
function Orders({ st, now, tall }: { st: DisplayState; now: number; tall: boolean }) {
  const col = (title: string, status: string, bg: string, fg: string, max: number) => <section style={{ flex: status === 'ready' ? 1.5 : 1, background: bg, color: fg, borderRadius: px(2), padding: px(3.4), minHeight: 0, overflow: 'hidden' }}><h2 style={{ fontSize: px(4), fontWeight: 700, marginBottom: px(2) }}>{title}</h2><div style={{ display: 'flex', flexWrap: 'wrap', gap: `${px(1)} ${px(5)}` }}>{st.orders!.filter((o) => o.status === status).slice(0, max).map((o) => <span key={o.token} style={{ ...big, fontSize: px(status === 'ready' ? 15 : 9.5) }}>{o.token}</span>)}</div></section>;
  return <><Head st={st} title="Your order" now={now} /><div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: tall ? 'column-reverse' : 'row', gap: px(3), padding: `0 ${px(5)} ${px(5)}` }}>{col('Being prepared', 'preparing', '#15343b', '#f3efe4', 18)}{col('Ready to collect', 'ready', '#a5d6ad', '#12292e', 14)}</div></>;
}
function FilmWords({ s, venue, tall }: { s: Extract<Slide, { type: 'film' }>; venue: string; tall?: boolean }) {
  const m = s.movie;
  return <>
    <div style={{ ...big, fontSize: px(m.title.length > 24 ? 11 : m.title.length > 14 ? 14 : 19) }}>{m.title}</div>
    <div style={{ fontSize: px(3.6), marginTop: px(3), color: '#a9c3c4' }}>{[m.certificate, m.language, m.genre].filter(Boolean).join(', ')}</div>
    {m.cast && !tall && <div style={{ fontSize: px(3.6), marginTop: px(1.4) }}>{m.cast}</div>}
    <div style={{ marginTop: px(6), fontSize: px(4), fontWeight: 700, color: '#f7cd6b' }}>{s.times.length ? 'Today' : m.status === 'soon' ? 'Coming soon' : `Showing at ${venue}`}</div>
    <div style={{ ...big, fontSize: px(8), display: 'flex', flexWrap: 'wrap', gap: `${px(1)} ${px(5)}`, marginTop: px(1) }}>{s.times.length ? [...new Set(s.times)].slice(0, 6).map((t) => <span key={t}>{time(t)}</span>) : m.status === 'soon' && m.releaseDate ? dayName(m.releaseDate, { day: 'numeric', month: 'long' }) : null}</div>
  </>;
}
export function SlideView({ s, tall, venue }: { s: Slide; tall: boolean; venue: string }) {
  if (s.type === 'media') return s.kind === 'video' ? <video key={s.url} src={s.url} autoPlay muted loop playsInline style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} /> : <img src={s.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#000' }} />;
  if (s.type === 'message') { const [bg, fg] = TONES[s.tone] ?? TONES.dusk; return <div style={{ width: '100%', height: '100%', background: bg, color: fg, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: px(9) }}><div style={{ ...big, fontSize: px(s.title.length > 24 ? 14 : 21) }}>{s.title}</div><div style={{ fontSize: px(5), marginTop: px(4), maxWidth: '28em', lineHeight: 1.3 }}>{s.body}</div></div>; }
  const m = s.movie;
  if (m.backdrop && !tall) return <div style={{ position: 'relative', width: '100%', height: '100%', background: '#0c1f23' }}>
    <img src={m.backdrop} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, #0c1f23f2 18%, #0c1f2399 48%, #0c1f2300 78%), linear-gradient(0deg, #0c1f23cc, #0c1f2300 40%)' }} />
    <div style={{ position: 'relative', height: '100%', maxWidth: '68%', padding: px(7), display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}><FilmWords s={s} venue={venue} /></div>
  </div>;
  return <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: tall ? 'column' : 'row', background: '#12343b' }}>
    <div style={tall ? { height: '58%', overflow: 'hidden' } : { height: '100%', aspectRatio: '2/3', flexShrink: 0 }}><Poster movie={m} className="h-full object-cover" title={false} /></div>
    <div style={{ flex: 1, minWidth: 0, padding: px(6), display: 'flex', flexDirection: 'column', justifyContent: 'center' }}><FilmWords s={s} venue={venue} tall={tall} /></div>
  </div>;
}

export default function Stage({ st, offset = 0 }: { st: DisplayState; offset?: number }) {
  const now = useTick(1000) + offset;
  const d = st.display!, rot = d.config.rotate ?? 0;
  const slides = useMemo(() => st.slides ?? [], [st.slides]);
  const board = d.mode !== 'flyers';
  const [at, setAt] = useState(board ? -1 : 0); // -1 is the live board
  const slide = slides.length && at >= 0 ? slides[at % slides.length] : null;
  useEffect(() => { setAt(board ? -1 : 0); }, [board, d.id, d.config.playlistId]);
  useEffect(() => {
    if (!slides.length) return;
    const secs = at < 0 ? 40 : slides[at % slides.length].seconds;
    const t = setTimeout(() => setAt((a) => (a + 1 >= slides.length ? (board ? -1 : 0) : a + 1)), secs * 1000);
    return () => clearTimeout(t);
  }, [at, slides, board]);
  const [size, setSize] = useState({ w: 16, h: 9 });
  const [el, ref] = useState<HTMLDivElement | null>(null);
  useEffect(() => { if (!el) return; const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect(); }, [el]);
  const side = rot !== 0, w = side ? size.h : size.w, h = side ? size.w : size.h, tall = h > w;
  const bc = st.broadcast, all = bc?.level === 'emergency';
  const View = { timetable: Timetable, boxoffice: BoxOffice, door: Door, menu: Menu, orders: Orders }[d.mode as Exclude<typeof d.mode, 'flyers'>];
  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', background: '#0c1f23', color: '#f3efe4' }}>
      <div style={{ position: 'absolute', left: '50%', top: '50%', width: w, height: h, transform: `translate(-50%,-50%) rotate(${rot}deg)`, containerType: 'size', display: 'flex', flexDirection: 'column' }}>
        {all ? <div role="alert" style={{ flex: 1, background: '#d3372f', color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: px(9) }}><div style={{ ...big, fontSize: px(13) }}>Attention</div><div style={{ fontSize: px(8), fontWeight: 700, marginTop: px(4), lineHeight: 1.15 }}>{bc!.message}</div></div>
          : <>
            <div key={at} className="rise" style={{ fontSize: px(3), lineHeight: 1.3, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>{slide ? <SlideView s={slide} tall={tall} venue={st.settings!.venue.name} /> : View ? <View st={st} now={now} tall={tall} /> : <Nothing>Add flyers to this playlist and they will play here.</Nothing>}</div>
            {bc && <div style={{ background: '#f7cd6b', color: '#12292e', padding: `${px(2.4)} ${px(5)}`, fontSize: px(4.4), fontWeight: 700 }}>{bc.message}</div>}
          </>}
      </div>
    </div>
  );
}
