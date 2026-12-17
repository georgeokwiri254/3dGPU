import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCard } from './gpucard.ts';
import { DESIGN } from './items.ts';
import { buildCpu } from './cpu.ts';

/** Glowing packets moving along data paths: cyan = reads into the cores, magenta = writes back to memory. */
function dataFlow(paths: THREE.Vector3[][], perPath = 6) {
  const lens = paths.map(p => p.slice(1).map((q, i) => q.distanceTo(p[i])));
  const total = lens.map(l => l.reduce((a, b) => a + b, 0));
  const n = paths.length * perPath;
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0005, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), n);
  const cyan = new THREE.Color(0x00e5ff).multiplyScalar(3), mag = new THREE.Color(0xff2bd6).multiplyScalar(3);
  for (let i = 0; i < n; i++) dots.setColorAt(i, i % 2 ? mag : cyan);
  const at = new THREE.Vector3(), m4 = new THREE.Matrix4();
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
        let f = (time * 0.012 / total[k] + i / perPath) % 1; // ~12 mm/s on screen
        if (i % 2) f = 1 - f;                                // writes run the other way
        let d = f * total[k], j = 0;
        while (j < lens[k].length - 1 && d > lens[k][j]) d -= lens[k][j++];
        at.lerpVectors(p[j], p[j + 1], Math.min(1, d / lens[k][j]));
        dots.setMatrixAt(i, m4.makeTranslation(at.x, at.y, at.z));
      }
      dots.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Full-screen studio view of the finished GPU: drag to turn it, pinch or scroll to zoom. Loaded only when opened. */
export function createViewer(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020306);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.8;
  const key = new THREE.DirectionalLight(0xffffff, 2.5);
  key.position.set(0.3, 0.6, 0.4);
  const rim = new THREE.DirectionalLight(0x00e5ff, 1.5);
  rim.position.set(-0.5, 0.2, -0.4);
  scene.add(key, rim);

  const card = buildCard(DESIGN);
  scene.add(card.group);
  const pkgCentre = new THREE.Box3().setFromObject(card.pkg).getCenter(new THREE.Vector3());
  const gpuFlow = dataFlow(card.flow);
  card.group.add(gpuFlow.obj);
  const cpu = buildCpu(true), cpuFlow = dataFlow(cpu.flow, 8);
  cpu.group.add(cpuFlow.obj);
  scene.add(cpu.group);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.005, 10);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 0.04; controls.maxDistance = 1.2;

  const views = {
    card: () => { card.cooler.visible = true; camera.position.set(0.22, 0.26, 0.34); controls.target.set(0, 0.01, 0); },
    board: () => { card.cooler.visible = false; camera.position.set(0.05, 0.3, 0.22); controls.target.set(0, 0, 0); },
    chip: () => { card.cooler.visible = false; camera.position.set(pkgCentre.x + 0.03, 0.08, 0.06); controls.target.copy(pkgCentre); },
    cpu: () => { camera.position.set(0.03, 0.085, 0.075); controls.target.set(0.008, 0.002, -0.008); },
  };
  const show = (v: keyof typeof views) => {
    card.group.visible = v !== 'cpu'; cpu.group.visible = v === 'cpu'; gpuFlow.obj.visible = v === 'chip';
    views[v]();
    const aspect = host.clientWidth / host.clientHeight; // portrait phones: step back so the whole card fits
    if (aspect < 1) camera.position.sub(controls.target).multiplyScalar(Math.min(2.2, 1 / aspect)).add(controls.target);
    controls.update();
  };
  show('card');

  let raf = 0, last = 0;
  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    const w = host.clientWidth, h = host.clientHeight;
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    card.spin(dt);
    if (gpuFlow.obj.visible && card.group.visible) gpuFlow.update(dt);
    if (cpu.group.visible) cpuFlow.update(dt);
    controls.update();
    renderer.render(scene, camera);
  };
  return {
    show,
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; }, // no GPU work while closed
  };
}
