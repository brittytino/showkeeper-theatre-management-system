/** The building: street and facade, lobby, auditorium, and the model that grows from one screen to many. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildHall, FIRST, RAKE, ROW, SEAT } from '../../src/three/hall.ts';
import { seatsOf, type Layout } from '../../shared/layout.ts';
import * as art from './boards.ts';

const C = { mint: '#9fd0a8', mintDark: '#6fa984', cream: '#f2e8cc', coral: '#e8644a', teal: '#1f5a62', deep: '#12343b', wood: '#8a4b34', butter: '#f7cd6b' };
const std = (color: string, roughness = 0.75, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glow = (color: string, k = 1) => { const m = new THREE.MeshBasicMaterial({ color }); m.color.multiplyScalar(k); return m; };
const LAYOUT: Layout = { categories: [{ id: 'a', name: '', color: '#e0705a', price: 0 }, { id: 'b', name: '', color: '#d9a54a', price: 0 }], rows: Array.from({ length: 12 }, (_, i) => ({ label: String.fromCharCode(65 + i), category: i < 9 ? 'a' : 'b', cells: 'sssss_ssssssss_sssss' })) };
export const CAMPUS = new THREE.Vector3(400, 0, 0);

export function buildTheatre(shadows: boolean) {
  const root = new THREE.Group(), street = new THREE.Group(), lobby = new THREE.Group(), campus = new THREE.Group();
  root.add(street, lobby, campus);
  const ticks: ((t: number, dt: number) => void)[] = [];
  const box = (p: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, r = 0.08) => { const o = new THREE.Mesh(r ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)) : new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = shadows; p.add(o); return o; };
  const light = (p: THREE.Object3D, color: string, power: number, dist: number, x: number, y: number, z: number) => { const l = new THREE.PointLight(color, power, dist, 1.7); l.position.set(x, y, z); p.add(l); return l; };

  // Sky, stars, skyline
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float h=normalize(p).y;vec3 a=vec3(.93,.42,.27),b=vec3(.36,.29,.31),c=vec3(.035,.13,.155),d=vec3(.014,.05,.065);vec3 k=mix(a,b,smoothstep(-.02,.12,h));k=mix(k,c,smoothstep(.08,.32,h));k=mix(k,d,smoothstep(.3,.8,h));gl_FragColor=vec4(k,1.);\n#include <colorspace_fragment>\n}' }));
  street.add(sky);
  const sp = new Float32Array(900); for (let i = 0; i < 300; i++) { const a = Math.random() * 6.3, e = 0.35 + Math.random() * 1.1; sp.set([Math.cos(a) * Math.cos(e) * 200, Math.sin(e) * 200, Math.sin(a) * Math.cos(e) * 200], i * 3); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: '#dff0ea', size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0.6, fog: false })); street.add(stars);
  const M = new THREE.Matrix4();
  const town = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#2b4247' }), 46);
  for (let i = 0; i < 46; i++) { const w = 5 + ((i * 7) % 6), h = 6 + ((i * 13) % 15); M.makeScale(w, h, 5).setPosition(-115 + i * 5.1, h / 2 - 0.3, -62 - ((i * 5) % 12)); town.setMatrixAt(i, M); } street.add(town);

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 60).rotateX(-Math.PI / 2).translate(0, -0.12, 34), std('#24434a', 0.55)); ground.receiveShadow = shadows; street.add(ground);
  box(street, 60, 0.24, 9, 0, -0.1, 4.4, std('#8fa39b', 0.9), 0.05);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(120, 80).rotateX(-Math.PI / 2), std('#1d3a40', 1)); [-73, 73].forEach((x) => { const s = side.clone(); s.position.set(x, -0.12, -36); street.add(s); });
  for (let i = -8; i < 9; i++) box(street, 2.4, 0.02, 0.22, i * 5, -0.1, 19, glow('#d8cda6', 0.7), 0);

  // Facade: a stepped deco tower between two streamlined wings, open in the middle
  const mint = std(C.mint), cream = std(C.cream), coral = std(C.coral), dark = std(C.mintDark);
  for (const s of [-1, 1]) {
    box(street, 9.4, 8, 2, s * 7.9, 4, -1, mint, 0.5);
    for (let i = 0; i < 3; i++) box(street, 9.6, 0.22, 2.2, s * 7.9, 6.2 + i * 0.5, -1, i === 1 ? coral : cream, 0.1);
    box(street, 9.7, 0.5, 2.3, s * 7.9, 8.1, -1, cream, 0.2);
    box(street, 9.7, 0.7, 2.3, s * 7.9, 0.35, -1, dark, 0.12);
    for (let i = 0; i < 2; i++) { const x = s * (5.6 + i * 3.1), b = art.board(400, 560); b.draw(art.flyer(i + (s > 0 ? 2 : 0))); box(street, 2.3, 3.2, 0.18, x, 2.75, 0.06, std(C.wood, 0.5)); const p = new THREE.Mesh(new THREE.PlaneGeometry(2.02, 2.83), new THREE.MeshBasicMaterial({ map: b.tex })); p.position.set(x, 2.75, 0.17); street.add(p); }
    const port = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.13, 12, 36), cream); port.position.set(s * 11.3, 3.4, 0.05); street.add(port);
    const pane = new THREE.Mesh(new THREE.CircleGeometry(0.58, 32), glow('#ffcf87', 1.1)); pane.position.set(s * 11.3, 3.4, 0.03); street.add(pane);
  }
  box(street, 8, 6.4, 2, 0, 7.4, -1, mint, 0.1);
  box(street, 8, 8.4, 1.2, 0, 8.6, 0.2, cream, 0.3); box(street, 6, 11, 1.2, 0, 9.9, 0.55, mint, 0.3); box(street, 3.9, 13.4, 1.2, 0, 11.1, 0.9, coral, 0.3); box(street, 1.1, 15.5, 1.5, 0, 12.2, 0.9, cream, 0.3);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) box(street, 0.16, 7.4 - i * 0.7, 0.3, s * (2.25 + i * 0.5), 9.6 - i * 0.5, 1.2 - (i > 1 ? 0.35 : 0), i % 2 ? cream : coral);
  const bl = art.board(300, 1400); bl.draw(art.blade);
  box(street, 2, 8.6, 0.9, 0, 11.3, 2, std('#7d2a22', 0.5), 0.3);
  const bladeFace = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 8.1), new THREE.MeshBasicMaterial({ map: bl.tex })); bladeFace.position.set(0, 11.3, 2.47); street.add(bladeFace);
  // Canopy with letter board and chasing bulbs
  box(street, 12.4, 1.75, 3.9, 0, 5.1, 2, std('#a8382b', 0.5), 0.25);
  const mq = art.board(2000, 270); mq.draw(art.marquee('TICKETS   SNACKS   EVERY SCREEN', 'ONE PLATFORM, YOUR OWN SERVER'));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 1.38), new THREE.MeshBasicMaterial({ map: mq.tex })); face.position.set(0, 5.1, 3.97); street.add(face);
  const bp: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) for (const y of [4.28, 5.92]) bp.push(new THREE.Vector3(-6 + i * 0.3, y, 3.99));
  for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) bp.push(new THREE.Vector3(-5.2 + i * 1.3, 4.2, 0.7 + j * 0.9));
  for (let i = 0; i < 28; i++) for (const s of [-1, 1]) bp.push(new THREE.Vector3(s * 0.94, 7.25 + i * 0.3, 2.48));
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.066, 10, 8), new THREE.MeshBasicMaterial(), bp.length), bc = new THREE.Color();
  bp.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(i, M); bulbs.setColorAt(i, bc.set('#ffdf9a')); }); street.add(bulbs);
  let phase = -1; ticks.push((time) => { const n = Math.floor(time * 5); if (n === phase) return; phase = n; bp.forEach((_, i) => bulbs.setColorAt(i, bc.set('#ffd98a').multiplyScalar(((i >> 1) + n) % 4 ? 1.35 : 0.45))); bulbs.instanceColor!.needsUpdate = true; });
  light(street, '#ffc67a', 62, 22, 0, 3.6, 4.4); light(street, '#ff8f6b', 120, 26, 0, 11, 7.5); light(street, '#ffd9a0', 38, 16, -9, 4.5, 4.5); light(street, '#ffd9a0', 38, 16, 9, 4.5, 4.5);

  // Palms
  const leaf = new THREE.PlaneGeometry(0.55, 3, 2, 8).translate(0, 1.5, 0), lp = leaf.attributes.position;
  for (let i = 0; i < lp.count; i++) { const y = lp.getY(i), k = y / 3; lp.setX(i, lp.getX(i) * Math.sin(Math.PI * Math.min(0.96, k * 0.85 + 0.13))); lp.setZ(i, -k * k * 1.9 - Math.abs(lp.getX(i)) * 0.5); } leaf.computeVertexNormals();
  const crown = mergeGeometries(Array.from({ length: 13 }, (_, i) => leaf.clone().rotateX(0.75 + (i % 3) * 0.24).rotateY((i / 13) * Math.PI * 2)))!;
  const lm = new THREE.MeshStandardMaterial({ color: '#2f7a5c', side: THREE.DoubleSide, roughness: 0.8 }), tm = std('#7b5a45', 0.95);
  ([[-14.6, 3, 8.5], [14.8, 2.4, 9.5], [-18.5, 7, 7], [19, 6.5, 7.5], [-22, 1, 9]] as const).forEach(([x, z, h], k) => { const b = k % 2 ? -0.7 : 0.7, tr = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, 0, z), new THREE.Vector3(x + b * 0.2, h * 0.5, z), new THREE.Vector3(x + b, h, z)), 12, 0.17, 7), tm); tr.castShadow = shadows; const c = new THREE.Mesh(crown, lm); c.position.set(x + b, h, z); c.castShadow = shadows; street.add(tr, c); ticks.push((t) => { c.rotation.z = Math.sin(t * 0.9 + k) * 0.035; c.rotation.x = Math.cos(t * 0.7 + k) * 0.03; }); });
  // An auto-rickshaw waiting for the late show
  const auto = new THREE.Group(), ay = std('#f2b632', 0.4), ag = std('#1f6a4c', 0.4), blk = std('#182226', 0.6);
  box(auto, 2.5, 0.6, 1.35, 0, 0.62, 0, ag, 0.2); box(auto, 0.75, 0.75, 1.1, 1.25, 0.72, 0, ag, 0.3); box(auto, 0.5, 0.95, 1.3, -1.05, 1.25, 0, ay, 0.15); box(auto, 2.35, 0.22, 1.42, -0.1, 1.95, 0, ay, 0.1); box(auto, 0.09, 1.1, 1.15, 0.98, 1.4, 0, std('#8fb7b8', 0.2), 0.03).rotation.z = 0.2; box(auto, 0.75, 0.22, 1.05, -0.45, 1.02, 0, blk, 0.08);
  ([[-0.85, 0.62], [-0.85, -0.62], [1.35, 0]] as const).forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.17, 20).rotateX(Math.PI / 2), blk); w.position.set(x, 0.3, z); auto.add(w); });
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), glow('#fff0c0', 2)); hl.position.set(1.64, 0.85, 0); auto.add(hl); auto.position.set(-9.5, -0.1, 11.4); auto.rotation.y = -0.12; street.add(auto);

  // Lobby: z 0 to -14
  const Z = -14, W = 19, H = 6.2;
  const fl = art.board(512, 512); fl.draw(art.checker); fl.tex.wrapS = fl.tex.wrapT = THREE.RepeatWrapping; fl.tex.repeat.set(2.4, 1.8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, 14.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: fl.tex, roughness: 0.35 })); floor.position.set(0, 0.03, Z / 2 - 0.1); lobby.add(floor);
  const wall = std('#2c727a', 0.9), plane = (w: number, h: number, x: number, y: number, z: number, ry: number, m: THREE.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.y = ry; lobby.add(p); return p; };
  plane(14, H, -W / 2, H / 2, Z / 2, Math.PI / 2, wall); plane(14, H, W / 2, H / 2, Z / 2, -Math.PI / 2, wall);
  const DW = 5; for (const s of [-1, 1]) plane((W - DW) / 2, H, s * (DW / 2 + (W - DW) / 4), H / 2, Z, 0, wall); plane(DW, H - 3.4, 0, 3.4 + (H - 3.4) / 2, Z, 0, wall);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, 14.2).rotateX(Math.PI / 2), std('#f0e2c2', 0.95)); ceil.position.set(0, H, Z / 2); lobby.add(ceil);
  [[3.3, 0.12], [2.3, 0.1], [1.2, 0.09]].forEach(([r, tb]) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, tb, 10, 64).rotateX(Math.PI / 2), glow('#ffdca0', 1.25)); o.position.set(0, H - 0.12 - (3.3 - r) * 0.12, -6.5); lobby.add(o); });
  for (const s of [-1, 1]) { box(lobby, 0.12, 1, 14, s * (W / 2 - 0.06), 0.5, Z / 2, coral, 0.03); box(lobby, 0.16, 0.1, 14, s * (W / 2 - 0.08), 1.05, Z / 2, cream, 0.03); box(lobby, 0.35, 3.5, 0.4, s * (DW / 2 + 0.15), 1.75, Z + 0.1, coral, 0.08); box(lobby, (W - DW) / 2, 1, 0.12, s * (DW / 2 + (W - DW) / 4), 0.5, Z + 0.06, coral, 0.03); }
  box(lobby, DW + 0.7, 0.35, 0.4, 0, 3.5, Z + 0.1, coral, 0.08);
  light(lobby, '#ffe0b0', 58, 24, 0, 5.2, -6.5); light(lobby, '#ffc58a', 15, 12, -6.5, 4.4, -7); light(lobby, '#ffc58a', 15, 12, 6.5, 4.4, -8);
  const tv = (w: number, h: number, x: number, y: number, z: number, ry: number, cw: number, ch: number) => { const g = new THREE.Group(), b = art.board(cw, ch); box(g, w + 0.14, h + 0.14, 0.12, 0, 0, -0.07, std('#10181a', 0.4), 0.04); g.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: b.tex }))); g.position.set(x, y, z); g.rotation.y = ry; lobby.add(g); return b; };
  const boards: { b: art.Board; f: (n: number) => (g: CanvasRenderingContext2D, w: number, h: number) => void }[] = [];
  const put = (b: art.Board, f: (n: number) => (g: CanvasRenderingContext2D, w: number, h: number) => void) => boards.push({ b, f });
  put(tv(4.7, 2.0, 0, 4.88, Z + 0.32, 0, 1500, 638), () => art.timetable);
  ([-7.6, -5.6, -3.7] as const).forEach((x, i) => put(tv(1.6, 2.6, x, 2.75, Z + 0.2, 0, 480, 780), (n) => art.flyer(n + i)));
  put(tv(1.6, 2.6, 3.9, 2.75, Z + 0.2, 0, 480, 780), (n) => art.orders(n % 6)); put(tv(1.6, 2.6, 5.9, 2.75, Z + 0.2, 0, 480, 780), (n) => art.flyer(n + 3)); put(tv(1.6, 2.6, 7.8, 2.75, Z + 0.2, 0, 480, 780), (n) => art.flyer(n + 1));
  put(tv(3.7, 2.08, -W / 2 + 0.2, 3.75, -6, Math.PI / 2, 1100, 620), () => art.tickets); put(tv(3.7, 2.08, W / 2 - 0.2, 3.75, -7, -Math.PI / 2, 1100, 620), () => art.menu);
  let page = -1; ticks.push((t) => { const n = Math.floor(t / 4.5); if (n !== page) { page = n; boards.forEach((x) => x.b.draw(x.f(n))); } });

  // Box office
  const wood = std(C.wood, 0.45), top = std('#f4ead0', 0.25);
  box(lobby, 1.1, 1.1, 5, -6.9, 0.56, -6, wood, 0.3); box(lobby, 1.4, 0.12, 5.3, -6.9, 1.17, -6, top, 0.05); for (let i = 0; i < 9; i++) box(lobby, 0.08, 0.9, 0.1, -6.33, 0.56, -8 + i * 0.5, std(C.butter, 0.3, 0.5), 0.03);
  const till = (x: number, z: number, ry: number) => { const g = new THREE.Group(); box(g, 0.72, 0.5, 0.06, 0, 0.42, 0, std('#dfe5e0', 0.3), 0.03).rotation.x = -0.3; const s = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.42), glow('#ffb39d', 0.8)); s.position.set(0, 0.42, 0.035); s.rotation.x = -0.3; g.add(s); box(g, 0.12, 0.26, 0.12, 0, 0.13, -0.05, std('#dfe5e0', 0.3), 0.03); box(g, 0.4, 0.03, 0.3, 0, 0.015, 0, std('#dfe5e0', 0.3), 0.01); g.position.set(x, 1.23, z); g.rotation.y = ry; lobby.add(g); };
  till(-7, -5, Math.PI / 2); till(-7, -7.2, Math.PI / 2);
  // A strip of tickets curling off the counter
  const strip = new THREE.CatmullRomCurve3([new THREE.Vector3(-6.7, 1.26, -5.9), new THREE.Vector3(-6.25, 1.32, -5.9), new THREE.Vector3(-6.02, 1, -5.88), new THREE.Vector3(-5.98, 0.6, -5.84), new THREE.Vector3(-5.8, 0.3, -5.8)]);
  for (let i = 0; i < 9; i++) { const p = strip.getPoint(i / 8.5), tg = strip.getTangent(i / 8.5), k = box(lobby, 0.02, 0.21, 0.42, p.x, p.y, p.z, i % 2 ? std('#f7cd6b') : std('#ff8a6d'), 0); k.rotation.z = Math.atan2(tg.y, tg.x) - Math.PI / 2; }

  // Snack bar
  box(lobby, 1.1, 1.1, 5.4, 6.9, 0.56, -7, wood, 0.3); box(lobby, 1.4, 0.12, 5.7, 6.9, 1.17, -7, top, 0.05);
  const pm = new THREE.Group(); box(pm, 1.1, 0.3, 1.1, 0, 0.15, 0, std('#c8352a', 0.35), 0.06); box(pm, 1.15, 0.34, 1.15, 0, 1.5, 0, std('#c8352a', 0.35), 0.1); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => box(pm, 0.07, 1.1, 0.07, a * 0.5, 0.8, b * 0.5, std('#e9c46a', 0.3, 0.6), 0.02));
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.05, 0.98), new THREE.MeshStandardMaterial({ color: '#fff4d8', transparent: true, opacity: 0.13, roughness: 0.05 })); glass.position.y = 0.82; pm.add(glass);
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.22, 20), std('#d9dfdc', 0.2, 0.8)); kettle.position.y = 1.12; pm.add(kettle);
  const kernel = mergeGeometries([[0, 0, 0], [0.035, 0.02, 0], [-0.02, 0.03, 0.025], [0, 0.02, -0.035]].map(([x, y, z]) => new THREE.IcosahedronGeometry(0.036, 0).translate(x, y, z)))!;
  const N = 330, pop = new THREE.InstancedMesh(kernel, std('#ffeebd', 0.9), N), fly = 26, E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
  const rnd = (i: number) => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
  for (let i = fly; i < N; i++) { const x = (rnd(i) - 0.5) * 0.86, z = (rnd(i + 999) - 0.5) * 0.86, y = 0.32 + rnd(i + 77) * (0.4 - (x * x + z * z) * 0.8); M.compose(V.set(x, y, z), Q.setFromEuler(E.set(i, i * 2, i * 3)), ONE); pop.setMatrixAt(i, M); } pm.add(pop);
  ticks.push((t) => { for (let i = 0; i < fly; i++) { const k = (t * 0.8 + rnd(i)) % 1, a = rnd(i + 5) * 6.3, r = k * 0.4; M.compose(V.set(Math.cos(a) * r, 1.22 + k * 0.5 - k * k * 1.1, Math.sin(a) * r), Q.setFromEuler(E.set(t * 5 + i, i, t * 3)), ONE); pop.setMatrixAt(i, M); } pop.instanceMatrix.needsUpdate = true; });
  light(pm, '#ffd27a', 7, 4, 0, 1.25, 0); pm.position.set(6.8, 1.23, -8.4); lobby.add(pm);
  const cup = (x: number, z: number, s = 1) => { const g = new THREE.Group(), body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.095, 0.36, 24), std('#ff7d5e', 0.5)), lid = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.035, 24), std('#f6f3e6', 0.4)), st = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.3, 8), std('#f7cd6b')); body.position.y = 0.18; lid.position.y = 0.375; st.position.set(0.03, 0.5, 0); st.rotation.z = -0.15; const band = new THREE.Mesh(new THREE.CylinderGeometry(0.123, 0.112, 0.12, 24), std('#f6f3e6', 0.6)); band.position.y = 0.2; g.add(body, lid, st, band); g.position.set(x, 1.23, z); g.scale.setScalar(s); lobby.add(g); };
  cup(6.55, -7.1, 1.15); cup(6.75, -6.75); cup(6.5, -6.4, 1.15);
  const tub = (x: number, z: number) => { const g = new THREE.Group(); for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.15, 0.4, 3, 1, true, (i / 12) * Math.PI * 2, Math.PI / 6), new THREE.MeshStandardMaterial({ color: i % 2 ? '#c8352a' : '#f6f3e6', side: THREE.DoubleSide })); o.position.y = 0.2; g.add(o); } const t = new THREE.InstancedMesh(kernel, std('#ffeebd', 0.9), 46); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * 0.19; M.compose(V.set(Math.cos(a) * r, 0.42 + (0.19 - r) * 0.75, Math.sin(a) * r), Q.setFromEuler(E.set(i, i, i)), new THREE.Vector3(1.3, 1.3, 1.3)); t.setMatrixAt(i, M); } g.add(t); g.position.set(x, 1.23, z); lobby.add(g); };
  tub(6.6, -5.75); tub(6.85, -5.25); till(7.05, -4.6, -Math.PI / 2);

  // Auditorium, entered from the back of the lobby
  const hall = buildHall(LAYOUT, { backOpening: DW });
  hall.group.position.set(0, -(LAYOUT.rows.length - 1) * RAKE - 0.02, Z - hall.depth - 0.02); lobby.add(hall.group);
  const landing = new THREE.Mesh(new THREE.PlaneGeometry(hall.width, 2.1).rotateX(-Math.PI / 2), std('#1b3f46', 1)); landing.position.set(0, 0, Z - 1); lobby.add(landing);
  const list = seatsOf(LAYOUT); hall.paint((s) => { const k = rnd(list.findIndex((x) => x.id === s.id) + 3); return s.id === 'F9' || s.id === 'F10' ? '#ff5a36' : k < 0.3 ? '#2b545b' : s.category === 'a' ? '#c96451' : '#d9a54a'; });
  const pic = art.board(1500, 682); pic.draw(art.film); hall.screen.material.map = pic.tex;
  const sc = hall.group.position.clone().add(hall.screen.position);
  const spill = light(lobby, '#ffb48c', 170, 46, 0, sc.y + 0.5, sc.z + 5); light(lobby, '#8fc6cc', 40, 34, 0, 3.6, sc.z + hall.depth * 0.7);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 5.2, hall.depth - 2, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe2b8', transparent: true, opacity: 0.028, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.scale.y = 0.42; beam.position.set(0, (sc.y + 3.8) / 2 + 0.2, sc.z + hall.depth / 2 - 0.4); lobby.add(beam);
  let term = -1, showing = 'film';
  const picture = (mode: 'film' | 'terminal', p: number) => { if (mode === 'film') { if (showing !== 'film') { showing = 'film'; pic.draw(art.film); spill.color.set('#ffb48c'); beam.visible = true; } } else { const k = Math.round(p * 60); if (showing !== 'terminal' || k !== term) { showing = 'terminal'; term = k; pic.draw(art.terminal(p)); spill.color.set('#9fc9cb'); beam.visible = false; } } };
  const eye = (id: string) => { const s = list.find((x) => x.id === id)!; return new THREE.Vector3((s.col - (hall.cols - 1) / 2) * SEAT, hall.group.position.y + s.rowIndex * RAKE + 1.3, hall.group.position.z + FIRST + s.rowIndex * ROW); };

  // Model: the same facade on a plinth, with halls that slide out behind it
  campus.position.copy(CAMPUS);
  const pl = new THREE.Mesh(new THREE.CylinderGeometry(15, 15.6, 1.2, 72), std('#e8644a', 0.6)); pl.position.y = -0.6; pl.receiveShadow = shadows; const lawn = new THREE.Mesh(new THREE.CylinderGeometry(14.4, 14.4, 0.1, 72), std('#a9cfa9', 0.95)); lawn.position.y = 0.05; lawn.receiveShadow = shadows; campus.add(pl, lawn);
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(6, 0.06, 6), cream); plaza.position.set(0, 0.12, 9.8); plaza.receiveShadow = shadows; campus.add(plaza);
  const fr = new THREE.Group(); box(fr, 9, 2.6, 2.4, 0, 1.3, 0, mint, 0.4); box(fr, 9.2, 0.18, 2.6, 0, 2.1, 0, cream, 0.06); box(fr, 9.2, 0.18, 2.6, 0, 2.4, 0, coral, 0.06); box(fr, 3, 4, 0.8, 0, 2, 1.1, cream, 0.15); box(fr, 2, 5, 0.8, 0, 2.5, 1.3, mint, 0.15); box(fr, 0.9, 6, 0.9, 0, 3.2, 1.45, coral, 0.15); box(fr, 4, 0.5, 1.5, 0, 1.5, 1.8, std('#a8382b', 0.5), 0.1);
  const mini = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.9), new THREE.MeshBasicMaterial({ map: bl.tex })); mini.position.set(0, 4.5, 1.92); fr.add(mini); const mm = new THREE.Mesh(new THREE.PlaneGeometry(3.7, 0.42), new THREE.MeshBasicMaterial({ map: mq.tex })); mm.position.set(0, 1.5, 2.56); fr.add(mm); const dr = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.1), glow('#ffcf87', 1.1)); dr.position.set(0, 0.65, 1.72); fr.add(dr); fr.position.set(0, 0.1, 4); campus.add(fr);
  const HUES = ['#e98a72', '#f2c464', '#86bcc0', '#f0b3a8', '#9fd0a8', '#d9a54a'];
  const spots = [[0, -0.6, 7.4, 6.4], [-6.6, -0.8, 4.8, 6], [6.6, -0.8, 4.8, 6], [-4.6, -7.4, 4.8, 5.6], [0.6, -7.6, 4.8, 5.6], [5.7, -7.2, 4.6, 5.4]] as const;
  const halls = spots.map(([x, z, w, d], i) => {
    const g = new THREE.Group(), h = i ? 2.6 : 3.4, m = std(HUES[i], 0.8), cut = new THREE.Group();
    box(g, w, h, 0.18, 0, h / 2, -d / 2, m, 0.05); box(g, 0.18, h, d, -w / 2, h / 2, 0, m, 0.05); box(g, 0.18, h, d, w / 2, h / 2, 0, m, 0.05); box(g, w, 0.12, d, 0, 0.06, 0, std('#24535a'), 0.03); if (i) box(g, w, h * 0.45, 0.18, 0, h * 0.225, d / 2, m, 0.05);
    const s = art.board(300, 150); s.draw((c, cw, ch) => { art.art(c, art.FILMS[i % 4], 0, 0, cw, ch); }); const p = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.76, w * 0.36), new THREE.MeshBasicMaterial({ map: s.tex })); p.position.set(0, h * 0.58, -d / 2 + 0.12); g.add(p);
    const rows = 6, cols = Math.floor(w / 0.42) - 2, seats = new THREE.InstancedMesh(new RoundedBoxGeometry(0.28, 0.3, 0.28, 2, 0.07), std('#c94f42'), rows * cols); let n = 0; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { M.makeTranslation((c - (cols - 1) / 2) * 0.42, 0.28 + r * 0.13, -d / 2 + 1.7 + r * 0.6); seats.setMatrixAt(n++, M); } seats.castShadow = shadows; g.add(seats, cut); g.position.set(x, 0.1, z); campus.add(g); return { g, k: i ? 0 : 1, y: 0.1 };
  });
  for (let i = 0; i < 7; i++) { const a = 0.62 + i * 0.9, x = Math.sin(a) * 12.9, z = Math.cos(a) * 12.9; if (Math.abs(x) < 4 && z > 0) continue; const c = new THREE.Mesh(crown, lm), tr = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.6, 7), tm); c.scale.setScalar(0.42); c.position.set(x, 2.6, z); tr.position.set(x, 1.3, z); c.castShadow = tr.castShadow = shadows; campus.add(tr, c); }
  let want = 1; ticks.push((_, dt) => { halls.forEach((h, i) => { const to = i < want ? 1 : 0; h.k += (to - h.k) * Math.min(1, dt * (5 - i * 0.45)); const e = h.k; h.g.visible = e > 0.01; h.g.scale.set(1, Math.max(0.01, e), 1); h.g.position.y = h.y; }); });
  const sun = new THREE.DirectionalLight('#ffd9b0', 3.2); sun.position.copy(CAMPUS).add(new THREE.Vector3(-14, 22, 14)); sun.target = campus; sun.castShadow = shadows; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, far: 60 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  const moon = new THREE.DirectionalLight('#8fc4d6', 1.25); moon.position.set(-22, 30, 26); moon.castShadow = shadows; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -28, right: 28, top: 24, bottom: -14, far: 90 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05;
  root.add(sun, moon, new THREE.HemisphereLight('#9ccbd2', '#5a4038', 0.85));
  return { root, street, lobby, campus, sun, moon, ticks, picture, eye, screen: sc, setHalls: (n: number) => { want = n; } };
}
