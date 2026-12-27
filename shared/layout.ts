/** Auditorium layouts. Each row is a string, one character per cell:
 *  s seat · w wheelchair space · x blocked seat (keeps its number, never sold) · _ aisle */
export interface SeatCategory { id: string; name: string; color: string; price: number }
export interface LayoutRow { label: string; category: string; cells: string }
export interface Layout { categories: SeatCategory[]; rows: LayoutRow[] }
export interface Seat { id: string; row: string; number: number; col: number; rowIndex: number; category: string; kind: 's' | 'w' | 'x' }

export function seatsOf(layout: Layout): Seat[] {
  const out: Seat[] = [];
  layout.rows.forEach((row, rowIndex) => {
    let n = 0;
    [...row.cells].forEach((c, col) => {
      if (c === '_') return;
      n++;
      out.push({ id: `${row.label}${n}`, row: row.label, number: n, col, rowIndex, category: row.category, kind: c as Seat['kind'] });
    });
  });
  return out;
}

export const capacityOf = (l: Layout) => seatsOf(l).filter((s) => s.kind !== 'x').length;

export function rowLabel(i: number): string {
  return i < 26 ? String.fromCharCode(65 + i) : rowLabel(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));
}

export const PRESETS = {
  studio: { name: 'Studio', rows: 7, blocks: [5, 5], hint: '70 seats, one centre aisle' },
  standard: { name: 'Standard', rows: 10, blocks: [4, 7, 4], hint: '150 seats, two aisles' },
  grand: { name: 'Grand single screen', rows: 20, blocks: [6, 12, 6], hint: '480 seats with a balcony' },
} as const;
export type PresetId = keyof typeof PRESETS;

/** Prices are in minor units (paise, cents). */
export function makeLayout(preset: PresetId): Layout {
  const p = PRESETS[preset];
  const cells = p.blocks.map((n) => 's'.repeat(n)).join('_');
  const categories: SeatCategory[] = [
    { id: 'budget', name: 'Budget', color: '#7fb7be', price: 6000 },
    { id: 'gold', name: 'Gold', color: '#f0b95b', price: 19000 },
  ];
  if (preset === 'grand') categories.push({ id: 'balcony', name: 'Balcony', color: '#f2836b', price: 25000 });
  const front = Math.max(1, Math.round(p.rows * 0.2));
  const rows = Array.from({ length: p.rows }, (_, i) => ({
    label: rowLabel(i),
    category: i < front ? 'budget' : preset === 'grand' && i >= p.rows - 6 ? 'balcony' : 'gold',
    cells: i === 0 ? 'w' + cells.slice(1, -1) + 'w' : cells,
  }));
  return { categories, rows };
}
