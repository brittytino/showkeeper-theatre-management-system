import { useMemo } from 'react';
import { Accessibility } from 'lucide-react';
import { seatsOf, type Layout } from '../../../shared/layout';
import { money } from '@/lib/format';

export default function SeatMap({ layout, prices, taken, picked, onToggle }: { layout: Layout; prices: Record<string, number>; taken: Set<string>; picked: Set<string>; onToggle: (id: string) => void }) {
  const seats = useMemo(() => new Map(seatsOf(layout).map((s) => [`${s.rowIndex}:${s.col}`, s])), [layout]);
  const cat = Object.fromEntries(layout.categories.map((c) => [c.id, c]));
  const used = layout.categories.filter((c) => layout.rows.some((r) => r.category === c.id));
  return (
    <div>
      <div className="overflow-x-auto pb-3">
        <div className="mx-auto w-max min-w-full px-2">
          <div className="mx-auto mb-7 max-w-md" aria-hidden><div className="h-2.5 rounded-[50%] bg-secondary shadow-[0_10px_34px_4px_hsl(var(--secondary)/.35)]" /><p className="mt-3 text-center text-sm text-muted-foreground">Screen</p></div>
          {layout.rows.map((row, ri) => (
            <div key={row.label}>
              {(ri === 0 || layout.rows[ri - 1].category !== row.category) && <p className={`mb-2 text-center text-sm font-medium ${ri ? 'mt-5' : ''}`}>{cat[row.category].name} <span className="text-muted-foreground">{money(prices[row.category] ?? 0)}</span></p>}
              <div className="mb-1.5 flex items-center justify-center gap-1.5" role="group" aria-label={`Row ${row.label}`}>
                <span className="w-7 text-center text-sm text-muted-foreground">{row.label}</span>
                {[...row.cells].map((c, ci) => {
                  const s = seats.get(`${ri}:${ci}`);
                  if (!s) return <span key={ci} className="w-5" />;
                  if (s.kind === 'x') return <span key={ci} className="h-8 w-8" />;
                  const off = taken.has(s.id), on = picked.has(s.id);
                  return (
                    <button key={ci} type="button" disabled={off} aria-pressed={on} onClick={() => onToggle(s.id)}
                      aria-label={`Seat ${s.id}, ${cat[s.category].name}, ${money(prices[s.category] ?? 0)}${s.kind === 'w' ? ', wheelchair space' : ''}${off ? ', taken' : ''}`}
                      style={off || on ? undefined : { borderColor: cat[s.category].color }}
                      className={`grid h-8 w-8 place-items-center rounded-b-md rounded-t-xl border text-xs font-medium transition-transform ${off ? 'cursor-not-allowed border-transparent bg-muted text-transparent' : on ? 'scale-110 border-primary bg-primary text-primary-foreground' : 'hover:-translate-y-0.5 hover:bg-accent'}`}>
                      {s.kind === 'w' && !off ? <Accessibility className="h-4 w-4" /> : s.number}
                    </button>
                  );
                })}
                <span className="w-7 text-center text-sm text-muted-foreground">{row.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
        {used.map((c) => <span key={c.id} className="flex items-center gap-2"><i className="h-4 w-4 rounded-b rounded-t-md border-2" style={{ borderColor: c.color }} />{c.name}</span>)}
        <span className="flex items-center gap-2"><i className="h-4 w-4 rounded-b rounded-t-md bg-primary" />Yours</span>
        <span className="flex items-center gap-2"><i className="h-4 w-4 rounded-b rounded-t-md bg-muted" />Taken</span>
      </div>
    </div>
  );
}
