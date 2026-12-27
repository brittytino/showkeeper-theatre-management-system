import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Layout } from '../../../shared/layout';
import type { Movie } from '../../../shared/types';
import { buildHall, disposeAll, seatPos } from '@/three/hall';

/** A look at the picture from the chosen seat, built from this screen's own layout. */
export default function SeatView({ layout, seat, taken, picked, movie }: { layout: Layout; seat: string | null; taken: Set<string>; picked: Set<string>; movie: Movie }) {
  const box = useRef<HTMLDivElement>(null);
  const live = useRef<{ look: (id: string | null) => void; paint: (t: Set<string>, p: Set<string>) => void } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = box.current!;
    let r: THREE.WebGLRenderer;
    try { r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }); } catch { setFailed(true); return; }
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(r.domElement);
    r.domElement.style.cssText = 'display:block;width:100%;height:100%';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#081518');
    const hall = buildHall(layout);
    const cam = new THREE.PerspectiveCamera(68, 1, 0.05, 120);

    const cv = document.createElement('canvas'); cv.width = 1100; cv.height = 500;
    const g = cv.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, 500); sky.addColorStop(0, '#1e5a62'); sky.addColorStop(0.55, '#ff9a76'); sky.addColorStop(1, '#f7cd6b');
    g.fillStyle = sky; g.fillRect(0, 0, 1100, 500);
    g.fillStyle = '#fbe6b0'; g.beginPath(); g.arc(780, 250, 82, 0, 7); g.fill();
    g.fillStyle = '#12343b'; g.beginPath(); g.moveTo(0, 420); [[160, 300], [300, 380], [470, 260], [640, 390], [820, 310], [1100, 410], [1100, 500], [0, 500]].forEach(([x, y]) => g.lineTo(x, y)); g.fill();
    g.fillStyle = '#fff8e6'; let fs = 120; const t = movie.title.toUpperCase();
    do g.font = `900 ${fs}px "Big Shoulders Display"`; while (g.measureText(t).width > 980 && (fs -= 6) > 30);
    g.fillText(t, 60, 190);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    hall.screen.material.map = tex;
    if (movie.backdrop.startsWith('/media/')) { const im = new Image(); im.onload = () => { if (!live.current) return; const k = Math.max(1100 / im.width, 500 / im.height); g.drawImage(im, (1100 - im.width * k) / 2, (500 - im.height * k) / 2, im.width * k, im.height * k); tex.needsUpdate = true; queue(); }; im.src = movie.backdrop; }
    scene.add(hall.group, new THREE.HemisphereLight('#9fd0d4', '#1b2a2c', 0.9));
    const glow = new THREE.PointLight('#ffc79a', 90, 60, 1.6); glow.position.set(0, 3.4, 3); scene.add(glow);
    const house = new THREE.PointLight('#ffdca8', 26, 40, 1.8); house.position.set(0, hall.height - 0.6, hall.depth * 0.6); scene.add(house);

    const eye = new THREE.Vector3(0, hall.height - 1.4, hall.depth - 1), aim = new THREE.Vector3(0, 2, 2);
    const toEye = eye.clone(), toAim = aim.clone();
    let yaw = 0, pitch = 0, drag: [number, number] | null = null, raf = 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      raf = 0;
      const k = still ? 1 : 0.09;
      eye.lerp(toEye, k); aim.lerp(toAim, k);
      cam.position.copy(eye); cam.lookAt(aim); cam.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), yaw); cam.rotateX(pitch);
      r.render(scene, cam);
      if (eye.distanceTo(toEye) + aim.distanceTo(toAim) > 0.004) queue();
    };
    const queue = () => { raf ||= requestAnimationFrame(frame); };
    const down = (e: PointerEvent) => { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (!drag) return; yaw = THREE.MathUtils.clamp(yaw + (e.clientX - drag[0]) * 0.004, -1.4, 1.4); pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag[1]) * 0.003, -0.6, 0.6); drag = [e.clientX, e.clientY]; queue(); };
    const up = () => { drag = null; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    const ro = new ResizeObserver(() => { r.setSize(el.clientWidth, el.clientHeight, false); cam.aspect = el.clientWidth / Math.max(1, el.clientHeight); cam.updateProjectionMatrix(); queue(); });
    ro.observe(el);
    live.current = {
      look: (id) => {
        const s = hall.list.find((x) => x.id === id);
        yaw = pitch = 0;
        if (s) { const p = seatPos(s, hall.cols); toEye.set(p.x, p.y + 1.22, p.z + 0.02); toAim.set(0, hall.screen.position.y, 0); }
        else { toEye.set(hall.width * 0.22, hall.height - 1.2, hall.depth - 0.8); toAim.set(0, 1.4, 3); }
        queue();
      },
      paint: (tk, pk) => { const col = Object.fromEntries(layout.categories.map((c) => [c.id, c.color])); hall.paint((s) => (pk.has(s.id) ? '#ff5a36' : tk.has(s.id) ? '#24464c' : col[s.category])); queue(); },
    };
    return () => { cancelAnimationFrame(raf); ro.disconnect(); disposeAll(scene); r.dispose(); r.domElement.remove(); live.current = null; el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
  }, [layout, movie.title, movie.backdrop]);
  useEffect(() => { live.current?.paint(taken, picked); }, [taken, picked, layout, movie.title, movie.backdrop]);
  useEffect(() => { live.current?.look(seat); }, [seat, layout, movie.title, movie.backdrop]);

  if (failed) return <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">This browser cannot draw the 3D view. Seat booking works as normal.</div>;
  return <div ref={box} className="h-full w-full cursor-grab touch-pan-y active:cursor-grabbing" role="img" aria-label={seat ? `View of the screen from seat ${seat}` : 'View of the auditorium'} />;
}
