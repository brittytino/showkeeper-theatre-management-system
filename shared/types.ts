import type { Layout } from './layout.ts';

export type Role = 'admin' | 'manager' | 'boxoffice' | 'kitchen' | 'usher' | 'customer';
export type Area = 'floor' | 'boxoffice' | 'counter' | 'kitchen' | 'gate' | 'programme' | 'signage' | 'bookings' | 'reports' | 'people' | 'settings';

/** Which staff areas each role may use. The server enforces this; the menu mirrors it. */
export const ACCESS: Record<Role, Area[]> = {
  admin: ['floor', 'boxoffice', 'counter', 'kitchen', 'gate', 'programme', 'signage', 'bookings', 'reports', 'people', 'settings'],
  manager: ['floor', 'boxoffice', 'counter', 'kitchen', 'gate', 'programme', 'signage', 'bookings', 'reports'],
  boxoffice: ['floor', 'boxoffice', 'counter', 'gate', 'bookings'],
  kitchen: ['counter', 'kitchen'],
  usher: ['floor', 'gate'],
  customer: [],
};
export const ROLE_NAMES: Record<Role, string> = { admin: 'Admin', manager: 'Manager', boxoffice: 'Box office', kitchen: 'Kitchen', usher: 'Usher', customer: 'Customer' };

export interface User { id: number; email: string; name: string; phone: string; role: Role; points: number; active: boolean; createdAt: number }

export interface Settings {
  venue: { name: string; type: 'single' | 'multi'; tagline: string; address: string; phone: string; email: string; currency: string; locale: string; timezone: string };
  tickets: { maxSeats: number; holdMinutes: number; fee: number; taxPct: number; cancelMinutes: number; releaseMinutes: number; turnaroundMinutes: number; formats: { name: string; extra: number }[] };
  food: { taxPct: number; seatDelivery: boolean };
  payments: { counter: boolean; upi: boolean; upiId: string };
  loyalty: { enabled: boolean; earnPer100: number; pointValue: number };
}

export type MovieStatus = 'now' | 'soon' | 'archived';
export interface Movie {
  id: number; title: string; synopsis: string; duration: number; genre: string; language: string; certificate: string;
  cast: string; director: string; poster: string; backdrop: string; trailer: string; releaseDate: string; status: MovieStatus;
  /** Where the details came from, such as `tmdb:27205`. Empty when typed in by hand. */
  source: string;
}
export type FilmDraft = Omit<Movie, 'id'>;
export interface FilmHit { source: 'tmdb' | 'wikidata'; id: string; title: string; year: string; note: string; poster: string }
export interface Screen { id: number; name: string; kind: string; layout: Layout; capacity: number; active: boolean }
export interface Show {
  id: number; movieId: number; screenId: number; startsAt: number; endsAt: number; format: string; prices: Record<string, number>;
  status: 'scheduled' | 'cancelled'; cleanedAt: number | null;
  sold: number; held: number; capacity: number; checkedIn: number;
  movieTitle: string; poster: string; duration: number; certificate: string; language: string; screenName: string;
}
export type FoodCategory = 'popcorn' | 'drinks' | 'combos' | 'snacks' | 'desserts';
export const FOOD_CATEGORIES: Record<FoodCategory, string> = { popcorn: 'Popcorn', drinks: 'Beverages', combos: 'Combos', snacks: 'Snacks', desserts: 'Desserts' };
export interface Product {
  id: number; name: string; category: FoodCategory; price: number; image: string; description: string; veg: boolean;
  available: boolean; stock: number | null; lowStock: number; combo: { productId: number; qty: number }[];
}
export type PayMethod = 'counter' | 'upi' | 'cash' | 'card';
export type PayStatus = 'pending' | 'paid' | 'refund_due' | 'refunded' | 'void';
export interface OrderLine { productId: number; name: string; qty: number; price: number }
export interface Order {
  id: number; token: number; bookingId: number | null; bookingCode: string | null; channel: 'web' | 'counter' | 'seat'; seat: string; customer: string;
  lines: OrderLine[]; subtotal: number; discount: number; total: number; tax: number; payMethod: PayMethod; payStatus: PayStatus;
  status: 'new' | 'preparing' | 'ready' | 'done' | 'cancelled'; dueAt: number; createdAt: number; readyAt: number | null; screenName: string | null;
}
export interface BookedSeat { id: string; category: string; price: number }
export interface Booking {
  id: number; code: string; userId: number | null; channel: 'web' | 'counter'; name: string; email: string; phone: string;
  seats: BookedSeat[]; subtotal: number; discount: number; fee: number; tax: number; total: number; grandTotal: number;
  promo: string; pointsUsed: number; pointsEarned: number; payMethod: PayMethod; payStatus: PayStatus; status: 'confirmed' | 'cancelled';
  createdAt: number; checkedInAt: number | null; show: Show; orders: Order[];
}
export interface Quote {
  seats: BookedSeat[]; lines: OrderLine[]; ticketSubtotal: number; foodSubtotal: number; ticketDiscount: number; foodDiscount: number;
  promo: string; promoError: string; pointsUsed: number; pointsValue: number; fee: number; tax: number; total: number; earns: number;
}
export interface Promo { id: number; code: string; kind: 'percent' | 'flat'; value: number; maxDiscount: number; minSpend: number; appliesTo: 'all' | 'tickets' | 'food'; startsOn: string; endsOn: string; usageLimit: number; used: number; active: boolean }

export interface Media { id: number; name: string; file: string; url: string; kind: 'image' | 'video'; size: number; createdAt: number }
export type SlideItem = { seconds: number; from?: string; until?: string } & (
  | { type: 'media'; mediaId: number }
  | { type: 'film'; movieId: number }
  | { type: 'message'; title: string; body: string; tone: string }
);
export interface Playlist { id: number; name: string; items: SlideItem[] }
export type DisplayMode = 'timetable' | 'boxoffice' | 'door' | 'menu' | 'orders' | 'flyers';
export const DISPLAY_MODES: Record<DisplayMode, { name: string; hint: string }> = {
  timetable: { name: 'Lobby timetable', hint: 'Every upcoming show with live status' },
  boxoffice: { name: 'Box office prices', hint: 'Next shows with seats left and prices' },
  door: { name: 'Auditorium door', hint: 'What is on in one screen, and what is next' },
  menu: { name: 'Snack bar menu', hint: 'Food and drink with prices; sold-out items drop off' },
  orders: { name: 'Order pickup', hint: 'Tokens being prepared and ready to collect' },
  flyers: { name: 'Flyers and trailers', hint: 'A full-screen playlist' },
};
export interface DisplayConfig { screenId?: number | null; playlistId?: number | null; interleave?: boolean; rotate?: 0 | 90 | 270; category?: string }
export interface Display { id: number; name: string; location: string; mode: DisplayMode; config: DisplayConfig; lastSeen: number; online: boolean }
export type Slide = { seconds: number } & (
  | { type: 'media'; kind: 'image' | 'video'; url: string }
  | { type: 'film'; movie: Movie; times: number[] }
  | { type: 'message'; title: string; body: string; tone: string }
);
export interface Broadcast { message: string; level: 'info' | 'emergency'; displayIds: number[]; at: number }
export interface DisplayState {
  paired: boolean; code?: string; now: number; settings?: Settings; display?: Display; shows?: Show[]; screen?: Screen | null; categories?: Record<number, { id: string; name: string }[]>;
  products?: Product[]; orders?: { token: number; status: string }[]; slides?: Slide[]; broadcast?: Broadcast | null; identify?: number;
}
export interface Enquiry { id: number; name: string; phone: string; email: string; date: string; guests: number; kind: string; message: string; status: 'new' | 'contacted' | 'booked' | 'closed'; createdAt: number }
export interface Report {
  from: string; to: string; tickets: number; food: number; fees: number; discounts: number; tax: number; admissions: number; bookings: number; seatsOffered: number; shows: number; spendPerHead: number;
  byDay: { day: string; tickets: number; food: number }[]; byFilm: { title: string; admissions: number; revenue: number; occupancy: number }[];
  byScreen: { name: string; admissions: number; capacity: number }[]; byHour: { hour: number; admissions: number }[];
  byMethod: { method: string; total: number }[]; byChannel: { channel: string; total: number }[]; topProducts: { name: string; qty: number; revenue: number }[];
}
