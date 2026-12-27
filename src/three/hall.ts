/** The auditorium, built from a real seat layout. Used by the seat-view preview and the landing page.
 *  Local axes: the picture is at z = 0 facing +z; row 0 is nearest to it. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seatsOf, type Layout, type Seat } from '../../shared/layout.ts';

export const ROW = 1.15, SEAT = 0.66, FIRST = 5.2, RAKE = 0.3;
export const seatPos = (s: Pick<Seat, 'col' | 'rowIndex'>, cols: number) => new THREE.Vector3((s.col - (cols - 1) / 2) * SEAT, s.rowIndex * RAKE, FIRST + s.rowIndex * ROW);

function seatGeometry() {
  const base = new RoundedBoxGeometry(0.56, 0.2, 0.52, 3, 0.07).translate(0, 0.42, 0);
  const back = new RoundedBoxGeometry(0.56, 0.68, 0.16, 3, 0.07).rotateX(0.16).translate(0, 0.78, 0.29);
  const armL = new RoundedBoxGeometry(0.06, 0.32, 0.46, 2, 0.02).translate(-0.31, 0.48, 0.02);
  const armR = armL.clone().translate(0.62, 0, 0);
  return mergeGeometries([base, back, armL, armR].map((g) => (g.index ? g.toNonIndexed() : g)))!;
}

export interface Hall { group: THREE.Group; screen: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; seats: THREE.InstancedMesh; list: Seat[]; cols: number; width: number; depth: number; height: number; paint: (f: (s: Seat) => string) => void }

export function buildHall(layout: Layout, opts: { walls?: boolean; backOpening?: number } = {}): Hall {
  const group = new THREE.Group();
  const list = seatsOf(layout).filter((s) => s.kind !== 'x');
  const cols = Math.max(...layout.rows.map((r) => r.cells.length));
  const rows = layout.rows.length;
  const width = cols * SEAT + 3.6, depth = FIRST + rows * ROW + 2.6, height = Math.max(6.6, rows * RAKE + 4.6);

  const seats = new THREE.InstancedMesh(seatGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.72 }), list.length);
  const m = new THREE.Matrix4();
  list.forEach((s, i) => { const p = seatPos(s, cols); m.makeTranslation(p.x, p.y, p.z); seats.setMatrixAt(i, m); });
  group.add(seats);

  const stepMat = new THREE.MeshStandardMaterial({ color: '#1b3f46', roughness: 0.95 });
  const steps = new THREE.InstancedMesh(new THREE.BoxGeometry(width, 1, ROW), stepMat, rows);
  for (let r = 0; r < rows; r++) { m.makeScale(1, r * RAKE + 0.4, 1).setPosition(0, (r * RAKE - 0.4) / 2, FIRST + r * ROW); steps.setMatrixAt(r, m); }
  group.add(steps);
  // Aisle lights at the end of every row
  const led = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 0.05, 0.3), new THREE.MeshBasicMaterial({ color: '#ffd98a' }), rows * 2);
  for (let r = 0; r < rows; r++) [-1, 1].forEach((side, k) => { m.makeTranslation(side * (width / 2 - 1.2), r * RAKE + 0.04, FIRST + r * ROW - ROW / 2 + 0.02); led.setMatrixAt(r * 2 + k, m); });
  group.add(led);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, FIRST + 1).rotateX(-Math.PI / 2).translate(0, 0, FIRST / 2), stepMat);
  group.add(floor);

  // Curved picture, 2.2:1
  const sw = Math.min(width - 1.8, 20), sh = Math.min(sw / 2.2, height - 1.9);
  const geo = new THREE.PlaneGeometry(sw, sh, 40, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, (pos.getX(i) / (sw / 2)) ** 2 * 0.7);
  const screen = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  screen.position.set(0, 1.2 + sh / 2, 0.35);
  group.add(screen);

  if (opts.walls !== false) {
    const wall = new THREE.MeshStandardMaterial({ color: '#17363d', roughness: 0.9, side: THREE.DoubleSide });
    const add = (w: number, h: number, x: number, y: number, z: number, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wall); p.position.set(x, y, z); p.rotation.y = ry; group.add(p); };
    add(width, height, 0, height / 2, -0.05);
    add(depth, height, -width / 2, height / 2, depth / 2, Math.PI / 2);
    add(depth, height, width / 2, height / 2, depth / 2, -Math.PI / 2);
    const gap = opts.backOpening ?? 0;
    if (gap) { const w = (width - gap) / 2; add(w, height, -(gap + w) / 2, height / 2, depth); add(w, height, (gap + w) / 2, height / 2, depth); }
    else add(width, height, 0, height / 2, depth);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(Math.PI / 2).translate(0, height, depth / 2), new THREE.MeshStandardMaterial({ color: '#0d2328', roughness: 1 }));
    group.add(ceil);
    // Deco fins with a warm uplight behind each
    const n = Math.floor((depth - 3) / 2.3);
    const fins = new THREE.InstancedMesh(new RoundedBoxGeometry(0.22, height - 0.7, 0.75, 2, 0.08), new THREE.MeshStandardMaterial({ color: '#8d3a35', roughness: 0.7 }), n * 2);
    const glow = new THREE.InstancedMesh(new THREE.BoxGeometry(0.04, height - 1.6, 0.05), new THREE.MeshBasicMaterial({ color: '#d98d4e' }), n * 2);
    for (let i = 0; i < n; i++) [-1, 1].forEach((side, k) => { const z = 3 + i * 2.3; m.makeTranslation(side * (width / 2 - 0.12), height / 2, z); fins.setMatrixAt(i * 2 + k, m); m.makeTranslation(side * (width / 2 - 0.04), height / 2, z + 0.44); glow.setMatrixAt(i * 2 + k, m); });
    group.add(fins, glow);
  }
  const c = new THREE.Color();
  const paint = (f: (s: Seat) => string) => { list.forEach((s, i) => seats.setColorAt(i, c.set(f(s)))); if (seats.instanceColor) seats.instanceColor.needsUpdate = true; };
  paint(() => '#c94f42');
  return { group, screen, seats, list, cols, width, depth, height, paint };
}

export function disposeAll(root: THREE.Object3D) {
  root.traverse((o) => {
    const x = o as THREE.Mesh;
    x.geometry?.dispose();
    (Array.isArray(x.material) ? x.material : x.material ? [x.material] : []).forEach((k) => { (k as THREE.MeshBasicMaterial).map?.dispose(); k.dispose(); });
  });
}
