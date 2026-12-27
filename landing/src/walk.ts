/** Ties the camera to the scroll position: one unbroken walk from the street to the screen. */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildTheatre, CAMPUS } from './theatre.ts';

type P = [number, number, number];
interface Stop { pos: P; look: P; via?: [P, P][]; cut?: boolean; fov?: number }
export function start(el: HTMLElement) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, small = () => innerWidth < 860;
  const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false;
  el.appendChild(r.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.1, 460), T = buildTheatre(true);
  scene.add(T.root); scene.background = new THREE.Color('#0c1f23');
  let ratio = Math.min(devicePixelRatio, small() ? 1.5 : 1.75);
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(r, target), bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.34, 0.45, 1.02);
  comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass());

  const s = T.screen, seat = T.eye('G10');
  const SCREEN = 14.6;
  const STOPS: Stop[] = [
    { pos: [11, 2.1, 27], look: [0, 6.9, 0], via: [[[3, 2.4, 13], [0, 4.6, 0]], [[0, 2.1, 4], [0, 2.6, -8]]] },
    { pos: [0, 2.2, -4.2], look: [0, 3.1, -14], via: [[[-0.6, 2.2, -4.6], [-5, 2.8, -11]]] },
    { pos: [-1.6, 2.35, -4.4], look: [-8.6, 2.3, -6.3], via: [[[0, 2.3, -5.4], [0, 2.3, -14]]] },
    { pos: [2.5, 2.35, -5.6], look: [8.6, 2.15, -7.2], via: [[[0.8, 2.2, -8], [1.5, 2.2, -16]], [[0, 2.2, -13], [0, s.y + 1, s.z]]] },
    { pos: [seat.x, seat.y, seat.z], look: [0, s.y - 0.25, s.z] },
    { pos: [0, s.y, s.z + SCREEN], look: [0, s.y, s.z], fov: 48 },
    { pos: [CAMPUS.x + 17, 19, 27], look: [CAMPUS.x, 0.6, -0.5], cut: true, fov: 38 },
  ];
  const curve = (i: number, k: 'pos' | 'look') => { const a = STOPS[i], b = STOPS[i + 1], n = k === 'pos' ? 0 : 1; return new THREE.CatmullRomCurve3([a[k], ...(a.via ?? []).map((v) => v[n]), b[k]].map((p) => new THREE.Vector3(...p)), false, 'centripetal'); };
  const paths = STOPS.slice(0, -1).map((_, i) => ({ pos: curve(i, 'pos'), look: curve(i, 'look') }));
  const secs = [...document.querySelectorAll<HTMLElement>('.stop')], veil = document.getElementById('veil')!, story = document.getElementById('story')!;
  if (secs.length !== STOPS.length) throw new Error('Sections and camera stops differ');

  let t = 0, goal = 0, tried: THREE.Vector3 | null = null;
  const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };
  const read = () => { const y = scrollY; let i = 0; while (i < secs.length - 1 && y >= secs[i + 1].offsetTop) i++; const top = secs[i].offsetTop, f = (y - top) / secs[i].offsetHeight; goal = Math.min(STOPS.length - 1, i + (i < STOPS.length - 1 ? smooth((f - 0.24) / 0.76) : 0)); if (still) goal = Math.round(goal); };

  let w = 0, h = 0;
  const size = () => { w = el.clientWidth; h = el.clientHeight; r.setPixelRatio(ratio); r.setSize(w, h, false); comp.setPixelRatio(ratio); comp.setSize(w, h); cam.aspect = w / h; read(); };
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), mouse = new THREE.Vector2(), sway = new THREE.Vector2(), here = new THREE.Vector3(), aim = new THREE.Vector3(), rt = new THREE.Vector3();
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5); }, { passive: true });
  addEventListener('scroll', read, { passive: true }); addEventListener('resize', size);

  document.querySelectorAll<HTMLButtonElement>('[data-seat]').forEach((b) => b.addEventListener('click', () => { tried = T.eye(b.dataset.seat!); document.querySelectorAll('[data-seat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  document.querySelectorAll<HTMLButtonElement>('[data-halls]').forEach((b) => b.addEventListener('click', () => { T.setHalls(Number(b.dataset.halls)); touched = true; document.querySelectorAll('[data-halls]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); r.shadowMap.needsUpdate = true; settle = 90; }));
  let touched = false, settle = 3, auto = 0;

  const seatNow = new THREE.Vector3(...STOPS[4].pos);
  const place = (time: number, dt: number) => {
    const i = Math.min(STOPS.length - 2, Math.floor(t)), f = t - i, a = STOPS[i], b = STOPS[i + 1];
    let blend = 0;
    if (b.cut) { const first = f < 0.5; blend = 1 - Math.abs(f - 0.5) * 2; if (first) { pos.set(0, s.y, s.z + SCREEN - f * 20); look.set(0, s.y, s.z - 1); } else { pos.set(...b.pos); look.set(...b.look); const o = (1 - f) * 2; pos.y += o * 14; } }
    else { paths[i].pos.getPoint(f, pos); paths[i].look.getPoint(f, look); }
    veil.style.opacity = String(b.cut ? smooth(blend * 1.6 - 0.45) : 0);
    // Trying a seat moves the auditorium stop itself.
    if (tried) seatNow.lerp(tried, still ? 1 : 1 - Math.exp(-dt * 3.2));
    const near = Math.max(0, 1 - Math.abs(t - 4) * 1.6); pos.lerp(seatNow, near);
    const model = t > 5.5;
    if (model && !still) { const an = Math.sin(time * 0.16) * 0.28; rt.copy(pos).sub(CAMPUS).applyAxisAngle(new THREE.Vector3(0, 1, 0), an); pos.copy(rt).add(CAMPUS); }
    // Keep the subject clear of the text: to the right on wide screens, above it on phones.
    const wide = !small(), centre = t > 0.35 && t < 0.75 ? 0 : 1, sh = model ? 0.2 : t < 1 ? 0.2 : t > 4.4 ? 0.22 : 0.17;
    offset.x += ((wide ? -sh * centre : 0) - offset.x) * (still ? 1 : 1 - Math.exp(-dt * 4)); offset.y += ((wide ? 0 : t > 0.6 && t < 3.5 ? 0.12 : 0.2) - offset.y) * (still ? 1 : 1 - Math.exp(-dt * 4));
    if (!wide) { const d = pos.distanceTo(look), back = t < 0.3 ? 1.55 : model ? 1.75 : 1; if (back > 1) { rt.copy(pos).sub(look).setLength(d * back); pos.copy(look).add(rt); if (pos.y < 1.6) pos.y = 1.6; } }
    const fov = THREE.MathUtils.lerp(a.fov ?? 46, b.fov ?? 46, b.cut ? Number(f > 0.5) : f) * (wide ? 1 : 1.28);
    cam.fov = fov; cam.setViewOffset(w, h, w * offset.x, h * offset.y, w, h);
    sway.lerp(mouse, 1 - Math.exp(-dt * 3));
    here.copy(pos); aim.copy(look); cam.position.copy(here); cam.lookAt(aim);
    if (!still) { const k = here.distanceTo(aim) * 0.028; cam.translateX(sway.x * k * 1.6 + Math.sin(time * 0.4) * k * 0.12); cam.translateY(-sway.y * k); cam.lookAt(aim); }
    T.street.visible = t < 1.4; T.lobby.visible = !model; T.campus.visible = model; T.sun.visible = model; T.moon.visible = t < 1.4;
    T.picture(t > 4.45 ? 'terminal' : 'film', still ? 1 : (t - 4.55) / 0.42);
    if (model && !touched && !still) { auto += dt; const n = [1, 3, 6][Math.min(2, Math.floor(auto / 1.6))]; if (document.querySelector('[data-halls][aria-pressed=true]')?.getAttribute('data-halls') !== String(n)) { T.setHalls(n); document.querySelectorAll<HTMLElement>('[data-halls]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.halls === String(n)))); settle = 90; } }
  };
  const offset = new THREE.Vector2();
  let last = performance.now(), slow = 0, frames = 0, wasModel = false;
  const frame = (now: number) => {
    const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
    if (document.hidden || story.getBoundingClientRect().bottom < 0) return;
    const time = still ? 1 : now / 1000;
    t = still ? goal : t + (goal - t) * (1 - Math.exp(-dt * 5)); if (Math.abs(goal - t) < 0.0004) t = goal;
    T.ticks.forEach((f) => f(time, still ? 1 : dt)); place(time, dt);
    const model = t > 5.5; if (model !== wasModel) { wasModel = model; settle = Math.max(settle, 3); }
    if (settle > 0) { settle--; r.shadowMap.needsUpdate = true; }
    comp.render(dt);
    // Step quality down on machines that cannot keep up.
    if (++frames > 20 && raw < 1) { slow = slow * 0.95 + raw * 0.05; if (frames % 45 === 0 && slow > 0.03) { if (bloom.enabled && ratio <= 1) bloom.enabled = false; else if (ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.75); size(); } slow = 0; frames = 0; } }
  };
  size(); t = goal; r.setAnimationLoop(frame);
  r.domElement.addEventListener('webglcontextlost', () => { r.setAnimationLoop(null); document.documentElement.classList.add('flat'); });
}
