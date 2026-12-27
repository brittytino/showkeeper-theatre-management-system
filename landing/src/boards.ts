/** Canvas artwork for the displays inside the 3D theatre. Mirrors the real signage screens. */
import * as THREE from 'three';

const INK = '#0c1f23', CREAM = '#f6f3e6', BUTTER = '#f7cd6b', CORAL = '#ff7d5e', MINT = '#a5d6ad', MUTE = '#9fb5b4';
const D = '"Big Shoulders Display", sans-serif', B = '"Hanken Grotesk Variable", sans-serif';
export interface Board { tex: THREE.CanvasTexture; draw: (f: (g: CanvasRenderingContext2D, w: number, h: number) => void) => void }
export function board(w: number, h: number): Board {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { tex, draw: (f) => { g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'left'; g.clearRect(0, 0, w, h); f(g, w, h); tex.needsUpdate = true; } };
}
type G = CanvasRenderingContext2D;
const t = (g: G, s: string, x: number, y: number, size: number, color = CREAM, font = D, weight = 900) => { g.fillStyle = color; g.font = `${weight} ${size}px ${font}`; g.fillText(s, x, y); };
const right = (g: G, s: string, x: number, y: number, size: number, color: string, font = D, weight = 900) => { g.textAlign = 'right'; t(g, s, x, y, size, color, font, weight); g.textAlign = 'left'; };

export const FILMS = [
  { title: 'Monsoon Express', bg: '#7fc4c4', a: '#f7cd6b', b: '#8c2f3a', art: 0, times: '10:00   13:30   20:30' },
  { title: 'The Last Reel', bg: '#ff7d5e', a: '#f7cd6b', b: '#173c44', art: 1, times: '11:15   16:45   21:00' },
  { title: 'Paper Moon Bay', bg: '#f4a9a0', a: '#1f6066', b: '#f7cd6b', art: 2, times: '12:00   18:15' },
  { title: 'Night Bus 47', bg: '#a5d6ad', a: '#ff7d5e', b: '#14343b', art: 3, times: '14:30   19:00   22:15' },
] as const;
export function art(g: G, f: (typeof FILMS)[number], x: number, y: number, w: number, h: number) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); g.scale(w / 200, h / 200);
  g.fillStyle = f.bg; g.fillRect(-1, -1, 202, 202);
  const circle = (cx: number, cy: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); };
  const poly = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
  if (f.art === 0) { for (let i = 0; i < 9; i++) poly(i % 2 ? f.a : f.b, 100, 140, -80 + i * 42, -20, -56 + i * 42, -20); circle(100, 140, 26, f.bg); poly(INK, 0, 140, 200, 140, 200, 200, 0, 200); }
  if (f.art === 1) { circle(100, 84, 54, f.a); poly(f.b, 0, 150, 62, 84, 96, 130, 136, 66, 200, 156, 200, 200, 0, 200); poly('#0f2a30', 0, 178, 70, 136, 124, 170, 200, 128, 200, 200, 0, 200); }
  if (f.art === 2) { [96, 78, 60, 42, 24].forEach((r, i) => circle(100, 140, r, [f.b, f.bg, f.a, INK, f.bg][i])); poly(INK, 0, 140, 200, 140, 200, 200, 0, 200); }
  if (f.art === 3) { circle(150, 46, 24, f.a); [[8, 96], [46, 62], [84, 108], [116, 78], [154, 116]].forEach(([px, py], i) => poly(i % 2 ? f.b : INK, px, py, px + 40, py, px + 40, 200, px, 200)); poly(INK, 0, 172, 200, 172, 200, 200, 0, 200); }
  g.restore();
}
/** Phones only see the middle of the cinema screen. */
const narrow = () => innerWidth < 860;
const clock = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export const timetable = (g: G, w: number, h: number) => {
  g.fillStyle = INK; g.fillRect(0, 0, w, h); t(g, 'Now showing', 50, 100, 86); right(g, clock(), w - 50, 100, 86, BUTTER);
  const rows = [['18:15', 'Paper Moon Bay', 'Screen 3', 'Doors open', MINT], ['19:00', 'Night Bus 47', 'Screen 1', '12 seats left', BUTTER], ['20:30', 'Monsoon Express', 'Screen 4', 'On sale', '#9fc9cb'], ['21:00', 'The Last Reel', 'Screen 2', 'Sold out', '#ff8b90'], ['22:15', 'Night Bus 47', 'Screen 1', 'On sale', '#9fc9cb']];
  rows.forEach((r, i) => { const y = 145 + i * ((h - 165) / 5), m = y + 74; g.fillStyle = '#21424a'; g.fillRect(50, y, w - 100, 2); t(g, r[0], 50, m, 72); t(g, r[1], 270, m, 66); t(g, r[2], w * 0.63, m - 4, 38, CREAM, B, 500); right(g, r[3], w - 50, m - 4, 38, r[4], B, 700); });
};
export const tickets = (g: G, w: number, h: number) => {
  g.fillStyle = INK; g.fillRect(0, 0, w, h); t(g, 'Tickets', 40, 92, 84); right(g, 'Pay here or online', w - 40, 86, 34, MUTE, B, 500);
  FILMS.slice(0, 2).forEach((f, i) => { const y = 125 + i * ((h - 150) / 2), bh = (h - 150) / 2 - 18; g.fillStyle = '#15343b'; g.fillRect(40, y, w - 80, bh); art(g, f, 40, y, bh * 0.86, bh); const x = 40 + bh * 0.86 + 32; t(g, f.title, x, y + 66, 60); t(g, f.times, x, y + 112, 38, BUTTER); t(g, 'Budget 60', x, y + bh - 28, 44); t(g, 'Gold 190', x + 200, y + bh - 28, 44); });
};
export const menu = (g: G, w: number, h: number) => {
  g.fillStyle = INK; g.fillRect(0, 0, w, h); t(g, 'Snack bar', 40, 92, 84);
  const cols: [string, [string, string][]][][] = [[['Popcorn', [['Butter', '120'], ['Caramel', '150'], ['Large tub', '180']]], ['Hot snacks', [['Samosa', '60'], ['Loaded nachos', '160']]]], [['Beverages', [['Filter coffee', '50'], ['Fresh lime soda', '70'], ['Cola', '80'], ['Water', '20']]], ['Combo', [['Popcorn and cola', '180']]]]];
  cols.forEach((c, k) => { let y = 165; const x = 40 + k * (w / 2), r = x + w / 2 - 80; c.forEach(([n, items]) => { t(g, n, x, y, 54, CORAL); y += 50; items.forEach(([a, p]) => { t(g, a, x, y, 36, CREAM, B, 600); right(g, p, r, y, 38, BUTTER, B, 700); y += 48; }); y += 28; }); });
};
export const orders = (n: number) => (g: G, w: number, h: number) => {
  g.fillStyle = INK; g.fillRect(0, 0, w, h); g.fillStyle = MINT; g.fillRect(24, 24, w - 48, h * 0.58); t(g, 'Ready to collect', 56, 90, 48, INK, B, 700); t(g, `${41 + n}  ${42 + n}`, 56, 260, 170, INK); t(g, `${44 + n}`, 56, 420, 170, INK);
  t(g, 'Being prepared', 56, h * 0.58 + 90, 44, MUTE, B, 700); t(g, `${45 + n}   ${46 + n}`, 56, h * 0.58 + 210, 110); t(g, `${47 + n}`, 56, h * 0.58 + 330, 110);
};
export const flyer = (i: number) => (g: G, w: number, h: number) => {
  const f = FILMS[i % FILMS.length]; g.fillStyle = '#12343b'; g.fillRect(0, 0, w, h); art(g, f, 0, 0, w, h * 0.62);
  const [a, ...b] = f.title.split(' '); const m = w * 0.07; t(g, a, m, h * 0.755, h * 0.13); t(g, b.join(' '), m, h * 0.87, h * 0.13); t(g, f.times, m, h * 0.95, h * 0.052, BUTTER);
};
export const film = (g: G, w: number, h: number) => {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#1e5a62'); s.addColorStop(0.55, '#f58d6c'); s.addColorStop(1, '#f7cd6b'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#fbe6b0'; g.beginPath(); g.arc(w * 0.72, h * 0.5, h * 0.17, 0, 7); g.fill();
  const hill = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let i = 0; i < p.length; i++) g.lineTo((w * i) / (p.length - 1), h * p[i]); g.lineTo(w, h); g.fill(); };
  hill('#a34a45', 0.7, 0.55, 0.68, 0.5, 0.7, 0.6, 0.74); hill('#12343b', 0.84, 0.7, 0.8, 0.66, 0.82, 0.72, 0.86);
  t(g, 'Paper Moon Bay', w * (narrow() ? 0.3 : 0.4), h * 0.3, h * (narrow() ? 0.13 : 0.155));
};
const LINES: [string, string][] = [['$ docker compose up -d', CREAM], ['Container showkeeper  Started', MINT], ['', ''], ['Open http://localhost:8080', BUTTER], ['Your theatre is ready to set up.', CREAM]];
export const terminal = (p: number) => (g: G, w: number, h: number) => {
  g.fillStyle = '#081518'; g.fillRect(0, 0, w, h); g.font = `500 ${h * (narrow() ? 0.05 : 0.066)}px ui-monospace, Menlo, Consolas, monospace`;
  const x0 = w * (narrow() ? 0.26 : 0.19); let left = Math.floor(p * 140);
  LINES.forEach(([s, c], i) => { const n = Math.max(0, Math.min(s.length, left)); left -= s.length + 4; g.fillStyle = c || CREAM; const y = h * (0.25 + i * 0.14); g.fillText(s.slice(0, n), x0, y); if ((n < s.length || i === LINES.length - 1) && left <= 0 && left > -s.length - 5) { g.fillStyle = CORAL; g.fillRect(x0 + g.measureText(s.slice(0, n)).width + 8, y - h * 0.07, h * 0.045, h * 0.085); } });
};
export const blade = (g: G, w: number, h: number) => { g.fillStyle = '#b83a2a'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; 'DIVINE'.split('').forEach((c, i) => t(g, c, w / 2, h * (0.155 + i * 0.158), h * 0.165, '#fff1c9')); };
export const marquee = (a: string, b: string) => (g: G, w: number, h: number) => { g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#d8c9a0'; g.fillRect(0, h / 2 - 2, w, 3); g.textAlign = 'center'; t(g, a, w / 2, h * 0.43, h * 0.42, '#12292e'); t(g, b, w / 2, h * 0.92, h * 0.42, '#c2352a'); };
export const checker = (g: G, w: number) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#e9e2cb' : '#2a6a70'; g.fillRect((i * w) / 8, (j * w) / 8, w / 8 + 1, w / 8 + 1); } };
