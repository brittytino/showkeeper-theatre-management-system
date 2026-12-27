import { useState } from 'react';
import { Accessibility, Armchair, Ban, MoveHorizontal, Plus, Trash2 } from 'lucide-react';
import { act, api, useGet, useSettings } from '@/lib/api';
import { plural } from '@/lib/format';
import { Confirm, Field, Loading, MoneyInput, Select, Toggle } from '@/components/app/kit';
import { Button } from '@/components/ui/button';
import { PRESETS, capacityOf, makeLayout, rowLabel, type Layout, type PresetId } from '../../../shared/layout';
import { Page } from './Admin';
import type { Screen } from '../../../shared/types';

const TOOLS = [['s', 'Seat', Armchair], ['w', 'Wheelchair', Accessibility], ['_', 'Aisle', MoveHorizontal], ['x', 'Blocked', Ban]] as const;
type Draft = { id?: number; name: string; kind: string; active: boolean; layout: Layout };

function Editor({ start, onClose }: { start: Draft; onClose: () => void }) {
  const [d, setD] = useState(start), [tool, setTool] = useState<string>('_'), [drag, setDrag] = useState(false), [busy, setBusy] = useState(false);
  const L = d.layout, setL = (layout: Layout) => setD({ ...d, layout });
  const width = Math.max(...L.rows.map((r) => r.cells.length));
  const put = (ri: number, ci: number) => setL({ ...L, rows: L.rows.map((r, i) => (i === ri ? { ...r, cells: r.cells.slice(0, ci) + tool + r.cells.slice(ci + 1) } : r)) });
  const relabel = (rows: Layout['rows']) => rows.map((r, i) => ({ ...r, label: rowLabel(i) }));
  const save = async () => { setBusy(true); const { id, ...b } = d; const r = await act(() => api(id ? `/screens/${id}` : '/screens', id ? 'PUT' : 'POST', b), 'Screen saved', 'screens', 'shows'); setBusy(false); if (r) onClose(); };
  return (
    <Page title={d.id ? d.name || 'Screen' : 'New screen'} hint={plural(capacityOf(L), 'seat')} actions={<><Button variant="ghost" size="lg" onClick={onClose}>Discard changes</Button><Button size="lg" disabled={busy || !d.name.trim()} onClick={save}>Save screen</Button></>}>
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="panel min-w-0 p-5">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Paint with">{TOOLS.map(([k, n, I]) => <Button key={k} variant={tool === k ? 'default' : 'outline'} aria-pressed={tool === k} onClick={() => setTool(k)}><I />{n}</Button>)}<span className="text-sm text-muted-foreground">Pick a tool, then click or drag across the plan.</span></div>
          <div className="mt-6 overflow-x-auto pb-3" onPointerUp={() => setDrag(false)} onPointerLeave={() => setDrag(false)}>
            <div className="mx-auto w-max select-none"><div className="mx-auto mb-6 h-2 w-3/5 rounded-[50%] bg-secondary" /><p className="-mt-4 mb-4 text-center text-sm text-muted-foreground">Screen</p>
              {L.rows.map((r, ri) => <div key={ri} className="mb-1 flex items-center gap-1"><span className="w-7 text-center text-sm font-medium">{r.label}</span>
                {[...r.cells].map((c, ci) => { const I = c === 'w' ? Accessibility : c === 'x' ? Ban : null; return <button key={ci} type="button" aria-label={`Row ${r.label}, position ${ci + 1}: ${TOOLS.find((t) => t[0] === c)![1]}`} onPointerDown={(e) => { e.currentTarget.releasePointerCapture?.(e.pointerId); setDrag(true); put(ri, ci); }} onPointerEnter={() => drag && put(ri, ci)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); put(ri, ci); } }} className={`grid h-7 w-7 place-items-center rounded-b rounded-t-lg ${c === '_' ? 'border border-dashed border-border' : c === 'x' ? 'bg-muted text-muted-foreground' : 'text-[#12292e]'}`} style={c === 's' || c === 'w' ? { background: L.categories.find((x) => x.id === r.category)?.color } : undefined}>{I && <I className="h-4 w-4" />}</button>; })}
                <select aria-label={`Row ${r.label} category`} className="ml-2 h-8 rounded border border-input bg-background px-2 text-sm" value={r.category} onChange={(e) => setL({ ...L, rows: L.rows.map((x, i) => (i === ri ? { ...x, category: e.target.value } : x)) })}>{L.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Remove row ${r.label}`} disabled={L.rows.length === 1} onClick={() => setL({ ...L, rows: relabel(L.rows.filter((_, i) => i !== ri)) })}><Trash2 /></Button></div>)}
            </div></div>
          <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setL({ ...L, rows: relabel([...L.rows, { ...L.rows[L.rows.length - 1] }]) })}><Plus />Row at the back</Button><Button variant="outline" disabled={width >= 60} onClick={() => setL({ ...L, rows: L.rows.map((r) => ({ ...r, cells: `${r.cells}s` })) })}><Plus />Column</Button><Button variant="outline" disabled={width <= 1} onClick={() => setL({ ...L, rows: L.rows.map((r) => ({ ...r, cells: r.cells.slice(0, -1) || 's' })) })}>Remove column</Button></div>
        </div>
        <div className="space-y-5">
          <div className="panel space-y-4 p-5"><Field label="Name"><input className="field" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field><Field label="Equipment" hint="Such as 4K laser, Dolby Atmos"><input className="field" value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value })} /></Field><Toggle on={d.active} onChange={(active) => setD({ ...d, active })} label="In use" /><Field label="Start from a template"><Select value="" onChange={(e) => e.target.value && setL(makeLayout(e.target.value as PresetId))}><option value="">Keep this plan</option>{Object.entries(PRESETS).map(([k, p]) => <option key={k} value={k}>{p.name}: {p.hint}</option>)}</Select></Field></div>
          <div className="panel space-y-4 p-5"><h2 className="text-2xl">Seat types</h2>{L.categories.map((c, i) => { const edit = (x: Partial<typeof c>) => setL({ ...L, categories: L.categories.map((y, j) => (j === i ? { ...y, ...x } : y)) }); return <div key={c.id} className="grid grid-cols-[2.75rem_1fr_auto] items-center gap-2"><input type="color" aria-label={`${c.name} colour`} className="h-11 w-11 cursor-pointer rounded-md border bg-background p-1" value={c.color} onChange={(e) => edit({ color: e.target.value })} /><input aria-label="Seat type name" className="field" value={c.name} onChange={(e) => edit({ name: e.target.value })} /><Button variant="ghost" size="icon" aria-label={`Remove ${c.name}`} disabled={L.rows.some((r) => r.category === c.id)} onClick={() => setL({ ...L, categories: L.categories.filter((_, j) => j !== i) })}><Trash2 /></Button><span /><MoneyInput label={`${c.name} price`} value={c.price} onChange={(price) => edit({ price })} /></div>; })}<Button variant="outline" disabled={L.categories.length >= 8} onClick={() => setL({ ...L, categories: [...L.categories, { id: `type-${Date.now().toString(36)}`, name: 'Recliner', color: '#f2836b', price: 30000 }] })}><Plus />Add seat type</Button><p className="text-sm text-muted-foreground">Prices here are the starting point for new shows. Each show can have its own.</p></div>
        </div>
      </div>
    </Page>
  );
}
export default function Screens() {
  const { venue } = useSettings();
  const q = useGet<Screen[]>('screens', '/screens');
  const [edit, setEdit] = useState<Draft | null>(null);
  if (!q.data) return <Loading />;
  if (edit) return <Editor start={edit} onClose={() => setEdit(null)} />;
  const single = venue.type === 'single';
  return (
    <Page title={single ? 'Auditorium' : 'Screens and seats'} hint={single ? 'Your theatre is set up as single screen. Switch to multi-screen in Settings to add more.' : `${plural(q.data.filter((s) => s.active).length, 'screen')} in use, ${q.data.filter((s) => s.active).reduce((a, s) => a + s.capacity, 0)} seats.`} actions={(!single || !q.data.some((s) => s.active)) && <Button size="lg" onClick={() => setEdit({ name: `Screen ${q.data!.length + 1}`, kind: '', active: true, layout: makeLayout('standard') })}><Plus />Add screen</Button>}>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{q.data.map((s) => <section key={s.id} className={`panel p-5 ${s.active ? '' : 'opacity-60'}`}>
        <div className="flex h-44 flex-col items-center justify-center gap-[2px] overflow-hidden rounded-md bg-background p-3" aria-hidden><i className="mb-1.5 h-1 w-1/2 rounded-full bg-secondary" />{s.layout.rows.map((r) => <span key={r.label} className="flex gap-[2px]">{[...r.cells].map((c, i) => <i key={i} className="h-[5px] w-[5px] rounded-[1px]" style={{ background: c === '_' ? 'transparent' : c === 'x' ? 'hsl(var(--muted))' : s.layout.categories.find((x) => x.id === r.category)?.color }} />)}</span>)}</div>
        <h2 className="mt-4 text-3xl">{s.name}</h2><p className="mt-1 text-muted-foreground">{plural(s.capacity, 'seat')}{s.kind && `, ${s.kind}`}{!s.active && ', not in use'}</p>
        <div className="mt-4 flex gap-2"><Button variant="outline" onClick={() => setEdit(s)}>Edit seats and prices</Button><Confirm variant="ghost" title={`Delete ${s.name}?`} body="Only screens that have never had a show can be deleted. You can turn others off instead." action="Delete screen" onConfirm={() => act(() => api(`/screens/${s.id}`, 'DELETE'), 'Screen deleted', 'screens')}>Delete</Confirm></div>
      </section>)}</div>
    </Page>
  );
}
