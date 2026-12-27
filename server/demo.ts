/** Optional sample programme, chosen during setup. */
import { addDays, dayKey, zonedToUtc } from '../shared/time.ts';
import type { SlideItem } from '../shared/types.ts';
import { all, get, insert, settings, update } from './db.ts';

export function seedDemo() {
  const s = settings(), tz = s.venue.timezone;
  const films = [
    ['Raayan', 150, 'Action drama', 'Tamil', 'U/A', '2D', 'Dhanush, Selvaraghavan, Sundeep Kishan', 'Dhanush', 'A gripping action drama that explores family bonds and revenge.'],
    ['Amaran', 160, 'Thriller', 'Tamil', 'U/A', '3D', 'Sivakarthikeyan, Sai Pallavi', 'Rajkumar Periasamy', 'An edge-of-your-seat thriller that will keep you guessing.'],
    ['Kanguva', 170, 'Epic action', 'Tamil', 'U/A', '3D', 'Suriya, Disha Patani, Bobby Deol', 'Siva', 'An epic saga of warriors and kingdoms.'],
    ['Viduthalai Part 2', 155, 'Crime drama', 'Tamil', 'A', '2D', 'Vijay Sethupathi, Soori', 'Vetrimaaran', 'The continuation of the critically acclaimed crime drama.'],
    ['Leo Extended Cut', 190, 'Action thriller', 'Tamil', 'U/A', '2D', 'Vijay, Trisha, Sanjay Dutt', 'Lokesh Kanagaraj', 'The extended re-release of the blockbuster action thriller.'],
  ] as const;
  const ids = films.map(([title, duration, genre, language, certificate, , cast_list, director, synopsis]) => insert('movies', { title, duration, genre, language, certificate, cast_list, director, synopsis }));
  const today = dayKey(Date.now(), tz);
  all('SELECT * FROM screens').forEach((sc, si) => {
    const cats = JSON.parse(sc.layout).categories as { id: string; price: number }[];
    for (let d = 0; d < 7; d++) ['10:00', '13:30', '17:00', '20:30'].forEach((t, ti) => {
      const start = zonedToUtc(addDays(today, d), t, tz);
      if (start < Date.now()) return;
      const i = (si + ti + d) % films.length, f = films[i];
      const extra = s.tickets.formats.find((x) => x.name === f[5])?.extra ?? 0;
      insert('shows', { movie_id: ids[i], screen_id: sc.id, starts_at: start, ends_at: start + f[1] * 60_000, format: f[5], prices: JSON.stringify(Object.fromEntries(cats.map((c) => [c.id, c.price + extra]))) });
    });
  });
  const P: [string, string, number, string, number | null][] = [
    ['Butter popcorn', 'popcorn', 12000, 'Freshly popped, with rich butter', null], ['Butter popcorn, large', 'popcorn', 18000, 'A bucket to share', null], ['Caramel popcorn', 'popcorn', 15000, 'Sweet, crunchy caramel coating', 60],
    ['Cola 330 ml', 'drinks', 8000, 'Chilled can', 120], ['Filter coffee', 'drinks', 5000, 'Authentic South Indian filter coffee', null], ['Fresh lime soda', 'drinks', 7000, 'Sweet, salted or mixed', null], ['Water 500 ml', 'drinks', 2000, 'Sealed bottle', 200],
    ['Samosa, two pieces', 'snacks', 6000, 'Hot, with mint chutney', 40], ['Loaded nachos', 'snacks', 16000, 'Cheese sauce and jalapeños', null], ['Choco lava cake', 'desserts', 11000, 'Served warm', 24],
  ];
  const pid = P.map(([name, category, price, description, stock]) => insert('products', { name, category, price, description, stock }));
  insert('products', { name: 'Movie combo', category: 'combos', price: 18000, description: 'Butter popcorn and a cola', combo: JSON.stringify([{ productId: pid[0], qty: 1 }, { productId: pid[3], qty: 1 }]) });
  insert('products', { name: 'Family combo', category: 'combos', price: 42000, description: 'Large popcorn, four colas and samosas', combo: JSON.stringify([{ productId: pid[1], qty: 1 }, { productId: pid[3], qty: 4 }, { productId: pid[7], qty: 1 }]) });
  for (const [code, value] of [['SAVE10', 10], ['WELCOME15', 15], ['STUDENT20', 20], ['DIVINE25', 25]] as const) insert('promos', { code, kind: 'percent', value });
  const items: SlideItem[] = [
    { type: 'film', movieId: ids[0], seconds: 10 }, { type: 'message', title: 'Movie combo', body: 'Butter popcorn and a cola. Ask at the snack bar.', tone: 'butter', seconds: 8 },
    { type: 'film', movieId: ids[2], seconds: 10 }, { type: 'message', title: 'Phones away, please', body: 'The film starts in a moment. Enjoy the show.', tone: 'dusk', seconds: 6 },
  ];
  update('playlists', get('SELECT id FROM playlists ORDER BY id LIMIT 1')!.id, { items: JSON.stringify(items) });
}
