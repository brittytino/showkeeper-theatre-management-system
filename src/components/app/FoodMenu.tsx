import { useState } from 'react';
import { Coffee, CupSoda, IceCreamCone, Package, Popcorn, Sandwich, Search } from 'lucide-react';
import { FOOD_CATEGORIES, type FoodCategory, type Product } from '../../../shared/types';
import { money } from '@/lib/format';
import { Empty, Stepper, Tabs } from './kit';

const ICON = { popcorn: Popcorn, drinks: CupSoda, combos: Package, snacks: Sandwich, desserts: IceCreamCone };
export const FoodThumb = ({ p, className = 'h-20 w-20' }: { p: Pick<Product, 'image' | 'category' | 'name'>; className?: string }) => {
  const I = ICON[p.category];
  return p.image ? <img src={p.image} alt="" className={`${className} shrink-0 rounded-md object-cover`} loading="lazy" /> : <span className={`${className} grid shrink-0 place-items-center rounded-md bg-secondary-light text-warning`} aria-hidden><I className="h-1/2 w-1/2" strokeWidth={1.4} /></span>;
};
export const VegMark = ({ veg }: { veg: boolean }) => <span role="img" aria-label={veg ? 'Vegetarian' : 'Not vegetarian'} className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border-[1.5px] ${veg ? 'border-success' : 'border-destructive'}`}><i className={`h-1.5 w-1.5 rounded-full ${veg ? 'bg-success' : 'bg-destructive'}`} /></span>;
export type Basket = Record<number, number>;
export const basketLines = (b: Basket) => Object.entries(b).filter(([, q]) => q > 0).map(([id, qty]) => ({ productId: Number(id), qty }));

export default function FoodMenu({ products, basket, onChange }: { products: Product[]; basket?: Basket; onChange?: (b: Basket) => void }) {
  const [cat, setCat] = useState<'all' | FoodCategory>('all');
  const [q, setQ] = useState('');
  const cats = (Object.keys(FOOD_CATEGORIES) as FoodCategory[]).filter((c) => products.some((p) => p.category === c));
  const list = products.filter((p) => (cat === 'all' || p.category === cat) && `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="flex flex-wrap gap-3"><Tabs label="Category" value={cat} onChange={setCat} items={[['all', 'All'], ...cats.map((c) => [c, FOOD_CATEGORIES[c]] as [FoodCategory, string])]} /><div className="relative min-w-48 flex-1 sm:max-w-64"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><input id="food-search" className="field pl-9" placeholder="Search the menu" aria-label="Search the menu" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {list.map((p) => (
          <div key={p.id} className={`panel flex items-center gap-4 p-3 ${p.available ? '' : 'opacity-55'}`}>
            <FoodThumb p={p} />
            <div className="min-w-0 flex-1"><p className="flex items-center gap-2 font-semibold"><VegMark veg={p.veg} />{p.name}</p><p className="line-clamp-2 text-sm text-muted-foreground">{p.description}</p><p className="mt-1 font-medium">{money(p.price)}</p></div>
            {!p.available ? <span className="text-sm">Sold out</span> : basket && onChange && <Stepper name={p.name} qty={basket[p.id] ?? 0} max={p.stock ?? 50} onChange={(n) => onChange({ ...basket, [p.id]: n })} />}
          </div>
        ))}
      </div>
      {!list.length && <Empty icon={Coffee} title={products.length ? 'Nothing matches' : 'The menu is empty'} />}
    </div>
  );
}
