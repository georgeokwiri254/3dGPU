import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCard } from './gpucard.ts';
import { DESIGN } from './items.ts';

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

  const camera = new THREE.PerspectiveCamera(35, 1, 0.005, 10);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 0.04; controls.maxDistance = 1.2;

  const views = {
    card: () => { card.cooler.visible = true; camera.position.set(0.22, 0.26, 0.34); controls.target.set(0, 0.01, 0); },
    board: () => { card.cooler.visible = false; camera.position.set(0.05, 0.3, 0.22); controls.target.set(0, 0, 0); },
    chip: () => { card.cooler.visible = false; camera.position.set(pkgCentre.x + 0.03, 0.08, 0.06); controls.target.copy(pkgCentre); },
  };
  const show = (v: keyof typeof views) => {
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
    card.spin(Math.min(0.05, (t - last) / 1000)); last = t;
    controls.update();
    renderer.render(scene, camera);
  };
  return {
    show,
    start() { if (!raf) raf = requestAnimationFrame(frame); },
    stop() { cancelAnimationFrame(raf); raf = 0; }, // no GPU work while closed
  };
}
