import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCard } from './gpucard.ts';
import { DESIGN } from './items.ts';
import { buildCpu } from './cpu.ts';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { SHOWROOM, type Show, type Spot } from './showcase.ts';

/** Glowing packets moving along data paths: cyan = one way (reads), magenta = the other (writes). size: dot radius (m). */
function dataFlow(paths: THREE.Vector3[][], perPath = 6, size = 0.0005) {
  const lens = paths.map(p => p.slice(1).map((q, i) => q.distanceTo(p[i])));
  const total = lens.map(l => l.reduce((a, b) => a + b, 0));
  const n = paths.length * perPath;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), Math.max(1, n));
  dots.count = n;
  const cyan = new THREE.Color(0x00e5ff).multiplyScalar(3), mag = new THREE.Color(0xff2bd6).multiplyScalar(3);
  for (let i = 0; i < n; i++) dots.setColorAt(i, i % 2 ? mag : cyan);
  const at = new THREE.Vector3(), m4 = new THREE.Matrix4(), speed = size * 24;
  let time = 0;
  const lineMat = new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.35 });
  for (const p of paths) dots.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), lineMat));
  dots.frustumCulled = false; // instance bounds don't follow the moving packets
  return {
    obj: dots,
    update(dt: number) {
      time += dt;
      for (let i = 0; i < n; i++) {
        const k = Math.floor(i / perPath), p = paths[k];
        let f = (time * speed / total[k] + i / perPath) % 1;
        if (i % 2) f = 1 - f;                                // the other direction
        let d = f * total[k], j = 0;
        while (j < lens[k].length - 1 && d > lens[k][j]) d -= lens[k][j++];
        at.lerpVectors(p[j], p[j + 1], Math.min(1, d / lens[k][j]));
        dots.setMatrixAt(i, m4.makeTranslation(at.x, at.y, at.z));
      }
      dots.instanceMatrix.needsUpdate = true;
    },
  };
}

export type View = 'card' | 'board' | 'chip' | 'cpu' | keyof typeof SHOWROOM;
const S = (x: number, y: number, z: number, name: string, text: string): Spot => ({ at: new THREE.Vector3(x, y, z), name, text });

/** Full-screen showroom: every product in a dark studio. Drag to turn, pinch to zoom, tap a numbered dot to learn what that part does. */
export function createViewer(host: HTMLElement, onInfo: (name: string, text: string) => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.append(renderer.domElement);
  const tags = new CSS2DRenderer();
  tags.domElement.className = 'hot-layer';
  host.append(tags.domElement);

  // dark studio: near-black backdrop with fog, a glossy floor disc and a soft cyan halo under the product
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020306);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(0.3, 0.6, 0.4);
  const rim = new THREE.DirectionalLight(0x00e5ff, 1.6); rim.position.set(-0.5, 0.2, -0.4);
  const rim2 = new THREE.DirectionalLight(0xff2bd6, 0.7); rim2.position.set(0.5, 0.1, -0.5);
  scene.add(key, rim, rim2);
  const stage = new THREE.Group(); scene.add(stage);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshPhysicalMaterial({ color: 0x05070b, roughness: 0.18, metalness: 0.6, clearcoat: 1 }));
  floor.rotation.x = -Math.PI / 2; stage.add(floor);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x00e5ff).multiplyScalar(1.5), toneMapped: false, transparent: true, opacity: 0.6 }));
  halo.rotation.x = -Math.PI / 2; stage.add(halo);

  const card = buildCard(DESIGN);
  scene.add(card.group);
  const pkgCentre = new THREE.Box3().setFromObject(card.pkg).getCenter(new THREE.Vector3());
  const cpu = buildCpu(true);
  scene.add(cpu.group);
  const P = new THREE.Vector3(pkgCentre.x, pkgCentre.y + 0.002, pkgCentre.z);
  const cardFlows = [[new THREE.Vector3(-0.03, 0.002, 0.066), new THREE.Vector3(-0.03, 0.045, 0.02), new THREE.Vector3(-0.025, 0.045, 0)], [new THREE.Vector3(-0.025, 0.045, 0), new THREE.Vector3(-0.152, 0.02, -0.02)], [new THREE.Vector3(0.132, 0.02, -0.046), new THREE.Vector3(0.08, 0.045, -0.022), new THREE.Vector3(-0.025, 0.045, 0)]];
  const BUILT: Partial<Record<View, Show>> = {
    card: { obj: card.group, cam: new THREE.Vector3(0.22, 0.26, 0.34), target: new THREE.Vector3(0, 0.01, 0), spec: '', flows: cardFlows, spots: [
      S(0.094, 0.046, 0, 'Fans', 'Three fans push air through the fin stack; the middle one spins the other way to cut turbulence and noise.'),
      S(0.12, 0.03, 0.05, 'Heat pipes & fins', 'Copper heat pipes carry heat from the GPU to thousands of thin fins: up to 600 W leaves this way.'),
      S(-0.152, 0.012, -0.02, 'Display outputs', 'The finished frame leaves here over DisplayPort 2.1 and HDMI 2.1.'),
      S(0.132, 0.02, -0.046, '16-pin power', 'Up to 600 W from the PSU, on top of 75 W through the PCIe slot.'),
      S(-0.03, 0.0, 0.066, 'PCIe 5.0 edge connector', 'Gold fingers plug into the motherboard: commands and data from the CPU, ~64 GB/s each way.'),
    ] },
    board: { obj: card.group, cam: new THREE.Vector3(0.05, 0.3, 0.22), target: new THREE.Vector3(0, 0, 0), spec: '', flows: [...card.flow, cardFlows[2]], spots: [
      S(P.x, P.y, P.z, 'GPU package', 'The GPU die on its substrate: every frame and every AI token is computed here.'),
      S(0.08, 0.008, 0.022, 'VRM power stages', '16+ phases turn 12 V into ~0.9 V at hundreds of amps, switching in turn so the GPU gets clean power.'),
      S(0.08, 0.01, 0, 'Capacitors', 'Tiny reservoirs that smooth the current when the GPU suddenly needs more.'),
      S(0.132, 0.012, -0.046, '16-pin power connector', 'Power from the PSU enters here and flows to the VRM.'),
      S(-0.03, 0.0, 0.066, 'PCIe edge connector', 'The host link: the CPU sends textures, commands and AI inputs through these gold fingers.'),
    ] },
    chip: { obj: card.group, cam: new THREE.Vector3(pkgCentre.x + 0.03, 0.08, 0.06), target: pkgCentre.clone(), spec: '', flows: card.flow, spots: [
      S(P.x, P.y, P.z, 'GPU die', 'Streaming multiprocessors (SMs) with tensor cores do the maths; the L2 cache in the middle feeds them all.'),
      S(card.flow[0][0].x, card.flow[0][0].y + 0.001, card.flow[0][0].z, 'Memory', 'HBM stacks (or GDDR chips) hold the data. Cyan dots: data read in to the SMs. Magenta: results written back.'),
      S(P.x + 0.021, P.y - 0.001, P.z + 0.021, 'Substrate', 'The package base: fans thousands of tiny bumps out to the board\'s solder balls.'),
      S(P.x, P.y - 0.0015, P.z + 0.014, 'Interposer', 'A slab of silicon wiring under the die and memory (CoWoS): thousands of wires where a board fits hundreds.'),
    ] },
    cpu: { obj: cpu.group, cam: new THREE.Vector3(0.03, 0.085, 0.075), target: new THREE.Vector3(0.008, 0.002, -0.008), spec: '', flows: cpu.flow, spots: [
      S(0.01, 0.0016, -0.008, 'Core die (CCD)', '8 cores, each with its own L1 and L2 cache, sharing a big L3. Made on the newest node.'),
      S(-0.008, 0.0016, 0, 'I/O die', 'Memory controllers, PCIe and USB. Made on an older, cheaper node: it doesn\'t need to be fast, just wide.'),
      S(-0.02, 0.0016, 0.006, 'DDR5 channel', 'Cyan dots: data from memory → controller → Infinity Fabric → a core. Magenta: write-backs.'),
      S(0.04, 0.016, -0.036, 'Heat spreader (lid)', 'Lifted off here: normally soldered over the dies to spread their heat to the cooler.'),
      S(0.029, 0.0005, 0, 'LGA socket', 'Spring pins under the chip touch its 1,700 gold pads; the lever clamps it down.'),
    ] },
  };
  for (const k of ['card', 'board', 'chip', 'cpu'] as const) BUILT[k]!.obj.visible = false;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.003, 30);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.autoRotateSpeed = 1.2;

  let cur: Show | null = null, flow: ReturnType<typeof dataFlow> | null = null;
  const hot = new THREE.Group(); scene.add(hot);
  let model: THREE.Object3D | null = null; // the process machine on show, replaced on every showModel
  const show = (view: View): string => present(BUILT[view] ??= SHOWROOM[view as keyof typeof SHOWROOM](), view);
  const present = (sh: Show, view: View | 'model'): string => {
    if (model && model !== sh.obj) { model.removeFromParent(); model = null; }
    if (!sh.obj.parent) scene.add(sh.obj);
    if (cur && cur.obj !== sh.obj) cur.obj.visible = false;
    cur = sh; sh.obj.visible = true;
    controls.autoRotate = view === 'model';
    card.cooler.visible = view === 'card';
    if (flow) { flow.obj.removeFromParent(); flow = null; }
    // size everything from the product's footprint
    const b = new THREE.Box3().setFromObject(sh.obj), size = b.getSize(new THREE.Vector3()), R = Math.max(size.x, size.z) * 0.75;
    stage.position.set((b.min.x + b.max.x) / 2, b.min.y - R * 0.002, (b.min.z + b.max.z) / 2); stage.scale.setScalar(R);
    if (sh.flows.length) { flow = dataFlow(sh.flows, 6, view === 'chip' || view === 'cpu' ? 0.0005 : Math.max(size.x, size.y, size.z) * 0.006); scene.add(flow.obj); }
    hot.clear();
    sh.spots.forEach((sp, i) => {
      const el = document.createElement('button'); el.className = 'hot'; el.textContent = String(i + 1);
      el.addEventListener('click', () => { host.querySelectorAll('.hot').forEach(x => x.classList.toggle('on', x === el)); onInfo(sp.name, sp.text); });
      const o = new CSS2DObject(el); o.position.copy(sp.at); hot.add(o);
    });
    camera.position.copy(sh.cam); controls.target.copy(sh.target);
    const dist = sh.cam.distanceTo(sh.target);
    controls.minDistance = dist * 0.12; controls.maxDistance = dist * 3;
    const aspect = host.clientWidth / host.clientHeight; // portrait phones: step back so the whole product fits
    if (aspect < 1) camera.position.sub(controls.target).multiplyScalar(Math.min(2.2, 1 / aspect)).add(controls.target);
    controls.update();
    return sh.spec;
  };
  show('card');

  let raf = 0, last = 0;
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    const w = host.clientWidth, h = host.clientHeight;
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h); tags.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    card.spin(dt);
    flow?.update(dt);
    (halo.material as THREE.MeshBasicMaterial).opacity = 0.45 + 0.2 * Math.sin(t / 700);
    controls.update();
    renderer.render(scene, camera);
    tags.render(scene, camera);
  };
  /** A process machine, scaled to 1 m, with the product flowing in on the left and out on the right. */
  const showModel = (obj: THREE.Object3D, spots: { name: string; text: string }[]) => {
    const b = new THREE.Box3().setFromObject(obj), size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const k = 1 / Math.max(size.x, size.y, size.z, 1e-6), h = size.y * k;
    const g = new THREE.Group(); obj.scale.multiplyScalar(k); obj.position.set(-c.x * k, -b.min.y * k, -c.z * k); g.add(obj);
    const y = Math.min(0.5, h * 0.55), V = (x: number, yy: number, z: number) => new THREE.Vector3(x, yy, z);
    present({ obj: g, cam: V(1.5, 1.1 + h * 0.3, 2.0), target: V(0, h * 0.45, 0), spec: '',
      flows: [[V(-0.7, 0.05, 0.3), V(-0.4, y, 0.12), V(0, y, 0), V(0.4, y, 0.12), V(0.7, 0.05, 0.3)]],
      spots: [S(-0.62, 0.1, 0.3, spots[0].name, spots[0].text), S(0, Math.max(h * 0.75, 0.3), 0, spots[1].name, spots[1].text), S(0.62, 0.1, 0.3, spots[2].name, spots[2].text)] }, 'model');
    model = g;
  };
  return {
    show, showModel,
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; }, // no GPU work while closed
  };
}
