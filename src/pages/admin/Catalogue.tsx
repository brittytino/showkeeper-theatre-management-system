import { useState } from 'react';
import { toast } from 'sonner';
import { Clapperboard, Percent, Plus, Printer, Search, UtensilsCrossed, X } from 'lucide-react';
import { act, api, useGet, useSettings } from '@/lib/api';
import { length, money, symbol, time, today } from '@/lib/format';
import { Confirm, Empty, Field, ImageInput, Loading, Modal, MoneyInput, NumInput, Select, Submit, Tabs, Toggle } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import FilmFinder from '@/components/app/FilmFinder';
import Poster from '@/components/app/Poster';
import { FoodThumb, VegMark } from '@/components/app/FoodMenu';
import { Qr } from '../Ticket';
import { Page } from './Admin';
import { FOOD_CATEGORIES, type FoodCategory, type Movie, type MovieStatus, type Product, type Promo, type Show } from '../../../shared/types';

const blankFilm: Omit<Movie, 'id'> = { title: '', synopsis: '', duration: 150, genre: '', language: '', certificate: '', cast: '', director: '', poster: '', backdrop: '', source: '', trailer: '', releaseDate: '', status: 'now' };
/** A4 flyer for the foyer, printed straight from the film's details and today's times. */
function Flyer({ m, onClose }: { m: Movie; onClose: () => void }) {
  const { venue } = useSettings();
  const shows = useGet<Show[]>('shows', `/shows?date=${today()}&days=7&movieId=${m.id}`);
  const times = [...new Set((shows.data ?? []).filter((s) => s.status === 'scheduled').map((s) => time(s.startsAt)))];
  return <Modal open onClose={onClose} title="Print a flyer" hint="A4, ready for the foyer or the shop next door." wide>
    <div className="max-h-[60vh] overflow-auto rounded border bg-white"><div id="flyer" style={{ width: '100%', maxWidth: 560, margin: '0 auto', background: '#fff', color: '#12292e' }}><Poster movie={m} title={false} className="!aspect-[4/3] object-cover" /><div style={{ padding: 28 }}><div style={{ font: '900 72px/0.9 "Big Shoulders Display"' }}>{m.title}</div><p style={{ marginTop: 10, fontSize: 17 }}>{[m.certificate, m.language, m.genre, length(m.duration)].filter(Boolean).join(', ')}</p><p style={{ fontSize: 17 }}>{m.cast}</p><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', gap: 20, marginTop: 24 }}><div><div style={{ font: '800 34px/1.05 "Big Shoulders Display"', color: '#c2452b' }}>{times.length ? times.join('   ') : m.status === 'soon' ? 'Coming soon' : 'Now showing'}</div><b style={{ fontSize: 20 }}>{venue.name}</b><br />{venue.address}<br />{venue.phone}</div><div style={{ textAlign: 'center', fontSize: 13 }}><Qr text={`${location.origin}/film/${m.id}`} size={110} />Scan to book</div></div></div></div></div>
    <Button className="ml-auto" onClick={() => { const w = open('', '', 'width=800,height=1000'); if (!w) return; w.document.write(`<title>${m.title.replace(/[<&]/g, '')}</title>${[...document.querySelectorAll('style,link[rel=stylesheet]')].map((x) => x.outerHTML).join('')}<style>@page{size:A4;margin:0}body{background:#fff!important}#flyer{max-width:none!important;zoom:1.35;print-color-adjust:exact;-webkit-print-color-adjust:exact}</style><body>${document.getElementById('flyer')!.outerHTML}`); w.document.close(); setTimeout(() => { w.print(); w.close(); }, 500); }}><Printer />Print</Button>
  </Modal>;
}
export function Films() {
  const q = useGet<Movie[]>('movies', '/movies');
  const [tab, setTab] = useState<MovieStatus>('now'), [f, setF] = useState<(Omit<Movie, 'id'> & { id?: number }) | null>(null), [flyer, setFlyer] = useState<Movie | null>(null), [find, setFind] = useState(false), [busy, setBusy] = useState(false);
  const close = () => { setF(null); setFind(false); };
  if (!q.data) return <Loading />;
  const list = q.data.filter((m) => m.status === tab), t = (k: keyof Movie, label: string, p?: string) => <Field label={label}><input className="field" placeholder={p} required={k === 'title'} value={String(f![k as 'title'] ?? '')} onChange={(e) => setF({ ...f!, [k]: e.target.value })} /></Field>;
  return (
    <Page title="Films" actions={<Button size="lg" onClick={() => { setF(blankFilm); setFind(true); }}><Plus />Add film</Button>}>
      <div className="mb-6 w-fit"><Tabs label="Status" value={tab} onChange={setTab} items={[['now', 'Now showing'], ['soon', 'Coming soon'], ['archived', 'Archive']]} /></div>
      {list.length ? <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">{list.map((m) => <div key={m.id}><button className="block w-full overflow-hidden rounded-md text-left" onClick={() => setF(m)} aria-label={`Edit ${m.title}`}><Poster movie={m} /></button><div className="mt-2 flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-semibold">{m.title}</p><p className="text-sm text-muted-foreground">{m.language}, {length(m.duration)}</p></div><Button size="icon" variant="ghost" aria-label={`Print a flyer for ${m.title}`} onClick={() => setFlyer(m)}><Printer /></Button></div></div>)}</div> : <Empty icon={Clapperboard} title="No films here" />}
      <Modal open={!!f} onClose={close} title={find ? 'Find the film' : f?.id ? 'Edit film' : 'Add film'} wide>{f && find && <FilmFinder start={f.title} onManual={() => setFind(false)} onPick={(d) => {
        // Keep the theatre's own status, and anything the database left blank.
        const got = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== '' && v !== 0));
        setF({ ...f, ...(f.id ? {} : { duration: 0 }), ...got, status: f.id ? f.status : d.status }); setFind(false);
        if (!d.duration && !f.id) toast.info('The running time is not listed. Please fill it in.');
      }} />}{f && !find && <form className="grid gap-6 md:grid-cols-[13rem_1fr]" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const { id, ...b } = f; if (await act(() => api(id ? `/movies/${id}` : '/movies', id ? 'PUT' : 'POST', b), 'Film saved', 'movies', 'shows')) close(); setBusy(false); }}>
        <div className="space-y-4"><ImageInput label="Poster" tall value={f.poster} onChange={(poster) => setF({ ...f, poster })} /><ImageInput label="Backdrop" value={f.backdrop} onChange={(backdrop) => setF({ ...f, backdrop })} /><p className="text-sm text-muted-foreground">Leave them empty to use generated art.</p></div>
        <div className="space-y-4"><div className="flex items-end gap-2"><div className="flex-1">{t('title', 'Title')}</div><Button type="button" variant="outline" className="h-11" onClick={() => setFind(true)}><Search />Look up</Button></div><div className="grid gap-4 sm:grid-cols-3"><Field label="Minutes"><NumInput min={1} value={f.duration} onChange={(duration) => setF({ ...f, duration })} /></Field>{t('language', 'Language')}{t('certificate', 'Certificate', 'U/A')}{t('genre', 'Genre')}<Field label="Status"><Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as MovieStatus })}><option value="now">Now showing</option><option value="soon">Coming soon</option><option value="archived">Archived</option></Select></Field><Field label="Release date"><input type="date" className="field" value={f.releaseDate} onChange={(e) => setF({ ...f, releaseDate: e.target.value })} /></Field></div>
          <Field label="Synopsis"><textarea className="field" value={f.synopsis} onChange={(e) => setF({ ...f, synopsis: e.target.value })} /></Field>{t('cast', 'Cast')}{t('director', 'Director')}{t('trailer', 'Trailer link', 'YouTube link, or a /media/ file')}
          <div className="flex justify-between gap-2"><Submit busy={busy}>Save film</Submit>{f.id && <Confirm variant="ghost" className="h-11 text-destructive" title={`Remove ${f.title}?`} body="Films with past shows are moved to the archive so your reports stay complete." action="Remove film" onConfirm={async () => { const r = await act(() => api<{ archived: boolean }>(`/movies/${f.id}`, 'DELETE'), (x) => (x.archived ? 'Moved to the archive' : 'Film deleted'), 'movies'); if (r) close(); }}>Remove</Confirm>}</div></div>
      </form>}</Modal>
      {flyer && <Flyer m={flyer} onClose={() => setFlyer(null)} />}
    </Page>
  );
}

const blankFood: Omit<Product, 'id'> = { name: '', category: 'snacks', price: 0, image: '', description: '', veg: true, available: true, stock: null, lowStock: 10, combo: [] };
export function FoodAdmin() {
  const q = useGet<Product[]>('products', '/admin/products');
  const [f, setF] = useState<(Omit<Product, 'id'> & { id?: number }) | null>(null);
  if (!q.data) return <Loading />;
  const byId = new Map(q.data.map((p) => [p.id, p]));
  return (
    <Page title="Food and drink" hint="Changes reach the tills, website and menu boards at once." actions={<Button size="lg" onClick={() => setF(blankFood)}><Plus />Add item</Button>}>
      {(Object.keys(FOOD_CATEGORIES) as FoodCategory[]).filter((c) => q.data!.some((p) => p.category === c)).map((c) => <section key={c} className="mb-8"><h2 className="mb-3 text-3xl">{FOOD_CATEGORIES[c]}</h2><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{q.data!.filter((p) => p.category === c).map((p) => <button key={p.id} onClick={() => setF(p)} className={`panel flex items-center gap-4 p-3 text-left hover:bg-card-hover ${p.available ? '' : 'opacity-55'}`}><FoodThumb p={p} className="h-16 w-16" /><span className="min-w-0 flex-1"><span className="flex items-center gap-2 font-semibold"><VegMark veg={p.veg} />{p.name}</span><span className="block">{money(p.price)}</span><span className={`text-sm ${p.stock !== null && p.stock <= p.lowStock ? 'text-warning' : 'text-muted-foreground'}`}>{!p.available ? 'Off the menu' : p.stock === null ? (p.combo.length ? p.combo.map((x) => `${x.qty} × ${byId.get(x.productId)?.name ?? 'removed item'}`).join(', ') : 'Stock not counted') : `${p.stock} in stock`}</span></span></button>)}</div></section>)}
      {!q.data.length && <Empty icon={UtensilsCrossed} title="The menu is empty" />}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? 'Edit item' : 'Add item'} wide>{f && <form className="grid gap-6 md:grid-cols-[13rem_1fr]" onSubmit={async (e) => { e.preventDefault(); const { id, ...b } = f; if (await act(() => api(id ? `/products/${id}` : '/products', id ? 'PUT' : 'POST', b), 'Item saved', 'products')) setF(null); }}>
        <ImageInput label="Photo" value={f.image} onChange={(image) => setF({ ...f, image })} />
        <div className="space-y-4"><Field label="Name"><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><div className="grid gap-4 sm:grid-cols-2"><Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as FoodCategory })}>{Object.entries(FOOD_CATEGORIES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Select></Field><Field label="Price"><MoneyInput value={f.price} onChange={(price) => setF({ ...f, price })} /></Field></div>
          <Field label="Description"><input className="field" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Toggle on={f.available} onChange={(available) => setF({ ...f, available })} label="On the menu" /><Toggle on={f.veg} onChange={(veg) => setF({ ...f, veg })} label="Vegetarian" /><Toggle on={f.stock !== null} onChange={(v) => setF({ ...f, stock: v ? 0 : null })} label="Count stock" hint="Sells down automatically and stops at zero" />
          {f.stock !== null && <div className="grid grid-cols-2 gap-4"><Field label="In stock"><NumInput value={f.stock} onChange={(stock) => setF({ ...f, stock })} /></Field><Field label="Warn me at"><NumInput value={f.lowStock} onChange={(lowStock) => setF({ ...f, lowStock })} /></Field></div>}
          {f.category === 'combos' && <div><p className="mb-1.5 text-sm font-medium">What’s in it</p>{f.combo.map((c, i) => <div key={i} className="mb-2 flex gap-2"><Select aria-label="Item" value={c.productId} onChange={(e) => setF({ ...f, combo: f.combo.map((x, j) => (j === i ? { ...x, productId: Number(e.target.value) } : x)) })}>{q.data!.filter((p) => p.category !== 'combos').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select><input aria-label="Quantity" type="number" min={1} max={20} className="field w-20" value={c.qty} onChange={(e) => setF({ ...f, combo: f.combo.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)) })} /><Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => setF({ ...f, combo: f.combo.filter((_, j) => j !== i) })}><X /></Button></div>)}<Button type="button" variant="outline" size="sm" disabled={!q.data!.some((p) => p.category !== 'combos')} onClick={() => setF({ ...f, combo: [...f.combo, { productId: q.data!.find((p) => p.category !== 'combos')!.id, qty: 1 }] })}><Plus />Add part</Button></div>}
          <div className="flex justify-between"><Submit>Save item</Submit>{f.id && <Confirm variant="ghost" className="h-11 text-destructive" title={`Delete ${f.name}?`} body="It disappears from every menu. Past orders keep their record of it." action="Delete item" onConfirm={async () => { if (await act(() => api(`/products/${f.id}`, 'DELETE'), 'Item deleted', 'products')) setF(null); }}>Delete</Confirm>}</div></div>
      </form>}</Modal>
    </Page>
  );
}

const blankPromo: Omit<Promo, 'id' | 'used'> = { code: '', kind: 'percent', value: 10, maxDiscount: 0, minSpend: 0, appliesTo: 'all', startsOn: '', endsOn: '', usageLimit: 0, active: true };
export function Promos() {
  const q = useGet<Promo[]>('promos', '/promos');
  const [f, setF] = useState<(Omit<Promo, 'id' | 'used'> & { id?: number }) | null>(null);
  if (!q.data) return <Loading />;
  return (
    <Page title="Promo codes" actions={<Button size="lg" onClick={() => setF(blankPromo)}><Plus />Add code</Button>}>
      {q.data.length ? <div className="panel overflow-x-auto"><table className="tbl"><thead><tr><th>Code</th><th>Discount</th><th>Applies to</th><th>Dates</th><th>Used</th><th>Status</th><th><span className="sr-only">Edit</span></th></tr></thead><tbody>{q.data.map((p) => <tr key={p.id}><td className="font-display text-xl font-extrabold">{p.code}</td><td>{p.kind === 'percent' ? `${p.value}%` : money(p.value)}{p.maxDiscount > 0 && `, up to ${money(p.maxDiscount)}`}</td><td>{{ all: 'Everything', tickets: 'Tickets', food: 'Food' }[p.appliesTo]}{p.minSpend > 0 && ` over ${money(p.minSpend)}`}</td><td>{p.startsOn || p.endsOn ? `${p.startsOn || 'Any time'} to ${p.endsOn || 'no end'}` : 'Always'}</td><td>{p.used}{p.usageLimit > 0 && ` of ${p.usageLimit}`}</td><td><span className={`chip ${p.active ? 'bg-success-light text-success' : 'bg-muted'}`}>{p.active ? 'On' : 'Off'}</span></td><td className="text-right"><Button size="sm" variant="outline" onClick={() => setF(p)}>Edit</Button></td></tr>)}</tbody></table></div> : <Empty icon={Percent} title="No codes yet" />}
      <Modal open={!!f} onClose={() => setF(null)} title={f?.id ? `Edit ${f.code}` : 'Add code'}>{f && <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const { id, ...b } = f; if (await act(() => api(id ? `/promos/${id}` : '/promos', id ? 'PUT' : 'POST', b), 'Code saved', 'promos')) setF(null); }}>
        <Field label="Code"><input className="field uppercase" required value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
        <div className="grid grid-cols-2 gap-4"><Field label="Type"><Select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as 'percent', value: e.target.value === 'percent' ? 10 : 5000 })}><option value="percent">Percent off</option><option value="flat">Amount off</option></Select></Field><Field label={f.kind === 'percent' ? 'Percent' : `Amount (${symbol()})`}>{f.kind === 'percent' ? <NumInput min={1} max={100} value={f.value} onChange={(value) => setF({ ...f, value })} /> : <MoneyInput value={f.value} onChange={(value) => setF({ ...f, value })} />}</Field>
          <Field label="Applies to"><Select value={f.appliesTo} onChange={(e) => setF({ ...f, appliesTo: e.target.value as 'all' })}><option value="all">Everything</option><option value="tickets">Tickets</option><option value="food">Food and drink</option></Select></Field><Field label="Uses allowed" hint="0 for no limit"><NumInput value={f.usageLimit} onChange={(usageLimit) => setF({ ...f, usageLimit })} /></Field>
          <Field label="Minimum spend"><MoneyInput value={f.minSpend} onChange={(minSpend) => setF({ ...f, minSpend })} /></Field><Field label="Most it can take off" hint="0 for no cap"><MoneyInput value={f.maxDiscount} onChange={(maxDiscount) => setF({ ...f, maxDiscount })} /></Field>
          <Field label="Starts"><input type="date" className="field" value={f.startsOn} onChange={(e) => setF({ ...f, startsOn: e.target.value })} /></Field><Field label="Ends"><input type="date" className="field" value={f.endsOn} onChange={(e) => setF({ ...f, endsOn: e.target.value })} /></Field></div>
        <Toggle on={f.active} onChange={(active) => setF({ ...f, active })} label="Active" /><div className="flex justify-between"><Submit>Save code</Submit>{f.id && <Confirm variant="ghost" className="h-11 text-destructive" title={`Delete ${f.code}?`} body="Bookings that used it are not affected." action="Delete code" onConfirm={async () => { await act(() => api(`/promos/${f.id}`, 'DELETE'), 'Code deleted', 'promos'); setF(null); }}>Delete</Confirm>}</div>
      </form>}</Modal>
    </Page>
  );
}
