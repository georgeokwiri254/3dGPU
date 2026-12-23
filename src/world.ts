import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clothingMaterial, ceoLook, staffLook, attachGlasses } from './avatar.ts';
import { Pile, makeItem, bake } from './items.ts';
import { PROCESSES, STATION_INFO } from './process.ts';
import { MODELS } from './tools3d.ts';
import {
  STATIONS, ZONES, ITEMS, KEYS, machines, DC_SLOTS, dcIncome, labRP, consumer, bestJob, neediest, unlocked, take, drop, sell, payUnlock, carryCap, walkSpeed, workerSpeed, workerCap, fmt, archPhase, ARCH_PHASES, lithoTier, LITHO_TIERS, botSpeed, botCap,
  type Up, type Track,
  type Game, type Key, type Item, whCap, whStock, BACKWARD, type Bw, dcBots,
} from './game.ts';

const ASSET = `${import.meta.env.BASE_URL}assets/`;
const CYAN = 0x00e5ff, MAG = 0xff2bd6, ACID = 0xb6ff00, GOLD = 0xffc857;
const V = (x: number, z: number) => new THREE.Vector3(x, 0, z);
const PAD_R = 0.85;

// ---- Layout (metres; the camera looks north, towards -z) -------------------------------------
interface Spot { pos: THREE.Vector3; size: [number, number]; inPad?: THREE.Vector3; outPad?: THREE.Vector3 }
const SPOTS: Record<Key, Spot> = {
  arch: { pos: V(-7, -4), size: [5, 2.4], outPad: V(-7, -1.2) },
  wafers: { pos: V(4, -6.5), size: [3, 1.2], outPad: V(4, -4.4) },
  litho: { pos: V(11, -5.5), size: [4.6, 2.4], inPad: V(9.2, -2.8), outPad: V(12.8, -2.8) },
  dicer: { pos: V(19, 0), size: [3.2, 2], inPad: V(17.4, 2.5), outPad: V(20.6, 2.5) },
  assembly: { pos: V(12, 8), size: [5, 1.6], inPad: V(9.8, 10.4), outPad: V(14.2, 10.4) },
  dc: { pos: V(-7, 10), size: [4.2, 1.5], inPad: V(-7, 8) }, // racks drawn at 60% (see DC_SCALE)
  cpufab: { pos: V(-6, 19.5), size: [4.5, 2], inPad: V(-7.8, 22.2), outPad: V(-4.2, 22.2) },
  mcufab: { pos: V(-8, 30.5), size: [3.6, 2], inPad: V(-9.5, 33.2), outPad: V(-6.5, 33.2) },
  socfab: { pos: V(0, 30.5), size: [3.6, 2], inPad: V(-1.5, 33.2), outPad: V(1.5, 33.2) },
  mobo: { pos: V(9.5, 30.5), size: [4, 1.6], inPad: V(7.8, 33.2), outPad: V(11.2, 33.2) },
  pcline: { pos: V(18, 30.5), size: [4.6, 1.6], inPad: V(16, 33.2), outPad: V(20.4, 33.2) },
  robots: { pos: V(5.5, 19.5), size: [4.6, 2], inPad: V(3.6, 22.2), outPad: V(7.4, 22.2) },
  lab: { pos: V(17, 19.5), size: [7, 2.4], inPad: V(17, 22.6) },
  qfab: { pos: V(-3, 41.5), size: [5, 2], inPad: V(-5, 44), outPad: V(-1, 44) },
  xr: { pos: V(14, 41.5), size: [5, 2], inPad: V(12, 44), outPad: V(16, 44) },
  net: { pos: V(-7.5, 52.5), size: [4, 2], inPad: V(-9, 55), outPad: V(-6, 55) },
  auto: { pos: V(0.5, 52.5), size: [4, 2], inPad: V(-1, 55), outPad: V(2, 55) },
  soft: { pos: V(10, 52.5), size: [4, 2], outPad: V(10, 55) },
  stream: { pos: V(18.5, 52.5), size: [4, 2], inPad: V(17, 55), outPad: V(20, 55) },
  memfab: { pos: V(-7.5, 63.5), size: [4, 2], inPad: V(-9, 66), outPad: V(-6, 66) },
  equip: { pos: V(0.5, 63.5), size: [4, 2], inPad: V(-1, 66), outPad: V(2, 66) },
  eda: { pos: V(10, 63.5), size: [4, 2], outPad: V(10, 66) },
  games: { pos: V(18.5, 63.5), size: [4, 2], outPad: V(20, 66) },
  enginefab: { pos: V(-7.5, 74.5), size: [4, 2], inPad: V(-9, 77), outPad: V(-6, 77) },
  boosterfab: { pos: V(0.5, 74.5), size: [4, 2], inPad: V(-1, 77), outPad: V(2, 77) },
  satfab: { pos: V(10, 74.5), size: [4, 2], inPad: V(8.5, 77), outPad: V(11.5, 77) },
  launch: { pos: V(18.5, 74.5), size: [4, 2], inPad: V(17, 77), outPad: V(20, 77) },
  neuro: { pos: V(-7.5, 85.5), size: [4, 2], inPad: V(-9, 88), outPad: V(-6, 88) },
  bionics: { pos: V(0.5, 85.5), size: [4, 2], inPad: V(-1, 88), outPad: V(2, 88) },
  secops: { pos: V(10, 85.5), size: [4, 2], outPad: V(10, 88) },
  biotech: { pos: V(18.5, 85.5), size: [4, 2], outPad: V(20, 88) },
  phonefab: { pos: V(-7.5, 96.5), size: [4, 2], inPad: V(-9, 99), outPad: V(-6, 99) },
  laptopline: { pos: V(0.5, 96.5), size: [4, 2], inPad: V(-1, 99), outPad: V(2, 99) },
  dronefab: { pos: V(10, 96.5), size: [4, 2], inPad: V(8.5, 99), outPad: V(11.5, 99) },
  serverfab: { pos: V(18.5, 96.5), size: [4, 2], inPad: V(17, 99), outPad: V(20, 99) },
  solarfab: { pos: V(-7.5, 107.5), size: [4, 2], inPad: V(-9, 110), outPad: V(-6, 110) },
  batteryfab: { pos: V(0.5, 107.5), size: [4, 2], inPad: V(-1, 110), outPad: V(2, 110) },
  reactor: { pos: V(10, 107.5), size: [4, 2], inPad: V(8.5, 110), outPad: V(11.5, 110) },
  robotaxi: { pos: V(18.5, 107.5), size: [4, 2], inPad: V(17, 110), outPad: V(20, 110) },
  warehouse: { pos: V(2.5, 9.5), size: [4.2, 1.6], inPad: V(-0.6, 9.5) }, // in the open floor between the data centre and card assembly
};
const DOCK = { pos: V(-1, -8.1), pad: V(-1, -6) }; // against the north wall, so it never blocks the camera
/** Every shipping dock: the main one, plus one on each side wall between rows of sections, so robots sell close by. */
const DOCKS = [DOCK.pad, V(-10.7, 1.5), V(-10.7, 5), V(21.7, -2), V(21.7, 8), V(4, 2.5), V(3, 12), V(14, -7.8), ...[14, 25, 36, 47, 58, 69, 80, 91, 102].flatMap(z => [V(-10.7, z), V(21.7, z)])];
const nearestDock = (p: THREE.Vector3) => DOCKS.reduce((a, b) => Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b);
const UNLOCK_AT = [V(0, 0), V(7.5, -2), V(18.5, 4.6), V(12, 11.6), V(-7, 6.8), V(-6, 15.6), V(-4, 26.6), V(14, 26.6), V(5.5, 15.6), V(17, 15.6), V(-3, 37.6), V(14, 37.6), V(-3, 48.6), V(14, 48.6), V(-3, 59.6), V(14, 59.6), V(-3, 70.6), V(-3, 81.6), V(14, 81.6), V(-3, 92.6), V(-3, 103.6)]; // pad for zone i
const ZONE_FLOOR: [number, number, number, number, number][] = [ // x0, z0, x1, z1, colour per zone
  [-12, -8, 2, 3, 0x0c1418], [2, -9, 15, -0.5, 0x10121a], [15, -3, 23, 5, 0x15101a], [6, 5, 17, 13, 0x0e160f], [-12, 5, -1, 14, 0x170d14],
  [-12, 14, 0, 25, 0x0d1220],                               // 5 CPU fab
  [-12, 25, 5, 36, 0x0c1a1a], [5, 25, 23, 36, 0x1a120c],    // 6 mobile & embedded chips, 7 gaming PC factory
  [0, 14, 11, 25, 0x14160c], [11, 14, 23, 25, 0x120c1a],    // 8 robotics, 9 frontier lab
  [-12, 36, 5, 47, 0x1a1608], [5, 36, 23, 47, 0x081a1a],    // 10 quantum computing, 11 future devices
  [-12, 47, 5, 58, 0x0a1220], [5, 47, 23, 58, 0x1a0a16],    // 12 networking & self-driving, 13 software & streaming
  [-12, 58, 5, 69, 0x16100a], [5, 58, 23, 69, 0x0a1610],    // 14 memory & chip tools, 15 design software & games
  [-12, 69, 23, 80, 0x0a0e1c],                               // 16 space: rockets & satellites
  [-12, 80, 5, 91, 0x180c12], [5, 80, 23, 91, 0x0c1612],    // 17 body augmentation, 18 cybersecurity & biotech
  [-12, 91, 23, 102, 0x0c1020], [-12, 102, 23, 113, 0x14120a], // 19 devices & AI servers, 20 energy & robotaxis
];
const BOUNDS = { x0: -12, x1: 23, z0: -9, z1: 113 };
// Every production station IS its real process: a U-shaped cell of machines in order (product enters at the
// south-west, flows east along the front row, turns, comes back along the back row and leaves at the north-west).
// [station, PROCESSES index, cell centre x, z]. Pads sit at the cell's entrance and exit.
const CELLS: [Key, number, number, number][] = [
  ['arch', 1, -6, -4], ['wafers', 0, 8, -6.95], ['litho', 2, 9, -2.6], ['dicer', 3, 19.6, 1.0], ['assembly', 5, 12, 9],
  ['cpufab', 6, -6, 19.5], ['mcufab', 8, -7.5, 30.5], ['socfab', 7, 0.5, 30.5], ['mobo', 9, 10, 30.5], ['pcline', 10, 19, 30.5], ['robots', 12, 6, 19.5], ['qfab', 14, -3, 41.5], ['xr', 15, 14, 41.5],
  ['net', 16, -7.5, 52.5], ['auto', 17, 0.5, 52.5], ['soft', 18, 10, 52.5], ['stream', 19, 18.5, 52.5],
  ['memfab', 20, -7.5, 63.5], ['equip', 21, 0.5, 63.5], ['eda', 22, 10, 63.5], ['games', 23, 18.5, 63.5],
  ['enginefab', 24, -7.5, 74.5], ['boosterfab', 25, 0.5, 74.5], ['satfab', 26, 10, 74.5], ['launch', 27, 18.5, 74.5],
  ['neuro', 28, -7.5, 85.5], ['bionics', 29, 0.5, 85.5], ['secops', 30, 10, 85.5], ['biotech', 31, 18.5, 85.5],
  ['phonefab', 32, -7.5, 96.5], ['laptopline', 33, 0.5, 96.5], ['dronefab', 34, 10, 96.5], ['serverfab', 35, 18.5, 96.5], ['solarfab', 36, -7.5, 107.5], ['batteryfab', 37, 0.5, 107.5], ['reactor', 38, 10, 107.5], ['robotaxi', 39, 18.5, 107.5],
];
const CELL_STEP = 1.45, CELL_ROW = 1.15; // machine spacing along a row; rows sit this far either side of the centre
/** Step j of a cell, relative to its centre. */
const cellAt = (n: number, j: number) => {
  const per = Math.ceil(n / 2), x0 = -(per - 1) * CELL_STEP / 2;
  return j < per ? V(x0 + j * CELL_STEP, CELL_ROW) : V(x0 + (per - 1 - (j - per)) * CELL_STEP, -CELL_ROW);
};
for (const [k, sec, x, z] of CELLS) {
  const n = PROCESSES[sec].steps.length, per = Math.ceil(n / 2), sp = SPOTS[k], west = x - (per - 1) * CELL_STEP / 2 - 1.55;
  sp.pos = V(x, z);
  sp.size = [(per - 1) * CELL_STEP + 1, CELL_ROW * 2 + 1];
  if (sp.inPad) sp.inPad = V(west, z + CELL_ROW);
  if (sp.outPad) sp.outPad = sp.inPad ? V(west, z - CELL_ROW) : V(west, z);
}
const CELL_OF = Object.fromEntries(CELLS.map(c => [c[0], c])) as Partial<Record<Key, typeof CELLS[number]>>;
// sections without a cell (data centre, frontier lab) keep a line of exhibits along a free edge:
// [PROCESSES index, station, first x, first z, step along a row (dx, dz), next row offset (dx, dz), steps per row]
const PROC_LINES: [number, Key, number, number, number, number, number, number, number][] = [
  [4, 'dc', -10.4, 12.6, 1.4, 0, 0, 0, 7], [13, 'lab', 15.4, 24.0, 1.4, 0, 0, 0, 6],
];
const STEP_SIZE = 1.1;
// steps that show the product itself rather than a machine: drawn small, on a workbench
const PRODUCT_STEP = /^(gpuDie|dramWafer|hbmStack|cowos|gpuPkg|sxm|pcbBare|coolerExploded|boxed|cpuDie|chiplets|cpuPkg|ihs|cpuVariants|socDie|wafer|fanout|pop|phoneBoard|mcuDie|wafer200|waferTiny|innerLayer|boardFinish|pc\d|wells|fins|gate|sd|contacts|beol|pads|robotMotors|robotSensors|robotBattery|robotBrain)$/; // footprint of each process machine (metres); the conveyor shows between them

export interface WorldHooks { paused?(): boolean; onSell(cash: number): void; onUnlock(zone: number): void; onChange(): void; onStation?(k: Key): void; onProcess?(sec: number, step: number, k: Key): void }

export function createWorld(container: HTMLElement, game: Game, hooks: WorldHooks) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  container.append(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  container.append(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020305);
  scene.fog = new THREE.Fog(0x020305, 22, 48);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: mobile ? 0 : 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.2, 0.95);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---- Light: HDRI reflections, cool sky fill, one shadowed key light that follows the player ----
  const pmrem = new THREE.PMREMGenerator(renderer);
  new HDRLoader().load(`${ASSET}studio.hdr`, hdr => { scene.environment = pmrem.fromEquirectangular(hdr).texture; hdr.dispose(); });
  scene.environmentIntensity = 0.6;
  scene.add(new THREE.HemisphereLight(0xc8dcff, 0x303030, 1.8));
  const sun = new THREE.DirectionalLight(0xfff4e6, 3.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  // ---- Helpers ----
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const std = (color: number, roughness = 0.5, metalness = 0.3) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const neon = (color: number, i = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i, toneMapped: false });
  const label = (html: string, cls: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = html;
    const o = new CSS2DObject(el);
    o.position.set(x, y, z);
    parent.add(o);
    return el;
  };
  const M = {
    white: std(0xb9bec5, 0.55, 0.15), grey: std(0x8b939c, 0.4, 0.6), dark: std(0x16191e, 0.35, 0.7), black: std(0x07080a, 0.4, 0.5),
    steel: std(0xb7bec6, 0.25, 0.95), glass: new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: 0.05, transparent: true, opacity: 0.25 }),
    desk: std(0x2a2d33, 0.4, 0.4), yellow: std(0xf2c230, 0.5, 0.2), belt: std(0x1b1d21, 0.8, 0.1),
  };

  // ---- Floor ----
  const tl = new THREE.TextureLoader();
  const ft = (f: string, srgb: boolean) => {
    const t = tl.load(`${ASSET}${f}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(18, 18); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const floor = add(new THREE.PlaneGeometry(80, 150), new THREE.MeshStandardMaterial({ map: ft('floor_diff.jpg', true), normalMap: ft('floor_nor.jpg', false), color: 0x5d646d, roughness: 0.45, metalness: 0.1 }), 5.5, 0, 52);
  floor.rotation.x = -Math.PI / 2;
  // each zone gets its own floor tint and neon border; locked zones show a dim outline
  const zoneFloors = ZONE_FLOOR.map(([x0, z0, x1, z1, c], i) => {
    const g = new THREE.Group();
    const f = add(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.2, transparent: true, opacity: 0.9 }), (x0 + x1) / 2, 0.005, (z0 + z1) / 2, g);
    f.rotation.x = -Math.PI / 2;
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), new THREE.LineBasicMaterial({ color: [CYAN, ACID, MAG, GOLD, MAG, CYAN, ACID, GOLD, ACID, MAG, GOLD, CYAN, ACID, MAG, GOLD, CYAN, ACID, MAG, CYAN, GOLD, ACID][i] }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2);
    g.add(edge);
    scene.add(g);
    return g;
  });
  // perimeter walls with a neon skirting line
  for (const [x, z, w, d] of [[(BOUNDS.x0 + BOUNDS.x1) / 2, BOUNDS.z0 - 0.6, BOUNDS.x1 - BOUNDS.x0 + 1.5, 0.3], [BOUNDS.x0 - 0.6, (BOUNDS.z0 + BOUNDS.z1) / 2, 0.3, BOUNDS.z1 - BOUNDS.z0 + 1], [BOUNDS.x1 + 0.6, (BOUNDS.z0 + BOUNDS.z1) / 2, 0.3, BOUNDS.z1 - BOUNDS.z0 + 1]] as const) {
    add(new THREE.BoxGeometry(w, 2.6, d), M.black, x, 1.3, z);
    add(new THREE.BoxGeometry(w + 0.02, 0.05, d + 0.02), neon(CYAN, 1.5), x, 0.06, z);
  }

  // south edge: a low curb with the neon line, so the camera (which looks north) is never blocked
  add(new THREE.BoxGeometry(BOUNDS.x1 - BOUNDS.x0 + 1.5, 0.25, 0.3), M.black, (BOUNDS.x0 + BOUNDS.x1) / 2, 0.125, BOUNDS.z1 + 0.6);
  add(new THREE.BoxGeometry(BOUNDS.x1 - BOUNDS.x0 + 1.52, 0.05, 0.32), neon(CYAN, 1.5), (BOUNDS.x0 + BOUNDS.x1) / 2, 0.27, BOUNDS.z1 + 0.6);

  // ---- Monitor screens (one animated canvas shared by all desks) ----
  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 256; scrCanvas.height = 160;
  const sg = scrCanvas.getContext('2d')!;
  const scrTex = new THREE.CanvasTexture(scrCanvas);
  scrTex.colorSpace = THREE.SRGBColorSpace;
  const drawScreen = (t: number) => {
    sg.fillStyle = '#03070c'; sg.fillRect(0, 0, 256, 160);
    sg.strokeStyle = '#1f6f80'; sg.lineWidth = 1;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 5; j++) { // SM array floorplan
      sg.fillStyle = (i + j + Math.floor(t * 2)) % 7 ? '#0d3b46' : '#00e5ff';
      sg.fillRect(12 + i * 22, 12 + j * 18, 18, 14);
    }
    sg.fillStyle = '#ff2bd6'; sg.fillRect(12, 106, 174, 10);
    sg.fillStyle = '#b6ff00'; sg.font = '10px monospace'; sg.fillText(`TIMING MET  ${(2.1 + Math.sin(t) * 0.05).toFixed(2)} GHz`, 12, 140);
    sg.fillStyle = '#ffffff'; sg.fillRect(196, 12 + ((t * 40) % 120), 48, 2);
    scrTex.needsUpdate = true;
  };
  drawScreen(0);

  // ---- Stations ----
  interface StationView { group: THREE.Group; body: THREE.Group; title: HTMLElement; outPile?: Pile; inPiles: Partial<Record<Item, Pile>>; anim(t: number, dt: number, busy: boolean): void; pads: THREE.Group }
  const views = {} as Record<Key, StationView>;
  const padMesh = (color: number, pos: THREE.Vector3, parent: THREE.Object3D) => {
    const ring = add(new THREE.RingGeometry(PAD_R - 0.09, PAD_R, 48), neon(color, 0.9), pos.x, 0.02, pos.z, parent);
    ring.rotation.x = -Math.PI / 2; ring.castShadow = false;
    const disc = add(new THREE.CircleGeometry(PAD_R - 0.09, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12 }), pos.x, 0.015, pos.z, parent);
    disc.rotation.x = -Math.PI / 2; disc.castShadow = false;
    return ring;
  };
  const padLabel = (text: string, color: number, pos: THREE.Vector3, parent: THREE.Object3D) =>
    label(text, 'pad-tag', parent, pos.x, 0, pos.z + PAD_R + 0.15).style.setProperty('--c', `#${color.toString(16).padStart(6, '0')}`);

  function buildMachine(k: Key, g: THREE.Group): (t: number, dt: number, busy: boolean) => void {
    const [w, d] = SPOTS[k].size;
    if (k === 'arch') { // two engineering desks with dual monitors, and the mask writer between them
      for (const x of [-1.6, 1.6]) {
        add(new RoundedBoxGeometry(1.8, 0.06, 0.8, 2, 0.02), M.desk, x, 0.76, 0, g);
        for (const lx of [-0.8, 0.8]) add(new THREE.BoxGeometry(0.05, 0.74, 0.7), M.steel, x + lx, 0.37, 0, g);
        for (const s of [-1, 1]) {
          const mon = new THREE.Group();
          mon.position.set(x + s * 0.36, 1.12, -0.25); mon.rotation.y = -s * 0.15;
          add(new THREE.BoxGeometry(0.66, 0.4, 0.03), M.black, 0, 0, 0, mon);
          add(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }), 0, 0, 0.016, mon).castShadow = false;
          add(new THREE.BoxGeometry(0.04, 0.32, 0.04), M.steel, 0, -0.2, -0.03, mon);
          g.add(mon);
        }
        add(new THREE.BoxGeometry(0.45, 0.02, 0.15), M.black, x, 0.8, 0.12, g);
      }
      add(new RoundedBoxGeometry(0.9, 1.3, 0.9, 3, 0.05), M.white, 0, 0.65, -0.6, g); // mask writer
      add(new THREE.BoxGeometry(0.5, 0.3, 0.02), M.glass, 0, 0.9, -0.14, g);
      const led = add(new THREE.BoxGeometry(0.6, 0.03, 0.02), neon(CYAN), 0, 1.2, -0.14, g);
      return (t, _dt, busy) => { (led.material as THREE.MeshStandardMaterial).emissiveIntensity = busy ? 1.5 + Math.sin(t * 8) : 0.3; };
    }
    if (k === 'wafers') { // shelving with FOUP wafer carriers
      add(new THREE.BoxGeometry(w, 0.05, d), M.steel, 0, 0.6, 0, g);
      add(new THREE.BoxGeometry(w, 0.05, d), M.steel, 0, 1.3, 0, g);
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) add(new THREE.BoxGeometry(0.05, 1.9, 0.05), M.steel, x, 0.95, z, g);
      const foup = new THREE.MeshPhysicalMaterial({ color: 0xd8dde3, roughness: 0.25, transmission: 0, transparent: true, opacity: 0.8 });
      for (const y of [0.63, 1.33]) for (let i = 0; i < 4; i++) {
        const f = add(new RoundedBoxGeometry(0.5, 0.42, 0.5, 2, 0.05), foup, -1.05 + i * 0.7, y + 0.21, 0, g);
        add(new THREE.BoxGeometry(0.42, 0.06, 0.02), neon(ACID, 0.6), 0, 0.12, 0.26, f).castShadow = false;
      }
      return () => {};
    }
    if (k === 'litho') { // scanner generations: DUV dry → DUV immersion → EUV → High-NA EUV
      const tier = lithoTier(game), h = [1.7, 1.9, 2.2, 2.5][tier];
      add(new RoundedBoxGeometry(w, h, d, 3, 0.08), M.white, 0, h / 2, 0, g);
      add(new THREE.BoxGeometry(w * 0.4, 0.6, d * 0.9), M.grey, w * 0.32, h + 0.25, 0, g); // projection optics housing
      if (tier >= 1) for (const z of [-0.5, 0, 0.5]) { // immersion: ultrapure-water lines on the roof
        const pipe = add(new THREE.CylinderGeometry(0.05, 0.05, w * 0.55, 12), neon(CYAN, 0.8), -w * 0.18, h + 0.06, z, g);
        pipe.rotation.z = Math.PI / 2;
      }
      if (tier >= 2) { // EUV: tin-plasma light source module bolted to the side, with a glowing port
        add(new RoundedBoxGeometry(1.1, h * 0.8, d * 0.8, 2, 0.06), M.grey, -w / 2 - 0.45, h * 0.4, 0, g);
        add(new THREE.CircleGeometry(0.18, 24), neon(MAG, 3), -w / 2 - 0.45, h * 0.5, d * 0.4 + 0.01, g).castShadow = false;
      }
      if (tier >= 3) { // High-NA: taller anamorphic optics column with gold trim
        add(new THREE.CylinderGeometry(0.35, 0.45, 0.9, 24), M.steel, w * 0.32, h + 1.0, 0, g);
        add(new THREE.TorusGeometry(0.4, 0.03, 8, 32), neon(GOLD, 2), w * 0.32, h + 0.6, 0, g).rotation.x = Math.PI / 2;
      }
      add(new THREE.BoxGeometry(1.6, 0.7, 0.02), M.glass, -0.6, 1.15, d / 2 + 0.01, g);
      const stage = add(new THREE.BoxGeometry(0.5, 0.06, 0.4), M.steel, -0.6, 0.95, d / 2 - 0.25, g);
      const beam = add(new THREE.BoxGeometry(0.03, 0.55, 0.03), neon(MAG, 3), -0.6, 1.25, d / 2 - 0.25, g);
      beam.castShadow = false;
      add(new THREE.BoxGeometry(w * 0.9, 0.04, 0.02), neon(CYAN, 1.2), 0, h - 0.2, d / 2 + 0.01, g);
      return (t, _dt, busy) => { stage.position.x = -0.6 + (busy ? Math.sin(t * 3) * 0.55 : 0); beam.visible = busy && Math.sin(t * 20) > -0.3; };
    }
    if (k === 'dicer') { // dicing saw with a spinning diamond blade, then the packaging cell
      add(new RoundedBoxGeometry(w, 1.1, d, 3, 0.06), M.grey, 0, 0.55, 0, g);
      add(new RoundedBoxGeometry(1.2, 0.7, 1.0, 2, 0.04), M.glass, -0.6, 1.45, 0, g);
      const blade = add(new THREE.CylinderGeometry(0.22, 0.22, 0.01, 40), M.steel, -0.6, 1.4, 0, g);
      blade.rotation.x = Math.PI / 2;
      add(new THREE.BoxGeometry(1.0, 0.9, 1.2), M.white, 0.9, 1.5, 0, g);
      add(new THREE.BoxGeometry(0.8, 0.03, 0.02), neon(MAG), 0.9, 1.8, 0.61, g);
      return (_t, dt, busy) => { if (busy) blade.rotation.y += dt * 30; };
    }
    if (k === 'assembly' || k === 'mobo' || k === 'pcline') { // SMT / assembly line: conveyor, pick-and-place gantry, the product on the belt
      add(new THREE.BoxGeometry(w, 0.8, d), M.dark, 0, 0.4, 0, g);
      add(new THREE.BoxGeometry(w, 0.04, 0.6), M.belt, 0, 0.82, 0, g);
      add(new THREE.BoxGeometry(1.4, 0.9, 1.2), M.white, -0.6, 1.25, 0, g);
      add(new THREE.BoxGeometry(1.2, 0.03, 0.02), neon(GOLD), -0.6, 1.6, 0.61, g);
      const card = makeItem(STATIONS[k].makes!);
      card.position.set(0, 0.85, 0);
      g.add(card);
      const head = add(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 12), M.steel, 1.4, 1.2, 0, g);
      add(new THREE.BoxGeometry(0.06, 0.06, 1.4), M.steel, 1.4, 1.45, 0, g);
      return (t, _dt, busy) => {
        if (!busy) return;
        card.position.x = -w / 2 + 0.3 + ((t * 0.8) % (w - 0.6));
        head.position.y = 1.15 + Math.abs(Math.sin(t * 4)) * 0.15;
      };
    }
    if (k === 'cpufab' || k === 'mcufab' || k === 'socfab') { // deposition/etch cluster tool: wafer handler robot in a vacuum hub, process chambers around it
      add(new RoundedBoxGeometry(w, 1.2, d, 3, 0.06), M.white, 0, 0.6, 0, g);
      for (const x of [-1.5, -0.5, 0.5, 1.5]) {
        add(new THREE.CylinderGeometry(0.32, 0.32, 0.5, 24), M.steel, x, 1.45, -0.3, g);
        add(new THREE.BoxGeometry(0.4, 0.03, 0.02), neon(CYAN, 1.2), x, 1.0, d / 2 + 0.01, g);
      }
      add(new THREE.BoxGeometry(w * 0.8, 0.5, 0.6), M.glass, 0, 1.45, 0.55, g);
      const arm = new THREE.Group();
      arm.position.set(0, 1.3, 0.55); g.add(arm);
      add(new THREE.BoxGeometry(0.8, 0.05, 0.12), M.steel, 0.35, 0, 0, arm);
      const w8 = makeItem('pwafer'); w8.position.set(0.75, 0.03, 0); arm.add(w8);
      return (t, _dt, busy) => { if (busy) arm.position.x = Math.sin(t * 1.5) * 1.4; };
    }
    if (k === 'robots') { // humanoid on an assembly stand, two robot arms working on it
      add(new THREE.BoxGeometry(w, 0.3, d), M.dark, 0, 0.15, 0, g);
      add(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 32), M.steel, 0, 0.33, 0, g);
      const bot = makeItem('humanoid'); bot.scale.multiplyScalar(3.2); bot.position.set(0, 0.36, 0); g.add(bot);
      const arms = [-1, 1].map(s => {
        add(new THREE.CylinderGeometry(0.16, 0.2, 0.5, 16), M.yellow, s * 1.5, 0.55, 0, g);
        const a = new THREE.Group(); a.position.set(s * 1.5, 0.8, 0); g.add(a);
        add(new THREE.BoxGeometry(0.12, 0.9, 0.12), M.yellow, 0, 0.45, 0, a);
        add(new THREE.SphereGeometry(0.07, 12, 8), neon(ACID, 1.5), 0, 0.92, 0, a);
        a.rotation.z = s * 0.7;
        return a;
      });
      return (t, _dt, busy) => { arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.7 + (busy ? Math.sin(t * 3 + i) * 0.2 : 0)); }); bot.rotation.y = busy ? t * 0.6 : 0; };
    }
    if (k === 'lab') { // training cluster racks behind researchers' desks; racks pulse while GPUs train
      const glow: THREE.MeshStandardMaterial[] = [];
      for (let i = 0; i < 6; i++) {
        const x = -2.9 + i * 1.16;
        add(new THREE.BoxGeometry(1, 2.2, 0.9), M.dark, x, 1.1, -0.6, g);
        const m = neon(MAG, 0.3); glow.push(m);
        add(new THREE.BoxGeometry(0.8, 1.8, 0.02), m, x, 1.1, -0.14, g).castShadow = false;
      }
      for (const x of [-1.8, 1.8]) {
        add(new RoundedBoxGeometry(2, 0.06, 0.7, 2, 0.02), M.desk, x, 0.76, 0.7, g);
        const mon = add(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: scrTex, toneMapped: false }), x, 1.1, 0.5, g);
        mon.castShadow = false;
      }
      return (t, _dt, busy) => { glow.forEach((m, i) => { m.emissiveIntensity = busy ? 0.45 + Math.sin(t * 4 + i) * 0.3 : 0.15; }); };
    }
    if (k === 'warehouse') { // pallet racking: boxes fill the shelves as stock comes in, a neon "online orders" strip on top
      const box = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.85 }), boxes: THREE.Mesh[] = [];
      for (const y of [0.05, 0.75, 1.45]) add(new THREE.BoxGeometry(w, 0.06, d), M.steel, 0, y, 0, g);
      for (const x of [-w / 2, 0, w / 2]) for (const z of [-d / 2, d / 2]) add(new THREE.BoxGeometry(0.07, 2.1, 0.07), neon(GOLD, 0.35), x, 1.05, z, g);
      for (const y of [1.48, 0.78, 0.08]) for (let i = 0; i < 6; i++) for (const z of [-0.35, 0.35]) { // top shelf first: the camera looks down
        const b = add(new RoundedBoxGeometry(0.55, 0.5, 0.55, 2, 0.03), box, -w / 2 + 0.45 + i * 0.66, y + 0.28, z, g);
        b.visible = false; boxes.push(b);
      }
      add(new THREE.BoxGeometry(w, 0.05, 0.05), neon(ACID), 0, 2.15, d / 2, g);
      return () => { const n = Math.ceil(boxes.length * Math.min(1, whStock(game) / whCap(game))); boxes.forEach((b, i) => { b.visible = i < n; }); };
    }
    // data centre: rack rows; installed cards light them up
    const led = document.createElement('canvas');
    led.width = 64; led.height = 128;
    const lg = led.getContext('2d')!;
    const ledTex = new THREE.CanvasTexture(led);
    ledTex.colorSpace = THREE.SRGBColorSpace;
    const racks: THREE.Mesh[] = [];
    const off = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.4, metalness: 0.6 });
    const on = new THREE.MeshStandardMaterial({ color: 0x0a0c10, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 2.2, roughness: 0.4, metalness: 0.6 });
    for (let i = 0; i < 8; i++) {
      const x = -3.1 + i * 0.88;
      add(new THREE.BoxGeometry(0.8, 2.1, 1.1), M.dark, x, 1.05, -0.4, g);
      const front = add(new THREE.PlaneGeometry(0.7, 1.9), off, x, 1.05, 0.16, g);
      front.castShadow = false;
      racks.push(front);
    }
    add(new THREE.BoxGeometry(7.2, 0.04, 0.04), neon(MAG), 0, 2.12, 0.16, g);
    let last = 0;
    return t => {
      racks.forEach((r, i) => { r.material = i < Math.ceil(game.dc / (DC_SLOTS / 8)) ? on : off; });
      if (t - last < 0.15) return;
      last = t;
      lg.fillStyle = '#050608'; lg.fillRect(0, 0, 64, 128);
      for (let i = 0; i < 96; i++) {
        const lit = Math.sin(i * 12.9 + Math.floor(t * 6 + i * 0.37) * 78.2) > 0.1;
        lg.fillStyle = lit ? (i % 7 ? '#00e5ff' : '#b6ff00') : '#0c1a1f';
        lg.fillRect(6 + (i % 4) * 14, 4 + Math.floor(i / 4) * 5.2, 8, 2);
      }
      ledTex.needsUpdate = true;
    };
  }

  /** Painted floor marking in front of a section: its name and what it does, like a factory floor stencil. */
  function floorSign(k: Key, parent: THREE.Object3D) {
    const W = 1024, H = 230, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d')!, fit = (t: string, px: number, weight: number) => { let f = px; do c.font = `${weight} ${f--}px system-ui, sans-serif`; while (c.measureText(t).width > W - 40 && f > 12); };
    c.fillStyle = 'rgba(255,255,255,0.75)'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const name = STATIONS[k].name.toUpperCase(), does = STATION_INFO[k].does;
    fit(name, 96, 800); c.fillText(name, W / 2, 66);
    c.fillStyle = 'rgba(255,255,255,0.55)'; fit(does, 62, 600); c.fillText(does, W / 2, 168);
    c.strokeStyle = 'rgba(255,200,87,0.55)'; c.lineWidth = 6; c.strokeRect(6, 6, W - 12, H - 12); // safety-yellow border
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sp = SPOTS[k], w = Math.min(Math.max(sp.size[0] + 0.6, 3.4), 6.2), h = w * H / W;
    const at = k === 'wafers' ? V(sp.size[0] / 2 + 0.4 + w / 2, 0) : V(0, sp.size[1] / 2 + (k === 'dc' ? 0.55 : 0.95) + h / 2 - 0.3);
    const m = add(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), at.x, 0.014, at.z, parent);
    m.rotation.x = -Math.PI / 2; m.castShadow = m.receiveShadow = false;
  }

  for (const k of KEYS) {
    const def = STATIONS[k], spot = SPOTS[k];
    const group = new THREE.Group();
    group.position.copy(spot.pos);
    scene.add(group);
    const pads = new THREE.Group();
    scene.add(pads);
    const body = new THREE.Group(); // rebuilt when the machine changes generation
    group.add(body);
    const anim = CELL_OF[k] ? () => {} : buildMachine(k, body);
    if (k === 'dc') body.scale.setScalar(0.6); // the data centre at the same scale as the process machines // cell stations are their process machines (built below)
    const title = label('', 'st-tag', group, 0, k === 'litho' ? 3.7 : 2.6, 0);
    const v: StationView = { group, body, title, inPiles: {}, anim, pads };
    if (spot.outPad && def.makes) {
      padMesh(ACID, spot.outPad, pads);
      padLabel(`▲ Take ${ITEMS[def.makes].name}`, ACID, spot.outPad, pads);
      v.outPile = new Pile(12);
      v.outPile.group.position.copy(spot.outPad).setY(0.03);
      pads.add(v.outPile.group);
    }
    if (spot.inPad) {
      padMesh(CYAN, spot.inPad, pads);
      padLabel(k === 'warehouse' ? '▼ Store products to sell online' : `▼ Drop ${Object.keys(def.needs).map(it => ITEMS[it as Item].name).join(' + ')}`, CYAN, spot.inPad, pads);
      Object.keys(def.needs).forEach((it, i, all) => {
        const p = new Pile(10);
        p.group.position.copy(spot.inPad!).add(V((i - (all.length - 1) / 2) * 0.55, 0)).setY(0.03);
        pads.add(p.group);
        v.inPiles[it as Item] = p;
      });
    }
    views[k] = v;
    floorSign(k, group);
  }
  // shipping dock: roller door, a truck backed up to it, and the cash pad
  const dock = new THREE.Group();
  dock.position.copy(DOCK.pos);
  dock.rotation.y = Math.PI; // door faces south, into the floor
  scene.add(dock);
  add(new THREE.BoxGeometry(5, 3, 0.3), M.black, 0, 1.5, 1.2, dock);
  add(new THREE.BoxGeometry(3.2, 2.4, 0.05), std(0x3a3f46, 0.5, 0.8), 0, 1.2, 1.03, dock);
  add(new THREE.BoxGeometry(2.2, 2.2, 3.6), M.white, 0, 1.5, 3.2, dock); // truck box
  add(new THREE.BoxGeometry(5, 0.06, 0.06), neon(GOLD, 2), 0, 2.85, 1.03, dock);
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.4, 0.05, 0.12), M.yellow, -1.5 + i, 0.03, -0.3, dock);
  padMesh(GOLD, DOCK.pad, scene);
  padLabel('$ Shipping dock: sell', GOLD, DOCK.pad, scene);
  label('SHIPPING DOCK', 'st-tag', dock, 0, 3.4, 1);
// local docks: a cash pad and a small loading bay against the side wall
for (const d of DOCKS.slice(1)) {
  padMesh(GOLD, d, scene);
  const bay = new THREE.Group(); bay.position.set(d.x < 0 ? d.x - 0.9 : d.x + 0.9, 0, d.z); scene.add(bay);
  add(new THREE.BoxGeometry(0.25, 2, 2.4), M.black, 0, 1, 0, bay);
  add(new THREE.BoxGeometry(0.06, 0.06, 2.4), neon(GOLD, 2), d.x < 0 ? 0.14 : -0.14, 1.9, 0, bay);
}

  // unlock pad for the next zone (moves as zones open)
  const unlock = new THREE.Group();
  scene.add(unlock);
  padMesh(MAG, V(0, 0), unlock);
  const unlockEl = label('', 'unlock-tag', unlock, 0, 0.3, 0);
  const unlockFill = add(new THREE.CircleGeometry(PAD_R - 0.09, 48), new THREE.MeshBasicMaterial({ color: MAG, transparent: true, opacity: 0.45 }), 0, 0.018, 0, unlock);
  unlockFill.rotation.x = -Math.PI / 2;

  // ---- every real process step, in 3D, inside its own section ----
  const hallSpots: THREE.Vector3[] = [], hallSteps: THREE.Object3D[] = [];
  // step j sits on row floor(j / per); odd rows run back the other way so the flow snakes
  const stepAt = (l: typeof PROC_LINES[number], j: number) => {
    const [, , x, z, dx, dz, rx, rz, per] = l, row = Math.floor(j / per), c = row % 2 ? per - 1 - (j % per) : j % per;
    return V(x + dx * c + rx * row, z + dz * c + rz * row);
  };
  const procQueue = [
    ...CELLS.flatMap(([k, sec, x, z], ci) => PROCESSES[sec].steps.map(([title, , key], j) => ({ sec, j, li: -1 - ci, k, key, title, n: j + 1, at: cellAt(PROCESSES[sec].steps.length, j).add(V(x, z)), head: j === 0 ? 'cell' : '' }))),
    ...PROC_LINES.flatMap((l, li) => PROCESSES[l[0]].steps.map(([title, , key], j) => ({ sec: l[0], j, li, k: l[1], key, title, n: j + 1, at: stepAt(l, j), head: j === 0 ? PROCESSES[l[0]].name : '' }))),
  ];
  // a working production line: conveyor through every machine, a robot arm at each one, products riding the belt
  interface Line { path: THREE.Vector3[]; len: number; items: THREE.Object3D[] }
  const lines: Line[] = [];
  const BELT = std(0x1b1f24, 0.4, 0.6);
  function buildLine(li: number) {
    const cell = li < 0 ? CELLS[-1 - li] : null, l = cell ? null : PROC_LINES[li];
    const sec = cell ? cell[1] : l![0], k = cell ? cell[0] : l![1], n = PROCESSES[sec].steps.length;
    const path = Array.from({ length: n }, (_, j) => cell ? cellAt(n, j).add(V(cell[2], cell[3])) : stepAt(l!, j));
    let len = 0;
    for (let j = 0; j + 1 < n; j++) {
      const a = path[j], b = path[j + 1], d = a.distanceTo(b), yaw = Math.atan2(b.x - a.x, b.z - a.z);
      len += d;
      const seg = add(new THREE.BoxGeometry(0.36, 0.07, d), BELT, (a.x + b.x) / 2, 0.035, (a.z + b.z) / 2); seg.rotation.y = yaw;
      for (const side of [-0.19, 0.19]) { const rail = add(new THREE.BoxGeometry(0.03, 0.03, d), neon(CYAN, 0.6), (a.x + b.x) / 2 + Math.cos(yaw) * side, 0.08, (a.z + b.z) / 2 - Math.sin(yaw) * side); rail.rotation.y = yaw; rail.castShadow = false; }
    }
    if (k === 'arch' || k === 'lab') { /* design and AI work happen at computers: no robot arms */ } else if (cell) { // robot arms stand in the cell's centre aisle, each serving the machines on both rows
      const per = Math.ceil(n / 2);
      for (let c = 0; c < per; c++) { const a = makeArm(cell[2] + cellAt(n, c).x, cell[3], k.length + c * 1.3); a.base.scale.setScalar(0.55); procArms.push(a); }
    } else { // exhibit lines: the arm stands behind each machine
      const along = path[1] ? path[1].clone().sub(path[0]).normalize() : V(1, 0), back = Math.abs(along.x) > 0.5 ? V(0, -0.62) : V(0.62, 0);
      path.forEach((p, j) => { const a = makeArm(p.x + back.x, p.z + back.z, li * 0.7 + j * 1.3, Math.atan2(-back.x, -back.z)); a.base.scale.setScalar(0.5); procArms.push(a); });
    }
    const it = STATIONS[k].makes ?? 'card', items: THREE.Object3D[] = [];
    for (let i = 0; i < 4; i++) { const o = makeItem(it === 'humanoid' || it === 'pc' ? 'chip' : it); scene.add(o); items.push(o); }
    lines.push({ path, len, items });
  }
  function animateLines(t: number) {
    for (const ln of lines) ln.items.forEach((o, i) => {
      let s = (t * 0.45 + i * ln.len / ln.items.length) % ln.len;
      for (let j = 0; j + 1 < ln.path.length; j++) {
        const d = ln.path[j].distanceTo(ln.path[j + 1]);
        if (s <= d) { o.position.lerpVectors(ln.path[j], ln.path[j + 1], s / d).setY(0.08); break; }
        s -= d;
      }
    });
  }
  /** Builds the next step model whose section is open (a few per frame, so loading never freezes the game). */
  const HOOD = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.08, depthWrite: false }); // clear hood glass
  function buildProcModel() {
    const i = procQueue.findIndex(h => unlocked(game, h.k));
    if (i < 0) return;
    const h = procQueue.splice(i, 1)[0], make = MODELS[h.key];
    if (!make) return;
    const part = bake(make()), obj = new THREE.Group(), small = PRODUCT_STEP.test(h.key);
    const box = new THREE.Box3().setFromObject(part), size = box.getSize(new THREE.Vector3());
    // machines fill their bay; a product (a die, a board, a PC) is shown at its own small size on a workbench
    const k = small ? Math.min(STEP_SIZE * 0.5 / Math.max(size.x, size.z, 1e-6), 0.42 / Math.max(size.y, 1e-6))
      : Math.min(STEP_SIZE / Math.max(size.x, size.z, 1e-6), 1.7 / Math.max(size.y, 1e-6));
    const c = box.getCenter(new THREE.Vector3()), top = small ? 0.62 : 0.02;
    part.scale.setScalar(k);
    part.position.set(-c.x * k, top - box.min.y * k, -c.z * k);
    obj.add(part);
    if (small) { // an enclosed automated tool: cabinet base, glass hood over the product, status light and control screen
      const W = STEP_SIZE * 0.9, D = STEP_SIZE * 0.66;
      add(new RoundedBoxGeometry(W, 0.58, D, 3, 0.04), M.white, 0, 0.29, 0, obj);
      add(new THREE.BoxGeometry(W - 0.04, 0.02, D - 0.04), M.dark, 0, 0.6, 0, obj);
      add(new THREE.BoxGeometry(W, 0.5, D), HOOD, 0, 0.86, 0, obj).castShadow = false;
      for (const x of [-1, 1]) for (const z of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.5, 0.03), M.grey, x * (W / 2 - 0.015), 0.86, z * (D / 2 - 0.015), obj);
      for (const z of [-1, 1]) add(new THREE.BoxGeometry(W, 0.03, 0.03), M.grey, 0, 1.11, z * (D / 2 - 0.015), obj); // open top frame
      for (const x of [-1, 1]) add(new THREE.BoxGeometry(0.03, 0.03, D), M.grey, x * (W / 2 - 0.015), 1.11, 0, obj);
      add(new THREE.BoxGeometry(W * 0.8, 0.025, 0.01), neon(CYAN, 1.6), 0, 0.5, D / 2 + 0.006, obj).castShadow = false;
      add(new THREE.BoxGeometry(0.03, 0.18, 0.24), M.dark, W / 2 + 0.03, 0.85, D / 2 - 0.16, obj);
      add(new THREE.BoxGeometry(0.005, 0.15, 0.21), neon(ACID, 0.9), W / 2 + 0.047, 0.85, D / 2 - 0.16, obj).castShadow = false;
    }
    obj.position.set(h.at.x, 0, h.at.z);
    obj.userData.step = [h.sec, h.j, h.k]; // a tap on it explains this process step
    scene.add(obj);
    if (h.li < 0) { // part of the station itself: tapping it opens the station, and it hides with the station
      const v = views[h.k], local = obj.position.clone().sub(v.group.position);
      obj.position.copy(local); v.body.add(obj);
    } else { hallSpots.push(h.at); hallSteps.push(obj); }
    const back = h.li < 0 && h.at.z < SPOTS[h.k].pos.z, name = h.title.replace(/\s*\(.*?\)/g, '');
    label(name, 'step-tag', h.li < 0 ? views[h.k].body : scene, h.li < 0 ? h.at.x - SPOTS[h.k].pos.x : h.at.x, 0.05, (h.li < 0 ? h.at.z - SPOTS[h.k].pos.z : h.at.z) + (back ? -0.7 : 0.7));
    if (h.head) { if (h.li >= 0) label(`▶ ${h.head}`, 'flow-tag', scene, h.at.x, 1.6, h.at.z); buildLine(h.li); }
  }

  // ---- industrial robot arms: one works at every process, a second joins at level 5 ----
  const ARM_MAT = { body: std(0xf08a1a, 0.4, 0.35), joint: std(0x2a2f36, 0.7, 0.3), grip: std(0xaab2bb, 0.9, 0.25) };
  interface Arm { base: THREE.Group; shoulder: THREE.Group; elbow: THREE.Group; phase: number; yaw: number }
  const arms: Arm[] = [], procArms: Arm[] = [];
  let armSig = '';
  function makeArm(x: number, z: number, phase: number, yaw = 0): Arm {
    const base = new THREE.Group(); base.position.set(x, 0, z); scene.add(base);
    add(new THREE.CylinderGeometry(0.22, 0.26, 0.14, 24), ARM_MAT.joint, 0, 0.07, 0, base);
    add(new THREE.CylinderGeometry(0.15, 0.18, 0.3, 20), ARM_MAT.body, 0, 0.29, 0, base);
    const shoulder = new THREE.Group(); shoulder.position.y = 0.48; base.add(shoulder);
    add(new THREE.SphereGeometry(0.12, 16, 12), ARM_MAT.joint, 0, 0, 0, shoulder);
    add(new RoundedBoxGeometry(0.13, 0.6, 0.13, 2, 0.04), ARM_MAT.body, 0, 0.3, 0, shoulder);
    const elbow = new THREE.Group(); elbow.position.y = 0.6; shoulder.add(elbow);
    add(new THREE.SphereGeometry(0.09, 16, 12), ARM_MAT.joint, 0, 0, 0, elbow);
    add(new RoundedBoxGeometry(0.1, 0.5, 0.1, 2, 0.03), ARM_MAT.body, 0, 0.25, 0, elbow);
    add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 12), ARM_MAT.joint, 0, 0.53, 0, elbow);
    for (const d of [-0.035, 0.035]) add(new THREE.BoxGeometry(0.02, 0.09, 0.04), ARM_MAT.grip, d, 0.6, 0, elbow);
    return { base, shoulder, elbow, phase, yaw };
  }
  function syncArms() {
    const want = KEYS.map(k => STATIONS[k].makes && k !== 'arch' && unlocked(game, k) ? (game.up[k] >= 4 ? 2 : 1) : 0);
    const sig = want.join();
    if (sig === armSig) return;
    armSig = sig;
    for (const a of arms.splice(0)) scene.remove(a.base);
    KEYS.forEach((k, i) => {
      const sp = SPOTS[k], east = sp.pos.x + sp.size[0] / 2 + 0.5; // at the far end of the cell, where the line turns
      for (let n = 0; n < want[i]; n++) arms.push(makeArm(east, sp.pos.z + (n ? 0.65 : -0.65), i + n * 1.7, -Math.PI / 2));
    });
  }
  function animateArms(t: number) {
    for (const a of [...arms, ...procArms]) {
      const s = Math.sin(t * 1.3 + a.phase);
      a.base.rotation.y = a.yaw + s * (a.yaw ? 0.5 : 1.1);
      a.shoulder.rotation.x = 0.35 + Math.sin(t * 2.6 + a.phase) * 0.25;
      a.elbow.rotation.x = 1.1 + Math.cos(t * 2.6 + a.phase) * 0.35;
    }
  }

  // ---- People ----
  const loader = new GLTFLoader();
  let model: GLTF | null = null;
  interface Person { root: THREE.Group; mixer: THREE.AnimationMixer; idle: THREE.AnimationAction; walk: THREE.AnimationAction; walking: boolean; pile: Pile; carry: Item[]; pose?(t: number, walking: boolean, carrying: boolean): void }
  function makePerson(look: ReturnType<typeof ceoLook>, glasses?: THREE.Object3D | null): Person | null {
    if (!model) return null;
    const rig = SkeletonUtils.clone(model.scene);
    rig.rotation.y = Math.PI; // the rig faces -z; people here face +z
    rig.scale.set(0.66, 0.8, 0.7); // smaller and leaner than the stock rig
    const root = new THREE.Group();
    root.scale.setScalar(0.74); // people at the same scale as the machines and products
    root.add(rig);
    let base: THREE.MeshStandardMaterial | undefined;
    rig.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !o.name.includes('visor')) base = (o as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial; });
    const cloth = clothingMaterial(look, base);
    rig.traverse(o => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      if (m.name.includes('visor')) { m.visible = false; return; }
      m.material = cloth.mat; m.castShadow = true; m.frustumCulled = false;
    });
    if (glasses) attachGlasses(root, glasses);
    const mixer = new THREE.AnimationMixer(rig);
    const clip = (n: string) => mixer.clipAction(THREE.AnimationClip.findByName(model!.animations, n)!);
    const idle = clip('Idle'), walk = clip('Walk');
    idle.play();
    const pile = new Pile(14);
    pile.group.position.set(0, 0.76, 0.34); // held in front of the chest
    root.add(pile.group);
    scene.add(root);
    return { root, mixer, idle, walk, walking: false, pile, carry: [] };
  }
  const setWalking = (p: Person, w: boolean) => {
    if (p.walking === w) return;
    p.walking = w;
    const [from, to] = w ? [p.idle, p.walk] : [p.walk, p.idle];
    to.reset().play();
    from.crossFadeTo(to, 0.25, false);
  };

  let player: Person | null = null;
  const playerPos = V(-5.5, 1);
  const ghost = new THREE.Group(); // stands in for the player until the model loads
  scene.add(ghost);
  const ghostPile = new Pile(14);
  ghostPile.group.position.set(0, 0.95, 0.42);
  ghost.add(ghostPile.group);

  // engineers at the architecture desks (more as the lab is upgraded)
  const engineers: Person[] = [];
  const ENGINEER_SPOTS = [V(-8.6, -2.1)];
  function syncEngineers() {
    const want = 0; // only robots on the floor
    while (model && engineers.length < want) {
      const p = makePerson(staffLook(engineers.length + 3, CYAN));
      if (!p) break;
      const s = ENGINEER_SPOTS[engineers.length];
      p.root.position.copy(s);
      p.root.rotation.y = Math.PI; // facing the monitors
      p.idle.time = Math.random() * 3;
      engineers.push(p);
    }
  }

  // hired workers: each one runs a route from a station's output to where its items go next
  interface Worker extends Person { bot?: boolean; tag?: HTMLElement; route: Key | null; dest: Key | null; trip: number; state: 'toPick' | 'picking' | 'toDrop' | 'dropping' | 'toDock' | 'selling'; target: THREE.Vector3; wait: number; timer: number }
  const workers: Worker[] = [];
  const routes = () => (['arch', 'wafers', 'litho', 'dicer', 'assembly', 'cpufab', 'mcufab', 'socfab', 'mobo', 'pcline', 'robots'] as Key[]).filter(k => unlocked(game, k));
  // IoT factory robot: a low autonomous mobile robot with a lift deck, lidar puck and status light strip
  const still = new THREE.AnimationClip('still', 1, []);
  const BOT_MAT = { body: std(0x2b3036, 0.35, 0.6), deck: std(0xaeb6bf, 0.3, 0.9), tyre: std(0x0b0c0e, 0.9, 0) };
  let botBody: THREE.Group | null = null; // merged once and shared by the whole fleet
  function buildBotBody() {
    const root = new THREE.Group();
    add(new RoundedBoxGeometry(0.8, 0.26, 0.95, 3, 0.08), BOT_MAT.body, 0, 0.2, 0, root);
    add(new THREE.BoxGeometry(0.7, 0.03, 0.85), BOT_MAT.deck, 0, 0.345, 0, root);
    add(new THREE.BoxGeometry(0.82, 0.03, 0.97), neon(CYAN, 1.6), 0, 0.12, 0, root).castShadow = false;
    add(new THREE.CylinderGeometry(0.07, 0.08, 0.08, 16), BOT_MAT.tyre, 0, 0.38, 0.38, root); // lidar
    add(new THREE.BoxGeometry(0.3, 0.05, 0.02), neon(ACID, 2), 0, 0.22, 0.48, root).castShadow = false; // front status light
    for (const [x, z] of [[-0.36, 0.3], [0.36, 0.3], [-0.36, -0.3], [0.36, -0.3]]) {
      const wh = add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16), BOT_MAT.tyre, x, 0.07, z, root);
      wh.rotation.z = Math.PI / 2;
    }
    return bake(root);
  }
  function makeBot(): Person {
    const root = new THREE.Group();
    root.scale.setScalar(0.5); // a compact factory AMR
    root.add((botBody ??= buildBotBody()).clone());
    const pile = new Pile(8);
    pile.group.position.set(0, 0.36, 0);
    root.add(pile.group);
    scene.add(root);
    const mixer = new THREE.AnimationMixer(root), idle = mixer.clipAction(still), walk = mixer.clipAction(still.clone());
    idle.play();
    return { root, mixer, idle, walk, walking: false, pile, carry: [] };
  }
  function addCarrier(p: Person, bot: boolean, i: number) {
    p.root.position.copy(DOCK.pad).add(V(i * 0.6 - 1.5, bot ? -2.4 : -1.5));
    const w: Worker = { ...p, bot, route: null, dest: null, trip: workers.length, state: 'toPick', target: V(0, 0), wait: 0, timer: 0 };
    workers.push(w);
    if (bot) return;
    const tag = document.createElement('div');
    tag.className = 'carry-tag';
    tag.textContent = bot ? 'Robot' : 'Worker';
    w.tag = tag;
    const o = new CSS2DObject(tag); o.position.set(0, bot ? 0.9 : 1.7, 0); w.root.add(o);
  }
  function syncWorkers() {
    const count = (bot: boolean) => workers.filter(w => !!w.bot === bot).length;
    while (model && count(false) < 0) { // shortcut: human haulers retired; the code stays for the worker model
      const p = makePerson(staffLook(count(false) + 11, [ACID, GOLD, MAG, CYAN][count(false) % 4]));
      if (!p) break;
      addCarrier(p, false, count(false));
    }
    while (count(true) < game.up.bots) addCarrier(makeBot(), true, count(true));
    const r = routes();
    workers.forEach((w, i) => { const nr = r[i % r.length] ?? null; if (nr !== w.route) { w.route = nr; w.state = 'toPick'; } replan(w); });
  }

  // ---- Input: floating joystick anywhere on the screen (touch or mouse drag) + WASD/arrows ----
  const keys = new Set<string>();
  addEventListener('keydown', e => {
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { keys.add(k); e.preventDefault(); }
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  const joy = { x: 0, y: 0, id: -1, ox: 0, oy: 0 };
  const joyEl = document.createElement('div');
  joyEl.className = 'joy';
  joyEl.innerHTML = '<i></i>';
  document.body.append(joyEl);
  const knob = joyEl.firstElementChild as HTMLElement;
  // mini map, shown while the joystick is held: an emoji per section, the dock, and you as an arrow pointing where you walk
  const MAP_EMOJI: Record<Key, string> = { arch: '📐', wafers: '💿', litho: '🔦', dicer: '✂️', assembly: '🎴', dc: '🗄️', cpufab: '🔲', mcufab: '🔌', socfab: '📱', mobo: '🟩', pcline: '🎮', robots: '🤖', lab: '🧪', qfab: '⚛️', xr: '🥽', net: '🔀', auto: '🚗', soft: '💾', stream: '📺', memfab: '🧠', equip: '🔭', eda: '📐', games: '🕹️', enginefab: '🔥', boosterfab: '🚀', satfab: '🛰️', launch: '📡', neuro: '⚡', bionics: '🦾', secops: '🛡️', biotech: '💊', warehouse: '📦', phonefab: '📲', laptopline: '💻', dronefab: '🚁', serverfab: '🖥️', solarfab: '☀️', batteryfab: '🔋', reactor: '☢️', robotaxi: '🚕' };
  const MAP = { x0: -12, x1: 24, z0: -9, z1: 113 }, mapAt = (x: number, z: number) => `left:${8 + (x - MAP.x0) / (MAP.x1 - MAP.x0) * 84}%;top:${4 + (z - MAP.z0) / (MAP.z1 - MAP.z0) * 92}%`; // inset so edge icons stay inside the frame
  const mapEl = document.createElement('div');
  mapEl.className = 'minimap';
  document.body.append(mapEl);
  let mapMe: HTMLElement | null = null;
  const drawMap = () => {
    mapEl.innerHTML = KEYS.map(k => `<span data-k="${k}" class="${unlocked(game, k) ? '' : 'locked'}" style="${mapAt(SPOTS[k].pos.x, SPOTS[k].pos.z)}" title="${STATIONS[k].name}">${MAP_EMOJI[k]}<i>${STATIONS[k].name[0]}</i></span>`).join('')
      + DOCKS.map((d, i) => `<span style="${mapAt(i ? d.x : DOCK.pos.x, i ? d.z : DOCK.pos.z)}">${i ? '$' : '🚚'}</span>`).join('') + `<b class="me">▲</b>`;
    mapMe = mapEl.querySelector('.me');
  };
  // PC (mouse): the map stays up and clicking a section walks you there
  const FINE = matchMedia('(pointer: fine)').matches, FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const walk = { to: null as THREE.Vector3 | null, lastD: 0, check: 0, detour: 0, side: 1, time: 0 };
  const stationSpot = (k: Key) => { const s = SPOTS[k]; return (s.inPad ?? s.outPad ?? V(s.pos.x, s.pos.z + s.size[1] / 2 + 1.2)).clone(); };
  const walkTo = (p: THREE.Vector3) => { collide(p); Object.assign(walk, { to: p, lastD: Infinity, check: 0, detour: 0, time: 0 }); };
  // tapping a section on the map teleports you beside its pad (PC: map always shown; phone: the 🗺️ button opens it)
  mapEl.addEventListener('click', e => {
    const k = (e.target as Element).closest<HTMLElement>('[data-k]')?.dataset.k as Key | undefined;
    if (!k || !unlocked(game, k)) return;
    walk.to = null; playerPos.copy(stationSpot(k)).add(V(0, 1.3)); collide(playerPos); // map stays open; the 🗺️ button closes it
  });
  const mapBtn = document.createElement('button');
  mapBtn.className = 'mapbtn'; mapBtn.textContent = '🗺️'; mapBtn.title = 'Map: tap a section to jump there';
  mapBtn.onclick = () => { const on = mapEl.classList.toggle('pin'); mapBtn.classList.toggle('on', on); if (on) drawMap(); };
  mapEl.classList.add('pin'); mapBtn.classList.add('on'); // map open from the start on every device
  if (FINE) {
    const hint = document.getElementById('hint');
    if (hint) hint.textContent = 'Click a section on the map to jump there, or click the floor to walk (or use WASD). Click a machine to learn what it does.';
  } else document.body.append(mapBtn);
  const JOY_R = 55;
  let downAt = 0;
  renderer.domElement.addEventListener('pointerdown', e => {
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; downAt = performance.now();
    renderer.domElement.setPointerCapture(e.pointerId);
    joyEl.style.left = `${e.clientX}px`; joyEl.style.top = `${e.clientY}px`;
    joyEl.classList.add('on');
    drawMap(); mapEl.classList.add('on');
  });
  renderer.domElement.addEventListener('pointermove', e => {
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy);
    if (len > JOY_R) { dx *= JOY_R / len; dy *= JOY_R / len; }
    joy.x = dx / JOY_R; joy.y = dy / JOY_R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  });
  // a quick tap (not a drag) on a machine opens its explanation
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const tapStation = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - joy.ox, e.clientY - joy.oy) > 10 || performance.now() - downAt > 400 || !hooks.onStation) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = KEYS.filter(k => unlocked(game, k)).map(k => ({ k, hit: ray.intersectObject(views[k].body, true)[0] }))
      .concat(ray.intersectObjects(hallSteps, true).slice(0, 1).map(hit => ({ k: 'dc' as Key, hit })))
      .filter(h => h.hit).sort((a, b) => a.hit!.distance - b.hit!.distance);
    // PC: clicking empty floor walks there; clicking a machine or station always opens it
    if (!hits[0]) { const to = FINE && ray.ray.intersectPlane(FLOOR, new THREE.Vector3()); if (to) walkTo(to); return; }
    // a process machine explains its step; the rest of a station opens the station
    for (let o: THREE.Object3D | null = hits[0].hit!.object; o; o = o.parent) if (o.userData.step && hooks.onProcess) { hooks.onProcess(...o.userData.step as [number, number, Key]); return; }
    hooks.onStation(hits[0].k);
  };
  const joyEnd = (e: PointerEvent) => {
    if (e.pointerId !== joy.id) return;
    if (e.type === 'pointerup') tapStation(e);
    joy.id = -1; joy.x = joy.y = 0; knob.style.transform = ''; joyEl.classList.remove('on'); mapEl.classList.remove('on');
  };
  renderer.domElement.addEventListener('pointerup', joyEnd);
  renderer.domElement.addEventListener('pointercancel', joyEnd);
  let zoom = 1;
  renderer.domElement.addEventListener('wheel', e => { zoom = THREE.MathUtils.clamp(zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.6, 1.6); }, { passive: true });

  // ---- Collision: walls and machine footprints ----
  function collide(p: THREE.Vector3) {
    const R = 0.3;
    p.x = THREE.MathUtils.clamp(p.x, BOUNDS.x0 + R, BOUNDS.x1 - R);
    p.z = THREE.MathUtils.clamp(p.z, BOUNDS.z0 + R, BOUNDS.z1 - R);
    const boxes: [THREE.Vector3, number, number][] = KEYS.filter(k => unlocked(game, k)).map(k => [SPOTS[k].pos, SPOTS[k].size[0] / 2 + R, SPOTS[k].size[1] / 2 + R]);
    for (const h of hallSpots) boxes.push([h, STEP_SIZE / 2 + R, STEP_SIZE / 2 + R]);
    for (const a of arms) boxes.push([a.base.position, 0.26 + R, 0.26 + R]);
    for (const [c, hx, hz] of boxes) {
      const dx = p.x - c.x, dz = p.z - c.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) p.x = c.x + Math.sign(dx || 1) * hx;
        else p.z = c.z + Math.sign(dz || 1) * hz;
      }
    }
  }

  // ---- Sync game → scene ----
  let shownZone = -1;
  function syncZones() {
    if (shownZone === game.zone) return;
    shownZone = game.zone;
    for (const k of KEYS) { const on = unlocked(game, k); views[k].group.visible = views[k].pads.visible = on; }
    zoneFloors.forEach((f, i) => { f.visible = i <= game.zone; });
    drawMap();
    const next = ZONES[game.zone + 1];
    unlock.visible = !!next;
    if (next) unlock.position.copy(UNLOCK_AT[game.zone + 1]);
    syncWorkers();
  }
  function syncLabels() {
    for (const k of KEYS) {
      const v = views[k], s = game.st[k], def = STATIONS[k];
      if (!unlocked(game, k)) continue;
      const stock = k === 'arch' ? `Phase ${archPhase(game) + 1}: ${ARCH_PHASES[archPhase(game)].name}` : k === 'dc' ? `${game.dc} GPUs rented out · $${fmt(dcIncome(game))}/s` : k === 'lab' ? `${game.lab} GPUs training · ${fmt(labRP(game))} research/s` : k === 'warehouse' ? `${whStock(game)}/${whCap(game)} stored for online orders` : Object.keys(def.needs).map(it => `${ITEMS[it as Item].name} ${s.inbox[it as Item] ?? 0}`).join(' · ');
      v.title.innerHTML = `<b>${k === 'litho' ? LITHO_TIERS[lithoTier(game)].name + (machines(game, k) > 1 ? ` ×${machines(game, k)}` : '') : def.name + (machines(game, k) > 1 ? ` ×${machines(game, k)}` : '')}</b> <i>Lv ${game.up[k] + 1}</i>${stock ? `<span>${stock}</span>` : ''}`;
      if (v.outPile) v.outPile.set(Array<Item>(s.out).fill(def.makes!));
      for (const [it, p] of Object.entries(v.inPiles)) p!.set(Array<Item>(s.inbox[it as Item] ?? 0).fill(it as Item));
    }
    const next = ZONES[game.zone + 1];
    if (next) {
      unlockEl.innerHTML = `<b>🔒 ${next.name}</b><span>$${fmt(next.cost - game.unlockPaid)}</span>`;
      unlockFill.scale.setScalar(Math.max(0.001, game.unlockPaid / next.cost));
    }
  }

  // what is under a spot on the floor
  type PadHit = { kind: 'take' | 'drop'; key: Key } | { kind: 'sell' } | { kind: 'unlock' } | null;
  function padAt(p: THREE.Vector3): PadHit {
    const near = (q: THREE.Vector3) => Math.hypot(p.x - q.x, p.z - q.z) < PAD_R;
    if (DOCKS.some(near)) return { kind: 'sell' };
    if (unlock.visible && near(unlock.position)) return { kind: 'unlock' };
    for (const k of KEYS) {
      if (!unlocked(game, k)) continue;
      const s = SPOTS[k];
      if (s.outPad && near(s.outPad)) return { kind: 'take', key: k };
      if (s.inPad && near(s.inPad)) return { kind: 'drop', key: k };
    }
    return null;
  }
  // one transfer per call; returns true if something moved
  function act(hit: PadHit, carry: Item[], cap: number, pos: THREE.Vector3, isPlayer: boolean): boolean {
    if (!hit) return false;
    if (hit.kind === 'take') return !!take(game, hit.key, carry, cap);
    if (hit.kind === 'drop') return !!drop(game, hit.key, carry);
    if (hit.kind === 'sell') {
      const cash = sell(game, carry);
      if (cash) { hooks.onSell(cash); }
      return cash > 0;
    }
    if (!isPlayer) return false;
    const before = game.cash;
    if (payUnlock(game, Math.max(25, ZONES[game.zone + 1].cost / 40))) { syncZones(); hooks.onUnlock(game.zone); return true; }
    return game.cash < before;
  }

  // ---- Main loop ----
  const clock = new THREE.Clock();
  let t = 0, actT = 0, labelT = 0, turn = 0;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
  /** A carrier picks the job that clears the worst bottleneck (fewest other carriers already on it). */
  const isDcBot = (w: Worker) => !!w.bot && workers.filter(o => o.bot).indexOf(w) < dcBots(game);
  function replan(w: Worker) {
    if (isDcBot(w)) { w.route = 'assembly'; return; } // data centre robot: card assembly → data centre only
    const busy: Partial<Record<Key, number>> = {};
    for (const o of workers) if (o !== w && o.route) busy[o.route] = (busy[o.route] ?? 0) + 1;
    const job = bestJob(game, busy);
    if (job && job !== w.route) { w.route = job; w.state = 'toPick'; }
    if (w.tag && w.route) w.tag.textContent = `${w.bot ? 'Robot' : 'Worker'} → ${STATIONS[w.route].name}`;
  }
  function stepWorker(w: Worker, dt: number) {
    if (!w.route) { setWalking(w, false); return; }
    const spot = SPOTS[w.route], cap = w.bot ? botCap(game) : workerCap(game);
    const item = STATIONS[w.route].makes!;
    const dest = w.dest;
    const goal = w.state === 'toPick' || w.state === 'picking' ? spot.outPad! : w.state === 'toDock' || w.state === 'selling' ? nearestDock(w.root.position) : SPOTS[dest ?? 'arch'].inPad ?? DOCK.pad;
    const to = tmp.copy(goal).sub(w.root.position).setY(0);
    const dist = to.length();
    if (dist > 0.35) {
      const step = Math.min(dist, (w.bot ? botSpeed(game) : workerSpeed(game)) * dt);
      w.root.position.addScaledVector(to.normalize(), step);
      w.root.rotation.y = Math.atan2(to.x, to.z);
      setWalking(w, true);
      return;
    }
    setWalking(w, false);
    if (w.state === 'toPick') w.state = 'picking';
    if (w.state === 'toDrop') w.state = 'dropping';
    if (w.state === 'toDock') w.state = 'selling';
    w.timer -= dt;
    if (w.timer > 0) return;
    w.timer = 0.18;
    if (w.state === 'picking') {
      const got = take(game, w.route, w.carry, cap);
      while (got && take(game, w.route, w.carry, cap)); // grab everything ready at once
      w.wait = got ? 0 : w.wait + 0.18;
      if (!w.carry.length && w.wait > Math.max(0.9, workers.length / 100)) { w.wait = 0; replan(w); return; } // a big fleet takes turns looking for work
      if (w.carry.length >= cap || (w.carry.length && w.wait > 1.5)) {
        w.dest = isDcBot(w) ? 'dc' : neediest(game, item, turn++); // stations short of this item take turns; data centre robots go only there
        w.state = w.dest ? 'toDrop' : 'toDock';
      }
    } else if (w.state === 'dropping') {
      if (!dest || !drop(game, dest, w.carry)) {
        if (!w.carry.length) w.state = 'toPick';
        else if (w.carry.some(it => ITEMS[it].price > 0) && (w.wait += 0.18) > 3) { w.wait = 0; w.state = 'toDock'; } // next station full: sell instead
      } else {
        while (drop(game, dest, w.carry)); // drop everything the station has room for at once
        if (!w.carry.length) { w.state = 'toPick'; replan(w); }
      }
    } else if (w.state === 'selling') {
      let cash = sell(game, w.carry);
      for (let c; (c = sell(game, w.carry)); ) cash += c; // sell the whole load at once
      if (cash) { hooks.onSell(cash); }
      if (!w.carry.length || !cash) { w.state = 'toPick'; w.carry.length = 0; } // unsellable leftovers are discarded
    }
  }

  function frame() {
    const dt = hooks.paused?.() ? 0 : Math.min(clock.getDelta(), 0.05); // paused: the scene still draws, nothing moves
    t += dt;
    for (let i = 0; i < 2 && procQueue.length; i++) buildProcModel();
    syncArms(); animateArms(t); animateLines(t);
    // player movement, relative to the fixed camera (screen up = north)
    let mx = joy.x, mz = joy.y;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    if (Math.hypot(mx, mz) > 0.12) walk.to = null; // any manual input cancels a click-walk
    else if (walk.to) {
      const dx = walk.to.x - playerPos.x, dz = walk.to.z - playerPos.z, d = Math.hypot(dx, dz), f = Math.min(1, d) / d;
      mx = dx * f; mz = dz * f;
      if (d < 0.15 || (walk.time += dt) > 25) walk.to = null;
      else if (walk.detour > 0) { walk.detour -= dt; [mx, mz] = [mx * 0.3 - mz * walk.side, mz * 0.3 + mx * walk.side]; } // slide around a machine in the way
      else if ((walk.check += dt) > 0.4) { if (walk.lastD - d < 0.15) { walk.detour = 0.8; walk.side *= -1; } walk.check = 0; walk.lastD = d; }
    }
    const amt = Math.min(1, Math.hypot(mx, mz));
    const body = player?.root ?? ghost;
    if (amt > 0.12) {
      playerPos.x += (mx / Math.hypot(mx, mz)) * walkSpeed(game) * amt * dt;
      playerPos.z += (mz / Math.hypot(mx, mz)) * walkSpeed(game) * amt * dt;
      collide(playerPos);
      body.rotation.y = Math.atan2(mx, mz);
    }
    body.position.copy(playerPos);
    if (mapMe && (mapEl.classList.contains('pin') || mapEl.classList.contains('on'))) { mapMe.style.cssText = `${mapAt(playerPos.x, playerPos.z)};transform:translate(-50%,-50%) rotate(${Math.PI - body.rotation.y}rad)`; }
    if (player) { setWalking(player, amt > 0.12); player.walk.timeScale = 0.6 + amt * 0.8 * (walkSpeed(game) / 3.2); }

    // standing on a pad moves every item at once; the unlock pad still fills in steps
    actT -= dt;
    if (actT <= 0) {
      const hit = padAt(playerPos), moved = act(hit, game.carry, carryCap(game), playerPos, true);
      if (moved && hit?.kind !== 'unlock') while (act(hit, game.carry, carryCap(game), playerPos, true));
      actT = moved ? 0.1 : 0.05;
      if (moved) hooks.onChange();
    }
    (player?.pile ?? ghostPile).set(game.carry);
    const seen = 26 * Math.max(1, zoom); // robots beyond the camera's view keep working but leave the scene, so a big fleet stays cheap
    let drawn = 0; // shortcut: at most 40 robots drawn at once (they queue on the same pads); instance them if crowds should show
    for (const w of workers) {
      stepWorker(w, dt);
      const near = drawn < 40 && Math.hypot(w.root.position.x - playerPos.x, w.root.position.z - playerPos.z) < seen;
      if (near !== !!w.root.parent) { if (near) scene.add(w.root); else scene.remove(w.root); }
      if (!near) continue;
      drawn++;
      w.pile.set(w.carry); w.mixer.update(dt); w.pose?.(t + w.root.id * 0.37, w.walking, w.carry.length > 0);
    }
    for (const p of [player, ...engineers]) p?.mixer.update(dt);

    for (const k of KEYS) if (unlocked(game, k)) {
      const s = game.st[k];
      views[k].anim(t, dt, s.t > 0 || k === 'dc' && game.dc > 0 || k === 'lab' && game.lab > 0);
    }
    labelT -= dt;
    if (labelT <= 0) { labelT = 0.2; syncLabels(); drawScreen(t); }

    // camera follows from behind and above
    const aspect = innerWidth / innerHeight;
    const dist = (aspect < 1 ? 1.2 : 1.15) * zoom;
    camPos.set(playerPos.x, 13 * dist, playerPos.z - 1.8 + 9 * dist); // look a little ahead so machines clear the HUD
    camera.position.lerp(camPos, 1 - Math.exp(-dt * 6));
    camLook.lerp(tmp.copy(playerPos).setY(0.5).add(V(0, -1.8)), 1 - Math.exp(-dt * 6));
    camera.lookAt(camLook);
    sun.position.set(playerPos.x - 6, 16, playerPos.z + 8);
    sun.target.position.copy(playerPos);

    composer.render();
    labels.render(scene, camera);
    requestAnimationFrame(frame);
  }

  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h); composer.setSize(w, h); labels.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();
  camera.position.set(playerPos.x, 13, playerPos.z + 9);
  camLook.copy(playerPos);
  syncZones();
 
  syncLabels();
  frame();

  Promise.all([loader.loadAsync(`${ASSET}Person.glb`), loader.loadAsync(`${ASSET}models/round_spectacles.glb`).then(g => g.scene).catch(() => null)]).then(([gltf, specs]) => {
    model = gltf;
    player = makePerson(ceoLook(2), specs);
    scene.remove(ghost);
    syncEngineers();
    syncWorkers();
  });
  loader.loadAsync(`${ASSET}models/potted_plant_04.glb`).then(g => {
    for (const [x, z] of [[-11.3, -8.3], [-11.3, 4.4], [1.6, -8.3], [22.3, -2.4], [5.6, 13.3]]) { const c = g.scene.clone(); c.position.set(x, 0, z); scene.add(c); }
  }).catch(() => {});


  // ---- Upgrade pictures: render the real model in an empty corner of the scene and keep the image ----
  const STUDIO = V(300, 300);
  const thumbCam = new THREE.PerspectiveCamera(30, 4 / 3, 0.05, 60);
  const thumbCache = new Map<string, string>();
  const bestItem = (): Item => (['card', 'chip', 'pwafer', 'mask'] as Item[]).find(it => consumer(game, it) || KEYS.some(k => unlocked(game, k) && STATIONS[k].makes === it))!;
  // research tracks: one 3D subject each (an item, or a station's machine)
  const RES_SUBJECT: Record<Track, Item | Key> = { gpu: 'card', hbm: 'chip', sw: 'arch', cpu: 'cpu', robot: 'humanoid', fab: 'pwafer', model: 'lab', quantum: 'dc', future: 'dc', mobile: 'soc', net: 'switch', auto: 'carai', space: 'booster', bio: 'drug', logistics: 'warehouse', pack: 'chip', mem: 'dram', equip: 'equip', eda: 'eda', cloud: 'dc', games: 'game', security: 'cyber', os: 'pc', apps: 'app', data: 'dc', asic: 'switch', devtools: 'eda', systems: 'pc', energy: 'solarfab', phones: 'phonefab', laptops: 'laptopline', drones: 'dronefab', servers: 'serverfab', batteries: 'batteryfab', nuclear: 'reactor', robotaxi: 'robotaxi', xr: 'xr', iot: 'mcufab', agents: 'app', streaming: 'stream' };
  // a picture for each section system: the process machine it improves (or the section's own machine)
  const SUB_PIC: Record<string, string> = {
    'arch.eda': 'synthesis', 'arch.emu': 'emulator', 'arch.ip': 'rtl', 'wafers.puller': 'czochralski', 'wafers.epi': 'epi', 'wafers.contract': 'siemens',
    'litho.source': 'litho', 'litho.overlay': 'metrology', 'litho.chem': 'sti', 'dicer.laser': 'dicing', 'dicer.kgd': 'probe', 'dicer.substrate': 'flipchip',
    'assembly.smt': 'smt', 'assembly.aoi': 'pcbBare', 'assembly.bom': 'coolerExploded', 'dc.cool': 'sxm', 'dc.net': 'rack', 'dc.store': 'hbmStack',
    'cpufab.bond': 'chiplets', 'cpufab.bin': 'cpuVariants', 'cpufab.iod': 'cpuPkg', 'mcufab.line200': 'wafer200', 'mcufab.flash': 'tempChamber', 'mcufab.depr': 'wirebond',
    'socfab.info': 'fanout', 'socfab.bin': 'socDie', 'socfab.lic': 'phoneBoard', 'mobo.reflow': 'reflow', 'mobo.ict': 'ictTester', 'mobo.pcb': 'lamination',
    'pcline.cells': 'pc4', 'pcline.burn': 'pc7', 'pcline.bulk': 'pc1', 'robots.act': 'robotMotors', 'robots.cal': 'robotTest', 'robots.chain': 'robotBattery',
    'qfab.cryo': 'dilutionFridge', 'qfab.qec': 'qCalib', 'qfab.he3': 'qPackage', 'xr.wg': 'waveguide', 'xr.led': 'microled', 'xr.frame': 'glassesAssembly',
    'lab.cluster': 'cluster', 'lab.data': 'dataPipeline', 'lab.serve': 'deploy', 'lab.team': 'evals',
  };
  function subject(u: Up | `res:${Track}` | `sub:${string}`): { obj: THREE.Object3D; done(): void } | null {
    if (u.startsWith('sub:')) {
      const id = u.slice(4), m = MODELS[SUB_PIC[id]];
      if (!m) return subject(id.split('.')[0] as Key);
      const o = m(); scene.add(o);
      return { obj: o, done: () => scene.remove(o) };
    }
    if (u.endsWith('N') && u.slice(0, -1) in STATIONS) return subject(u.slice(0, -1) as Key);
    if (u in BACKWARD) return subject(BACKWARD[u as Bw]);
    if (u.startsWith('res:')) {
      if (u === 'res:quantum') { // a dilution refrigerator "chandelier": gold plates getting colder towards the qubit chip
        const g = new THREE.Group(), gold = std(0xd4a24a, 0.25, 1);
        [0.5, 0.42, 0.34, 0.27, 0.2].forEach((r, i) => { add(new THREE.CylinderGeometry(r, r, 0.04, 40), gold, 0, 1.4 - i * 0.3, 0, g); });
        for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; add(new THREE.CylinderGeometry(0.012, 0.012, 1.2, 8), gold, Math.cos(a) * 0.17, 0.85, Math.sin(a) * 0.17, g); }
        add(new THREE.BoxGeometry(0.12, 0.02, 0.12), neon(CYAN, 2), 0, 0.12, 0, g);
        scene.add(g);
        return { obj: g, done: () => scene.remove(g) };
      }
      const what = RES_SUBJECT[u.slice(4) as Track];
      if (what in STATIONS) return subject(what as Key);
      const o = makeItem(what as Item);
      scene.add(o);
      return { obj: o, done: () => scene.remove(o) };
    }
    if (u in STATIONS) {
      const g = new THREE.Group();
      buildMachine(u as Key, g);
      scene.add(g);
      return { obj: g, done: () => scene.remove(g) };
    }
    if (u === 'carry') {
      const p = new Pile(10);
      p.set(Array<Item>(8).fill(bestItem()));
      scene.add(p.group);
      return { obj: p.group, done: () => scene.remove(p.group) };
    }
    if (u === 'bots' || u === 'botsw') {
      const b = makeBot();
      b.pile.set(Array<Item>(4).fill('chip'));
      return { obj: b.root, done: () => scene.remove(b.root) };
    }
    const p = u === 'speed' ? makePerson(ceoLook(2)) : makePerson(staffLook(11, ACID));
    if (!p) return null;
    if (u === 'speed') { p.idle.stop(); p.walk.play(); }
    if (u === 'wspeed') p.pile.set(Array<Item>(4).fill('chip'));
    if (u === 'wcarry') p.pile.set(Array<Item>(8).fill('chip'));
    p.mixer.update(0.45);
    return { obj: p.root, done: () => scene.remove(p.root) };
  }
  function thumb(u: Up | `res:${Track}` | `sub:${string}`): string {
    const key = u === 'litho' ? `litho${lithoTier(game)}` : u;
    const hit = thumbCache.get(key);
    if (hit) return hit;
    const s = subject(u);
    if (!s) return '';
    s.obj.position.copy(STUDIO);
    s.obj.rotation.y = 0;
    s.obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(s.obj), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    thumbCam.position.copy(c).add(new THREE.Vector3(0.7, 0.55, 1).normalize().multiplyScalar(size * 1.45));
    thumbCam.lookAt(c);
    const keep = renderer.getSize(new THREE.Vector2()), fog = scene.fog;
    scene.fog = null;
    renderer.setSize(160, 120, false);
    renderer.render(scene, thumbCam);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.85); // read in the same task, before the buffer clears
    renderer.setSize(keep.x, keep.y, false);
    scene.fog = fog;
    s.done();
    thumbCache.set(key, url);
    return url;
  }

  return {
    /** Call after upgrades or unlocks so workers, engineers and zones match the game. */
    sync() { shownZone = -1; syncZones(); syncEngineers(); syncWorkers(); syncLabels(); },
    thumb,
    /** What the robots are doing: robots per job (data centre robots counted apart). */
    robotJobs() { const r: Record<string, number> = {}; for (const w of workers) if (w.bot) { const j = isDcBot(w) ? 'dcbots' : w.route ?? 'idle'; r[j] = (r[j] ?? 0) + 1; } return r; },
  };
}
