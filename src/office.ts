import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { buildZones, FAB, DC, LAB } from './zones.ts';
import { clothingMaterial, ceoLook, staffLook, attachGlasses } from './avatar.ts';
import { buildChip } from './chip.ts';
import { ROLES, SEGS, SEG_KEYS, MEMS, NODES, rates, capacity, money, dateLabel, type Game, type Design, type Stats, type Role } from './sim.ts';

const ASSET = `${import.meta.env.BASE_URL}assets/`;
const CYAN = 0x00e5ff, MAGENTA = 0xff2bd6, ACID = 0xb6ff00, FOUNDER = 0xffc857;
const ENTRANCE = new THREE.Vector3(12.5, 0, 5.5);
const PLAYER_SPEED = 3; // m/s
const hexStr = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const TABLE = new THREE.Vector3(0, 0, 0);
const WALL_SCREEN = new THREE.Vector3(0, 3.6, -8.9);
const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

// 18 standing desks: 3 rows × 3 columns on each side of the holo-table
const DESKS: THREE.Vector3[] = [];
for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) for (const side of [-1, 1])
  DESKS.push(new THREE.Vector3(side * (4.2 + col * 2.4), 0, -3.5 + row * 3.4));

const VIEWS = {
  overview: [new THREE.Vector3(0, 9.5, 15.5), new THREE.Vector3(0, 0.5, 1.8)],
  chip: [new THREE.Vector3(0, 2.6, 1.7), new THREE.Vector3(0, 1.35, 0)],
  team: [new THREE.Vector3(-11.5, 4.2, 9), new THREE.Vector3(-6.5, 1.2, -0.5)],
  data: [new THREE.Vector3(0, 3.7, -1.5), new THREE.Vector3(0, 3.5, -9)],
  fab: [new THREE.Vector3(40, 7.5, 15), new THREE.Vector3(40, 1.2, 2)],
  line: [new THREE.Vector3(41, 6, 14), new THREE.Vector3(40.5, 0.9, 4.7)],
  inside: [new THREE.Vector3(43.6, 2.5, 9.6), new THREE.Vector3(43.6, 1.15, 7.75)],
  show: [new THREE.Vector3(40.6, 1.9, 10.6), new THREE.Vector3(40, 1.4, 7.7)],
  dc: [new THREE.Vector3(-40, 7, 12.5), new THREE.Vector3(-40, 1, -1.5)],
  lab: [new THREE.Vector3(0, 4.2, -28.5), new THREE.Vector3(0, 2.6, -40)],
} as const;
export type ViewName = keyof typeof VIEWS | 'me';

export type StationKey = 'node' | 'sms' | 'tensor' | 'cacheMB' | 'mem' | 'power';
const STATION_Z = 7.3;
const STATIONS: { key: StationKey; name: string; x: number; color: number }[] = [
  { key: 'node', name: 'FAB LINK · Process node', x: -10, color: CYAN },
  { key: 'sms', name: 'COMPUTE · SM array', x: -6, color: CYAN },
  { key: 'tensor', name: 'TENSOR CORES', x: -2, color: ACID },
  { key: 'cacheMB', name: 'L2 CACHE · SRAM', x: 2, color: 0x2b6cff },
  { key: 'mem', name: 'MEMORY BAY', x: 6, color: MAGENTA },
  { key: 'power', name: 'CLOCK & POWER', x: 10, color: 0xffb000 },
];
export interface OfficeHooks { onStation(key: StationKey): void; onNear(key: StationKey | null, name: string): void }

// ---- Animated monitor feeds (one canvas per kind, shared by all desks) -----
type Feed = 'arch' | 'code' | 'wave' | 'layout' | 'graph' | 'off';
const FEED_OF: Record<Role, Feed> = { architect: 'arch', rtl: 'code', verification: 'wave', physical: 'layout', research: 'graph' };
const PALETTE = ['#00e5ff', '#ff2bd6', '#b6ff00', '#8aa0b5', '#e8f6ff'];

function makeFeed(kind: Feed) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 160;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (t: number) => {
    g.fillStyle = '#02050a'; g.fillRect(0, 0, 256, 160);
    g.font = '9px monospace';
    if (kind === 'off') {
      g.fillStyle = '#1b2530'; g.fillText('— idle —', 100, 84);
    } else if (kind === 'code') {
      const top = Math.floor(t * 3);
      for (let i = 0; i < 14; i++) {
        const n = top + i, y = 10 + i * 10.5;
        g.fillStyle = '#334455'; g.fillText(String(n % 999).padStart(3, ' '), 4, y + 4);
        let x = 26 + Math.floor(hash(n) * 4) * 10;
        for (let p = 0; p < 1 + Math.floor(hash(n + 0.5) * 4); p++) {
          const w = 10 + hash(n * 3 + p) * 45;
          g.fillStyle = PALETTE[Math.floor(hash(n * 7 + p) * 5)];
          g.globalAlpha = 0.85; g.fillRect(x, y, w, 5); g.globalAlpha = 1;
          x += w + 6;
        }
      }
      if (Math.floor(t * 2) % 2) { g.fillStyle = '#00e5ff'; g.fillRect(26, 152, 6, 2); }
    } else if (kind === 'wave') {
      const names = ['clk', 'valid', 'ready', 'data', 'irq', 'ecc'];
      names.forEach((name, s) => {
        const y0 = 18 + s * 24;
        g.fillStyle = '#5b6b7b'; g.fillText(name, 4, y0 + 4);
        g.strokeStyle = PALETTE[s % 3]; g.lineWidth = 1.5; g.beginPath();
        for (let x = 36; x <= 256; x += 4) {
          const bit = s === 0 ? Math.floor((x + t * 60) / 8) % 2 : hash(Math.floor((x + t * 60) / 24) + s * 97) > 0.5 ? 1 : 0;
          const y = y0 - bit * 9;
          x === 36 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
      });
      g.fillStyle = '#b6ff00'; g.fillText(`PASS ${Math.floor(t * 37) % 10000} vectors`, 150, 154);
    } else if (kind === 'layout') {
      for (let i = 0; i < 60; i++) {
        g.fillStyle = PALETTE[i % 3]; g.globalAlpha = 0.18 + 0.25 * hash(i + Math.floor(t));
        g.fillRect(8 + hash(i) * 220, 8 + hash(i + 9) * 130, 8 + hash(i + 3) * 30, 6 + hash(i + 5) * 22);
      }
      g.globalAlpha = 0.6; g.strokeStyle = '#e8f6ff'; g.lineWidth = 0.6;
      for (let i = 0; i < 18; i++) { g.beginPath(); g.moveTo(hash(i * 2) * 256, hash(i * 5) * 160); g.lineTo(hash(i * 2) * 256, hash(i * 11) * 160); g.lineTo(hash(i * 13) * 256, hash(i * 11) * 160); g.stroke(); }
      g.globalAlpha = 1;
      const sx = (t * 50) % 256; g.fillStyle = '#ff2bd6'; g.fillRect(sx, 0, 2, 160);
    } else if (kind === 'arch') {
      const blocks: [string, number, number, number, number, string][] = [
        ['SM ARRAY', 10, 14, 110, 60, '#00e5ff'], ['L2', 140, 14, 40, 60, '#2b6cff'], ['MEM CTRL', 196, 14, 52, 60, '#ff2bd6'],
        ['NoC', 10, 90, 170, 20, '#b6ff00'], ['PCIe', 196, 90, 52, 20, '#8aa0b5'],
      ];
      for (const [name, x, y, w, h, col] of blocks) {
        g.strokeStyle = col; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
        g.fillStyle = col; g.fillText(name, x + 4, y + 12);
      }
      for (let i = 0; i < 6; i++) { // packets moving along the NoC
        const x = 12 + ((t * 60 + i * 30) % 166); g.fillStyle = '#ffffff'; g.fillRect(x, 98, 4, 4);
      }
      for (let i = 0; i < 24; i++) { g.fillStyle = hash(i + Math.floor(t * 4)) > 0.3 ? '#00e5ff' : '#0b3a44'; g.fillRect(16 + (i % 8) * 13, 32 + Math.floor(i / 8) * 13, 10, 10); }
      g.fillStyle = '#5b6b7b'; g.fillText(`util ${(70 + 25 * Math.sin(t)).toFixed(0)}%`, 10, 140);
    } else if (kind === 'graph') {
      g.strokeStyle = '#13202b'; for (let y = 20; y < 160; y += 20) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
      g.strokeStyle = '#ff2bd6'; g.lineWidth = 1.5; g.beginPath();
      for (let x = 0; x <= 256; x += 3) {
        const k = (x + t * 30) / 40, y = 30 + 100 * Math.exp(-k / 8) * (1 + 0.15 * Math.sin(k * 3)) + 6 * hash(Math.floor(x + t * 30));
        x ? g.lineTo(x, Math.min(150, y)) : g.moveTo(x, Math.min(150, y));
      }
      g.stroke();
      g.fillStyle = '#b6ff00'; g.fillText(`loss ${(0.02 + 0.01 * Math.sin(t)).toFixed(4)}`, 180, 14);
    }
    tex.needsUpdate = true;
  };
  draw(0);
  return { tex, draw, kind };
}

export function createOffice(container: HTMLElement, hooks: OfficeHooks) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 2)); // phones: trade resolution for frame rate
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  container.append(renderer.domElement);
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'labels';
  container.append(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.FogExp2(0x000000, 0.025);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.copy(VIEWS.overview[0]);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(VIEWS.overview[1]);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2.05;
  controls.minDistance = 1.5;
  controls.maxDistance = 32;

  // multisampled target: post-processing otherwise drops the canvas anti-aliasing and edges go jagged
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: mobile ? 0 : 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  const gtao = mobile ? null : new GTAOPass(scene, camera, 256, 256); // contact shadows / ambient occlusion
  if (gtao) { gtao.updateGtaoMaterial({ radius: 0.5, distanceFallOff: 1, thickness: 1 }); composer.addPass(gtao); }
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.35, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---- Lighting: HDRI reflections + dim fill + shadowed spots ------------
  const pmrem = new THREE.PMREMGenerator(renderer);
  new HDRLoader().load(`${ASSET}studio.hdr`, hdr => {
    scene.environment = pmrem.fromEquirectangular(hdr).texture;
    hdr.dispose();
  });
  scene.environmentIntensity = 0.18;
  scene.add(new THREE.HemisphereLight(0x8fb8ff, 0x050505, 0.25));
  const spot = (color: number, intensity: number, pos: THREE.Vector3, target: THREE.Vector3, shadow = true) => {
    const l = new THREE.SpotLight(color, intensity, 30, 0.85, 0.7, 1.6);
    l.position.copy(pos);
    l.target.position.copy(target);
    l.castShadow = shadow;
    l.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
    l.shadow.bias = -0.0005;
    scene.add(l, l.target);
  };
  spot(0xdfeaff, 90, new THREE.Vector3(-7, 8, 2), new THREE.Vector3(-7, 0, 0));
  spot(0xdfeaff, 90, new THREE.Vector3(7, 8, 2), new THREE.Vector3(7, 0, 0));
  spot(0xe6f4ff, 22, new THREE.Vector3(0, 7, 1), TABLE, !mobile);
  const rackGlow = new THREE.PointLight(MAGENTA, 12, 10);
  rackGlow.position.set(0, 2, -6.5);
  scene.add(rackGlow);

  // ---- Room ---------------------------------------------------------------
  const texLoader = new THREE.TextureLoader();
  const floorTex = (file: string, srgb: boolean) => {
    const t = texLoader.load(`${ASSET}${file}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(11, 9);
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // the floor extends past the walls so the camera never sees its edge
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 34), new THREE.MeshStandardMaterial({
    map: floorTex('floor_diff.jpg', true), normalMap: floorTex('floor_nor.jpg', false),
    color: 0x3a3f47, roughness: 0.32, metalness: 0.15,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const neonMat = (color: number, intensity = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, toneMapped: false });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.55, metalness: 0.4 });
  add(new THREE.BoxGeometry(26, 5, 0.2), wallMat, 0, 2.5, -9.1);
  add(new THREE.BoxGeometry(0.2, 5, 18), wallMat, -13.1, 2.5, 0);
  add(new THREE.BoxGeometry(26, 0.04, 0.04), neonMat(CYAN), 0, 0.03, -8.98);
  add(new THREE.BoxGeometry(26, 0.04, 0.04), neonMat(CYAN), 0, 4.95, -8.98);
  add(new THREE.BoxGeometry(0.04, 0.04, 18), neonMat(MAGENTA), -12.98, 0.03, 0);
  add(new THREE.BoxGeometry(0.04, 0.04, 18), neonMat(MAGENTA), -12.98, 4.95, 0);
  for (const x of [-12, -6, 6, 12]) add(new THREE.BoxGeometry(0.05, 5, 0.05), neonMat(x < 0 ? MAGENTA : CYAN, 2), x, 2.5, -8.98);
  // glass partition on the right with the entrance gap
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x88ccff, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.08, envMapIntensity: 2 });
  add(new THREE.BoxGeometry(0.05, 3, 13), glass, 13, 1.5, -2.5);
  add(new THREE.BoxGeometry(0.06, 0.04, 13), neonMat(CYAN), 13, 3, -2.5);
  add(new THREE.BoxGeometry(1.6, 0.02, 0.5), neonMat(ACID, 2), ENTRANCE.x - 0.3, 0.01, ENTRANCE.z); // entrance marker

  // ---- Holo-table with the current chip ----------------------------------
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.3, metalness: 0.9 });
  add(new THREE.CylinderGeometry(1.2, 1.45, 0.9, 64), darkMetal, TABLE.x, 0.45, TABLE.z);
  add(new THREE.TorusGeometry(1.24, 0.025, 12, 96), neonMat(CYAN), TABLE.x, 0.9, TABLE.z).rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(1.18, 1.18, 0.02, 64), new THREE.MeshStandardMaterial({ color: 0x002a33, emissive: CYAN, emissiveIntensity: 0.06, roughness: 0.1, metalness: 0.5 }), TABLE.x, 0.91, TABLE.z);
  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 4; beamCanvas.height = 128;
  const bg = beamCanvas.getContext('2d')!;
  const grad = bg.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(1, 'rgba(255,255,255,1)');
  bg.fillStyle = grad; bg.fillRect(0, 0, 4, 128);
  const beam = add(new THREE.CylinderGeometry(1.15, 1.15, 1.5, 64, 1, true), new THREE.MeshBasicMaterial({
    color: CYAN, alphaMap: new THREE.CanvasTexture(beamCanvas), transparent: true, opacity: 0.07,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
  }), TABLE.x, 1.66, TABLE.z);
  beam.castShadow = beam.receiveShadow = false;
  const scanRing = add(new THREE.TorusGeometry(1.15, 0.006, 8, 96), neonMat(CYAN, 1.2), TABLE.x, 1, TABLE.z);
  scanRing.rotation.x = Math.PI / 2;
  const chipHolder = new THREE.Group();
  chipHolder.position.set(TABLE.x, 1.35, TABLE.z);
  chipHolder.scale.setScalar(0.22);
  chipHolder.rotation.x = 0.25;
  scene.add(chipHolder);
  let chip: ReturnType<typeof buildChip> | null = null;

  // ---- Architecture stations: walk up to one (or click it) to change that part of the chip ----
  const waferTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = '#3a414c'; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#9aa7b8'; g.lineWidth = 1.5;
    for (let k = 0; k <= 512; k += 28) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 512); g.moveTo(0, k); g.lineTo(512, k); g.stroke(); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  function makeItem(key: StationKey, color: number) {
    const g = new THREE.Group();
    const glow = (c: number, i = 0.8) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i, roughness: 0.35, metalness: 0.3 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0aa, roughness: 0.25, metalness: 0.95 });
    if (key === 'node') { // silicon wafer
      add(new THREE.CylinderGeometry(0.42, 0.42, 0.012, 96), new THREE.MeshPhysicalMaterial({
        map: waferTex, color: 0xd0d8e4, metalness: 0.55, roughness: 0.18, iridescence: 1, iridescenceIOR: 1.6,
      }), 0, 0, 0, g).rotation.x = 1.1;
    } else if (key === 'sms' || key === 'tensor') { // compute cluster / tensor core blocks
      const n = key === 'sms' ? 4 : 3, s = key === 'sms' ? 0.13 : 0.16;
      add(new THREE.BoxGeometry(n * s * 1.25 + 0.06, 0.03, n * s * 1.25 + 0.06), steel, 0, -0.05, 0, g);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++)
        add(new THREE.BoxGeometry(s, key === 'sms' ? 0.05 : 0.12, s), glow(color, 0.7), (i - (n - 1) / 2) * s * 1.25, 0, (j - (n - 1) / 2) * s * 1.25, g);
    } else if (key === 'cacheMB') { // stacked SRAM banks
      for (let k = 0; k < 4; k++) add(new THREE.BoxGeometry(0.6, 0.05, 0.35), k % 2 ? steel : glow(color, 0.7), 0, k * 0.09 - 0.13, 0, g);
    } else if (key === 'mem') { // HBM stacks around a die
      for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 0.22, z = Math.sin(a) * 0.22;
        add(new THREE.BoxGeometry(0.16, 0.32, 0.16), steel, x, 0, z, g);
        add(new THREE.BoxGeometry(0.17, 0.015, 0.17), glow(color, 1.2), x, 0.12, z, g);
      }
      add(new THREE.BoxGeometry(0.2, 0.04, 0.2), glow(CYAN, 0.6), 0, -0.12, 0, g);
    } else { // clock & power: coil with a hot core
      add(new THREE.TorusKnotGeometry(0.2, 0.05, 128, 16), new THREE.MeshStandardMaterial({ color: 0xffb000, metalness: 1, roughness: 0.2 }), 0, 0, 0, g);
      add(new THREE.SphereGeometry(0.07, 24, 16), glow(0xffd166, 2), 0, 0, 0, g);
    }
    return g;
  }
  const stationGroups: THREE.Group[] = [];
  const stationLabels = new Map<StationKey, HTMLDivElement>();
  const spinners: THREE.Object3D[] = [];
  for (const st of STATIONS) {
    const g = new THREE.Group();
    g.position.set(st.x, 0, STATION_Z);
    g.userData.station = st.key;
    add(new RoundedBoxGeometry(1.0, 0.95, 1.0, 3, 0.05), darkMetal, 0, 0.475, 0, g);
    add(new THREE.BoxGeometry(1.02, 0.02, 1.02), neonMat(st.color, 0.35), 0, 0.95, 0, g);
    add(new THREE.TorusGeometry(0.8, 0.015, 8, 64), neonMat(st.color, 1.2), 0, 0.02, 0, g).rotation.x = -Math.PI / 2;
    const item = makeItem(st.key, st.color);
    item.position.y = 1.55;
    item.scale.setScalar(1.5);
    g.add(item);
    spinners.push(item);
    const div = document.createElement('div');
    div.className = 'station-tag';
    div.style.setProperty('--c', hexStr(st.color));
    div.innerHTML = `<b>${st.name}</b><span></span>`;
    const lbl = new CSS2DObject(div);
    lbl.position.set(0, 2.2, 0);
    g.add(lbl);
    stationLabels.set(st.key, div);
    scene.add(g);
    stationGroups.push(g);
  }
  function setStations(d: Design) {
    const vals: Record<StationKey, string> = {
      node: NODES[d.node].name, sms: `${d.sms} SMs`, tensor: d.tensor ? `${d.tensor} per SM` : 'none',
      cacheMB: `${d.cacheMB} MB`, mem: `${MEMS[d.mem].name} ×${d.channels}`, power: `${d.clock.toFixed(2)} GHz · ${d.powerLimit} W`,
    };
    for (const [k, div] of stationLabels) div.querySelector('span')!.textContent = vals[k];
  }

  // ---- Player movement & interaction -------------------------------------------
  const keys = new Set<string>();
  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
  let near: (typeof STATIONS)[number] | null = null, stuck = 0;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  addEventListener('keydown', e => {
    if (e.target instanceof Element && e.target.closest('input, select, textarea')) return; // typing in a form, not walking
    const k = e.key.toLowerCase();
    if (MOVE_KEYS.includes(k)) { keys.add(k); e.preventDefault(); }
    if (k === 'e' && near) hooks.onStation(near.key);
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  // touch joystick (shown on touch screens by CSS): drag the knob to walk, further = faster
  const joy = { x: 0, y: 0 };
  const joyEl = document.createElement('div');
  joyEl.className = 'joy';
  joyEl.setAttribute('aria-label', 'Move joystick');
  joyEl.innerHTML = '<i></i>';
  document.body.appendChild(joyEl);
  const knob = joyEl.firstElementChild as HTMLElement;
  let joyId: number | null = null;
  const joyMove = (e: PointerEvent) => {
    const r = joyEl.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx *= R / len; dy *= R / len; }
    joy.x = dx / R; joy.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  joyEl.addEventListener('pointerdown', e => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
  joyEl.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = (e: PointerEvent) => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  joyEl.addEventListener('pointerup', joyEnd);
  joyEl.addEventListener('pointercancel', joyEnd);
  addEventListener('blur', () => keys.clear());

  function collide(p: THREE.Vector3) {
    const R = 0.3; // body radius
    p.x = THREE.MathUtils.clamp(p.x, -12.6, 12.6);
    p.z = THREE.MathUtils.clamp(p.z, -7.4, 8.6);
    const circle = (cx: number, cz: number, r: number) => {
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d < r && d > 1e-6) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; }
    };
    circle(TABLE.x, TABLE.z, 1.45 + R);
    circle(11.5, -6, 1.5 + R); // lounge
    for (const st of STATIONS) circle(st.x, STATION_Z, 0.72 + R);
    for (let i = 0; i < deskCount; i++) {
      const d = DESKS[i], hx = 0.8 + R, hz = 0.4 + R, dx = p.x - d.x, dz = p.z - d.z;
      if (Math.abs(dx) < hx && Math.abs(dz) < hz) {
        if (hx - Math.abs(dx) < hz - Math.abs(dz)) p.x = d.x + Math.sign(dx || 1) * hx;
        else p.z = d.z + Math.sign(dz || 1) * hz;
      }
    }
  }
  function walkTo(p: THREE.Vector3) {
    const player = workers.get(0);
    if (!player) return;
    collide(p);
    player.path = [p];
    tween = null;
    setWalking(player, true);
  }
  // click / tap: a station opens it, the floor walks there; drags stay camera orbits
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let downAt: { x: number; y: number; t: number } | null = null;
  renderer.domElement.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6 || performance.now() - downAt.t > 400) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hitStation = ray.intersectObjects(stationGroups, true)[0];
    if (hitStation) {
      let o: THREE.Object3D | null = hitStation.object;
      while (o && !o.userData.station) o = o.parent;
      if (o) { walkTo(o.position.clone().setZ(STATION_Z - 1.2)); hooks.onStation(o.userData.station); }
      return;
    }
    const hit = ray.intersectObject(floor)[0];
    if (hit) walkTo(hit.point.setY(0));
  });

  // ---- Data wall ----------------------------------------------------------
  const wallCanvas = document.createElement('canvas');
  wallCanvas.width = 1280; wallCanvas.height = 400;
  const wg = wallCanvas.getContext('2d')!;
  const wallTex = new THREE.CanvasTexture(wallCanvas);
  wallTex.colorSpace = THREE.SRGBColorSpace;
  wallTex.anisotropy = 8;
  add(new THREE.BoxGeometry(9.2, 2.95, 0.08), darkMetal, WALL_SCREEN.x, WALL_SCREEN.y, -8.98);
  const wallScreen = add(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false }), WALL_SCREEN.x, WALL_SCREEN.y, -8.93);
  wallScreen.castShadow = false;
  const cashHistory: number[] = [];
  let lastQ = -1;

  // ---- Server racks (simulation cluster) ---------------------------------
  const ledCanvas = document.createElement('canvas');
  ledCanvas.width = 64; ledCanvas.height = 128;
  const lg = ledCanvas.getContext('2d')!;
  const ledTex = new THREE.CanvasTexture(ledCanvas);
  ledTex.colorSpace = THREE.SRGBColorSpace;
  const drawLeds = (t: number) => {
    lg.fillStyle = '#050608'; lg.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 96; i++) {
      const on = hash(i + Math.floor(t * 6 + i * 0.37)) > 0.55;
      lg.fillStyle = on ? (i % 7 ? '#00e5ff' : '#b6ff00') : '#0c1a1f';
      lg.fillRect(6 + (i % 4) * 14, 4 + Math.floor(i / 4) * 5.2, 8, 2);
    }
    ledTex.needsUpdate = true;
  };
  const rackFront = new THREE.MeshStandardMaterial({ color: 0x0a0c10, emissive: 0xffffff, emissiveMap: ledTex, emissiveIntensity: 2.5, roughness: 0.4, metalness: 0.6 });
  const rackGroup = new THREE.Group();
  scene.add(rackGroup);
  let rackCount = -1;
  const rackPos = (i: number) => new THREE.Vector3((i - 4) * 1.0, 0, -8.3);
  function syncRacks(n: number) {
    if (n === rackCount) return;
    rackCount = n;
    rackGroup.clear();
    for (let i = 0; i < n; i++) {
      const p = rackPos(i + (9 - n) / 2);
      add(new THREE.BoxGeometry(0.8, 2.2, 1), darkMetal, p.x, 1.1, p.z, rackGroup);
      add(new THREE.PlaneGeometry(0.7, 2.0), rackFront, p.x, 1.1, p.z + 0.51, rackGroup);
      add(new THREE.BoxGeometry(0.8, 0.03, 0.03), neonMat(MAGENTA), p.x, 2.21, p.z + 0.5, rackGroup);
    }
  }

  // ---- Desks ----------------------------------------------------------------
  const feeds = Object.fromEntries((['arch', 'code', 'wave', 'layout', 'graph', 'off'] as Feed[]).map(k => [k, makeFeed(k)])) as Record<Feed, ReturnType<typeof makeFeed>>;
  const deskTop = new RoundedBoxGeometry(1.6, 0.05, 0.8, 2, 0.02);
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.35, metalness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.3, metalness: 0.9 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.3, metalness: 0.5 });
  interface Desk { group: THREE.Group; screens: THREE.Mesh[]; strip: THREE.Mesh }
  const desks: Desk[] = [];
  const futureMarkers = new THREE.Group();
  scene.add(futureMarkers);
  for (const p of DESKS) {
    const group = new THREE.Group();
    group.position.copy(p);
    add(deskTop, deskMat, 0, 1.05, 0, group);
    for (const x of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.06, 1.03, 0.6), legMat, x, 0.52, 0, group);
    const strip = add(new THREE.BoxGeometry(1.5, 0.015, 0.015), neonMat(0x333a44, 1), 0, 1.02, 0.4, group);
    add(new THREE.BoxGeometry(0.45, 0.015, 0.15), bezelMat, 0, 1.085, 0.12, group); // keyboard
    const screens: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const mon = new THREE.Group();
      mon.position.set(side * 0.33, 1.42, -0.22);
      mon.rotation.y = -side * 0.18;
      add(new THREE.BoxGeometry(0.64, 0.4, 0.025), bezelMat, 0, 0, 0, mon);
      const screen = add(new THREE.PlaneGeometry(0.6, 0.36), new THREE.MeshBasicMaterial({ map: feeds.off.tex, toneMapped: false }), 0, 0, 0.014, mon);
      screen.castShadow = false;
      screens.push(screen);
      add(new THREE.BoxGeometry(0.04, 0.35, 0.04), legMat, 0, -0.2, -0.03, mon);
      group.add(mon);
    }
    scene.add(group);
    desks.push({ group, screens, strip });
    const marker = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.7, 1.7)), new THREE.LineBasicMaterial({ color: 0x1d4a55 }));
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(p.x, 0.01, p.z + 0.35);
    futureMarkers.add(marker);
  }

  // ---- Workers --------------------------------------------------------------
  let model: GLTF | null = null;
  let glasses: THREE.Object3D | null = null;
  let ceoSkin: ReturnType<typeof clothingMaterial> | null = null;
  interface Worker { id: number; desk: number; root: THREE.Object3D; mixer: THREE.AnimationMixer; idle: THREE.AnimationAction; walk: THREE.AnimationAction; path: THREE.Vector3[]; leaving: boolean; label: CSS2DObject; emitIn: number; color: number; walking: boolean }
  const workers = new Map<number, Worker>();
  const standSpot = (desk: number) => DESKS[desk].clone().add(new THREE.Vector3(0, 0, 0.75));
  const aislePath = (desk: number) => {
    const aisleX = DESKS[desk].x + 1.2, stand = standSpot(desk);
    return [new THREE.Vector3(aisleX, 0, ENTRANCE.z), new THREE.Vector3(aisleX, 0, stand.z), stand];
  };

  function addWorker(id: number, name: string, role: Role, desk: number, walkIn: boolean) {
    if (!model) return;
    const rig = SkeletonUtils.clone(model.scene);
    rig.rotation.y = Math.PI; // the rig faces -z; the game expects people to face +z
    const root = new THREE.Group();
    root.add(rig);
    const color = id === 0 ? FOUNDER : ROLES[role].color;
    let base: THREE.MeshStandardMaterial | undefined;
    rig.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh && !o.name.includes('visor')) base = (o as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial; });
    const cloth = clothingMaterial(id === 0 ? ceoLook(game?.ceoSkin ?? 2) : staffLook(id, color), base);
    if (id === 0) ceoSkin = cloth;
    root.traverse(o => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) {
        const m = o as THREE.SkinnedMesh;
        if (m.name.includes('visor')) { m.visible = false; return; } // glasses replace the goggles
        m.material = cloth.mat;
        m.castShadow = true;
        m.frustumCulled = false;
      }
    });
    if (id === 0 && glasses) attachGlasses(root, glasses);
    const mixer = new THREE.AnimationMixer(rig);
    const clip = (n: string) => mixer.clipAction(THREE.AnimationClip.findByName(model!.animations, n)!);
    const idle = clip('Idle'), walk = clip('Walk');
    idle.play();
    idle.time = Math.random() * 3; // desync idles
    const div = document.createElement('div');
    div.className = 'tag';
    div.style.setProperty('--c', hexStr(color));
    div.textContent = name.split(' ')[0];
    const label = new CSS2DObject(div);
    label.position.set(0, 2.05, 0);
    root.add(label);
    const w: Worker = { id, desk, root, mixer, idle, walk, path: [], leaving: false, label, emitIn: Math.random(), color, walking: false };
    if (walkIn) {
      root.position.copy(ENTRANCE);
      w.path = aislePath(desk);
      setWalking(w, true);
    } else {
      root.position.copy(standSpot(desk));
      root.rotation.y = Math.PI;
    }
    scene.add(root);
    workers.set(id, w);
  }
  function setWalking(w: Worker, walking: boolean) {
    if (w.walking === walking) return;
    w.walking = walking;
    const [from, to] = walking ? [w.idle, w.walk] : [w.walk, w.idle];
    to.reset().play();
    from.crossFadeTo(to, 0.3, false);
  }
  function removeWorker(w: Worker) {
    w.label.element.remove();
    scene.remove(w.root);
    workers.delete(w.id);
  }

  // ---- Data particles ---------------------------------------------------------
  const MAX_P = 220;
  const pMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 8, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), MAX_P);
  pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pMesh.frustumCulled = false;
  scene.add(pMesh);
  interface Particle { a: THREE.Vector3; c: THREE.Vector3; b: THREE.Vector3; t: number; speed: number; live: boolean }
  const particles: Particle[] = Array.from({ length: MAX_P }, () => ({ a: new THREE.Vector3(), c: new THREE.Vector3(), b: new THREE.Vector3(), t: 0, speed: 1, live: false }));
  const tmpColor = new THREE.Color(), hidden = new THREE.Matrix4().makeScale(0, 0, 0), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();
  for (let i = 0; i < MAX_P; i++) pMesh.setMatrixAt(i, hidden);
  function emit(from: THREE.Vector3, to: THREE.Vector3, color: number) {
    const i = particles.findIndex(p => !p.live);
    if (i < 0) return;
    const p = particles[i];
    p.a.copy(from); p.b.copy(to);
    p.c.addVectors(from, to).multiplyScalar(0.5).setY(Math.max(from.y, to.y) + 2.2);
    p.t = 0; p.speed = 0.45 + Math.random() * 0.25; p.live = true;
    pMesh.setColorAt(i, tmpColor.setHex(color).multiplyScalar(2.5));
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }

  // ---- Game state hookup -------------------------------------------------------
  const zones = buildZones({
    scene, add, neonMat, ledTex, screenTex: feeds.layout.tex,
    label: (html, color) => {
      const el = document.createElement('div');
      el.className = 'station-tag zone-tag';
      el.style.setProperty('--c', hexStr(color));
      el.innerHTML = html;
      return { obj: new CSS2DObject(el), el };
    },
  });
  // small plants on occupied desks
  let deskPlant: THREE.Object3D | null = null;
  const plantGroup = new THREE.Group();
  let plantDesks = -1;
  scene.add(plantGroup);
  let game: Game | null = null;
  let deskCount = 0;
  function sync(g: Game) {
    game = g;
    deskCount = capacity(g);
    desks.forEach((d, i) => { d.group.visible = i < deskCount; });
    futureMarkers.children.forEach((m, i) => { m.visible = i >= deskCount; });
    syncRacks(1 + 2 * g.upgrades.cluster);
    if (deskPlant && plantDesks !== deskCount) {
      plantDesks = deskCount;
      plantGroup.clear();
      for (let i = 0; i < deskCount; i++) if (i % 2 === 0) {
        const p = deskPlant.clone();
        p.position.set(DESKS[i].x + 0.62, 1.075, DESKS[i].z + 0.2);
        p.scale.setScalar(1.3);
        plantGroup.add(p);
      }
    }
    if (ceoSkin) ceoSkin.uniforms.uSkin.value.setHex(ceoLook(g.ceoSkin).skin);
    if (!model) return;
    const ids = new Set(g.staff.map(s => s.id));
    for (const w of workers.values()) if (!ids.has(w.id) && !w.leaving) {
      w.leaving = true;
      w.path = [...aislePath(w.desk).reverse().slice(1), ENTRANCE.clone()];
      setWalking(w, true);
    }
    const used = new Set([...workers.values()].filter(w => !w.leaving).map(w => w.desk));
    const firstSync = workers.size === 0;
    for (const s of g.staff) {
      if (workers.has(s.id)) continue;
      let desk = 0;
      while (used.has(desk)) desk++;
      used.add(desk);
      addWorker(s.id, s.name, s.role, desk, !firstSync);
    }
    // screens + desk strips show who sits where
    desks.forEach((d, i) => {
      const w = [...workers.values()].find(x => x.desk === i && !x.leaving);
      const s = w && g.staff.find(x => x.id === w.id);
      const feed = s && !w.path.length ? feeds[FEED_OF[s.role]] : feeds.off;
      d.screens.forEach(sc => { (sc.material as THREE.MeshBasicMaterial).map = feed.tex; });
      const mat = d.strip.material as THREE.MeshStandardMaterial;
      mat.color.setHex(w ? w.color : 0x333a44);
      mat.emissive.setHex(w ? w.color : 0x333a44);
    });
  }

  function showChip(d: Design, s: Stats) {
    if (chip) { chipHolder.remove(chip.group); chip.dispose(); }
    chip = buildChip(d, s);
    chipHolder.add(chip.group);
  }

  function drawWall(g: Game, d: Design, s: Stats) {
    zones.update(g, d);
    if (g.q !== lastQ) { cashHistory.push(g.cash); if (cashHistory.length > 24) cashHistory.shift(); lastQ = g.q; }
    const W = 1280, H = 400;
    wg.fillStyle = '#010204'; wg.fillRect(0, 0, W, H);
    wg.strokeStyle = '#00e5ff'; wg.lineWidth = 3; wg.strokeRect(6, 6, W - 12, H - 12);
    wg.font = '600 28px Bahnschrift, "Segoe UI", sans-serif';
    wg.fillStyle = '#00e5ff'; wg.fillText('SILICON OPS // LIVE', 28, 48);
    wg.fillStyle = '#8aa0b5'; wg.fillText(dateLabel(g.q), 1100, 48);

    // Panel 1: cash per quarter
    const panel = (x: number, title: string) => { wg.fillStyle = '#5b6b7b'; wg.font = '18px Bahnschrift, sans-serif'; wg.fillText(title, x, 86); };
    panel(28, 'CASH / QUARTER');
    const max = Math.max(1, ...cashHistory.map(Math.abs));
    cashHistory.forEach((c, i) => {
      const h = (Math.abs(c) / max) * 220;
      wg.fillStyle = c >= 0 ? '#b6ff00' : '#ff2bd6';
      wg.fillRect(28 + i * 15, 330 - h, 11, h);
    });
    wg.fillStyle = '#b6ff00'; wg.font = '600 34px Bahnschrift, sans-serif'; wg.fillText(money(g.cash), 28, 372);

    // Panel 2: roofline of the current design
    const x0 = 440, y0 = 330, pw = 400, ph = 230;
    panel(x0, 'ROOFLINE · TFLOPS vs FLOP/BYTE');
    const X = (i: number) => x0 + (Math.log10(i) / 3) * pw, Y = (p: number) => y0 - (Math.max(0, Math.log10(Math.max(p, 1)) / 4)) * ph;
    wg.strokeStyle = '#13202b'; wg.lineWidth = 1;
    for (let k = 0; k <= 3; k++) { wg.beginPath(); wg.moveTo(x0 + (k / 3) * pw, y0); wg.lineTo(x0 + (k / 3) * pw, y0 - ph); wg.stroke(); }
    for (const [peak, col] of [[s.fp32, '#00e5ff'], [s.tensorTF, '#b6ff00']] as const) {
      wg.strokeStyle = col; wg.lineWidth = 3; wg.beginPath();
      for (let k = 0; k <= 60; k++) { const i = 10 ** (k / 20); const p = Math.min(peak, (i * s.bandwidth) / 1000); k ? wg.lineTo(X(i), Y(p)) : wg.moveTo(X(i), Y(p)); }
      wg.stroke();
    }
    wg.font = '16px Bahnschrift, sans-serif';
    for (const k of SEG_KEYS) {
      const i = SEGS[k].intensity, p = s.work[k].perf;
      wg.fillStyle = '#ff2bd6'; wg.beginPath(); wg.arc(X(i), Y(p), 7, 0, Math.PI * 2); wg.fill();
      wg.fillText(SEGS[k].label.toUpperCase(), X(i) + 10, Y(p) - 8);
    }
    wg.fillStyle = '#5b6b7b'; wg.fillText('1', x0, y0 + 20); wg.fillText('1000', x0 + pw - 30, y0 + 20);

    // Panel 3: team output
    const x3 = 900;
    panel(x3, 'TEAM OUTPUT');
    const r = rates(g);
    const line = (y: number, label: string, value: string, col: string) => {
      wg.fillStyle = '#8aa0b5'; wg.font = '20px Bahnschrift, sans-serif'; wg.fillText(label, x3, y);
      wg.fillStyle = col; wg.font = '600 26px Bahnschrift, sans-serif'; wg.fillText(value, x3 + 190, y);
    };
    line(130, 'Engineering', `${r.ep.toFixed(0)} EP/q`, '#00e5ff');
    line(170, 'Research', `${r.rp.toFixed(0)} RP/q`, '#ff2bd6');
    line(210, 'Staff', `${g.staff.length} / ${capacity(g)} desks`, '#e8f6ff');
    line(250, 'Die', `${s.area.toFixed(0)} mm² · ${s.watts.toFixed(0)} W`, '#e8f6ff');
    if (g.project) {
      const f = Math.min(1, g.project.progress / g.project.effort);
      wg.fillStyle = '#8aa0b5'; wg.font = '20px Bahnschrift, sans-serif'; wg.fillText(`Designing ${g.project.name}`, x3, 300);
      wg.fillStyle = '#0b2a33'; wg.fillRect(x3, 315, 340, 16);
      wg.fillStyle = '#00e5ff'; wg.fillRect(x3, 315, 340 * f, 16);
    } else { wg.fillStyle = '#5b6b7b'; wg.font = '20px Bahnschrift, sans-serif'; wg.fillText('No active design project', x3, 310); }
    wallTex.needsUpdate = true;
  }

  // ---- Camera views --------------------------------------------------------------
  let tween: { from: [THREE.Vector3, THREE.Vector3]; to: readonly [THREE.Vector3, THREE.Vector3]; t: number } | null = null;
  const view = (name: ViewName) => {
    const me = workers.get(0)?.root.position;
    const to: readonly [THREE.Vector3, THREE.Vector3] = name !== 'me' ? VIEWS[name]
      : me ? [me.clone().add(new THREE.Vector3(0.9, 1.9, 2.6)), me.clone().setY(1.45)] : VIEWS.overview; // third-person close-up
    tween = { from: [camera.position.clone(), controls.target.clone()], to, t: 0 };
  };

  // ---- Frame loop -------------------------------------------------------------
  let last = performance.now(), t = 0, feedClock = 0;
  const ease = (x: number) => x * x * (3 - 2 * x);
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now; t += dt;

    const w = container.clientWidth, h = container.clientHeight;
    if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) || renderer.domElement.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h);
      composer.setSize(w, h);
      gtao?.setSize(w, h);
      bloom.resolution.set(w / 2, h / 2);
      labels.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w < h ? 70 : 45; // portrait phones need a wider lens to fit the floor
      camera.updateProjectionMatrix();
    }

    feedClock += dt;
    if (feedClock > 0.12) { // ~8 fps is plenty for screens and LEDs
      feedClock = 0;
      for (const f of Object.values(feeds)) if (f.kind !== 'off') f.draw(t);
      drawLeds(t);
    }
    chipHolder.rotation.y += dt * 0.25;
    chip?.animate(dt, t);
    scanRing.position.y = 1 + ((t * 0.4) % 1) * 1.3;

    // player (founder): keyboard movement relative to the camera
    const player = workers.get(0);
    const before = player?.root.position.clone();
    if (player) {
      let mz = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0) + joy.y;
      let mx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0) + joy.x;
      const amount = Math.min(1, Math.hypot(mx, mz));
      if (amount < 0.15) mx = mz = 0; // joystick dead zone
      if (mx || mz) {
        player.path = [];
        camera.getWorldDirection(fwd).setY(0).normalize();
        right.crossVectors(fwd, UP);
        move.set(0, 0, 0).addScaledVector(fwd, -mz).addScaledVector(right, mx).normalize();
        player.root.position.addScaledVector(move, PLAYER_SPEED * amount * dt);
        player.root.rotation.y = Math.atan2(move.x, move.z);
        setWalking(player, true);
      } else if (!player.path.length) setWalking(player, false);
    }

    // workers: walk paths, then work
    const active = !!game?.project;
    for (const wk of [...workers.values()]) {
      wk.mixer.update(dt);
      if (wk.path.length) {
        const target = wk.path[0];
        v3.subVectors(target, wk.root.position).setY(0);
        const dist = v3.length(), step = (wk === player ? PLAYER_SPEED : 1.5) * dt;
        wk.root.rotation.y = Math.atan2(v3.x, v3.z);
        if (dist <= step) {
          wk.root.position.copy(target);
          wk.path.shift();
          if (!wk.path.length) {
            if (wk.leaving) { removeWorker(wk); continue; }
            if (wk !== player) wk.root.rotation.y = Math.PI;
            setWalking(wk, false);
            if (game) sync(game);
          }
        } else wk.root.position.addScaledVector(v3.normalize(), step);
      } else if (game && !wk.leaving) {
        const s = game.staff.find(x => x.id === wk.id);
        wk.emitIn -= dt * (s ? s.skill / 4 : 1);
        if (wk.emitIn <= 0) {
          wk.emitIn = 1;
          const from = wk.root.position.clone().setY(1.6);
          const research = s?.role === 'research';
          if (active || research) emit(from, research ? WALL_SCREEN.clone().setY(2.6).setZ(-8.6) : TABLE.clone().setY(1.5), wk.color);
        }
      }
    }
    if (player && before) {
      const pos = player.root.position;
      collide(pos);
      // a tap target behind an obstacle: give up instead of walking on the spot forever
      if (player.path.length && before.distanceTo(pos) < dt * 0.5) {
        if ((stuck += dt) > 0.4) { player.path = []; setWalking(player, false); }
      } else stuck = 0;
      if (!tween) { // camera follows the founder
        v3.subVectors(pos, before);
        camera.position.add(v3);
        controls.target.add(v3);
      }
      const nowNear = STATIONS.find(st => Math.hypot(pos.x - st.x, pos.z - STATION_Z) < 1.9) ?? null;
      if (nowNear?.key !== near?.key) { near = nowNear; hooks.onNear(near ? near.key : null, near ? near.name : ''); }
    }
    for (const s of spinners) s.rotation.y += dt * 0.6;
    zones.animate(dt, t);

    if (active && rackCount > 0 && Math.random() < dt * rackCount * 1.5) {
      emit(rackPos(Math.floor(Math.random() * rackCount) + (9 - rackCount) / 2).setY(2.2), TABLE.clone().setY(1.5), MAGENTA);
    }
    particles.forEach((p, i) => {
      if (!p.live) return;
      p.t += p.speed * dt;
      if (p.t >= 1) { p.live = false; pMesh.setMatrixAt(i, hidden); return; }
      const u = 1 - p.t;
      v3.set(0, 0, 0).addScaledVector(p.a, u * u).addScaledVector(p.c, 2 * u * p.t).addScaledVector(p.b, p.t * p.t);
      pMesh.setMatrixAt(i, m4.makeTranslation(v3.x, v3.y, v3.z));
    });
    pMesh.instanceMatrix.needsUpdate = true;

    if (tween) {
      tween.t = Math.min(1, tween.t + dt / 1.2);
      const k = ease(tween.t);
      camera.position.lerpVectors(tween.from[0], tween.to[0], k);
      controls.target.lerpVectors(tween.from[1], tween.to[1], k);
      if (tween.t >= 1) tween = null;
    }
    controls.update();
    composer.render();
    labels.render(scene, camera);
  });

  // ---- Props (CC0 models from Poly Haven) and the character ------------------------------
  const loader = new GLTFLoader();
  const loadModel = (name: string) => loader.loadAsync(`${ASSET}models/${name}.glb`).then(g => {
    g.scene.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
    return g.scene;
  });
  const place = (obj: THREE.Object3D, x: number, z: number, ry = 0, s = 1, y = 0) => {
    const c = obj.clone(); c.position.set(x, y, z); c.rotation.y = ry; c.scale.setScalar(s); scene.add(c); return c;
  };
  loadModel('pachira_aquatica_01').then(m => { place(m, -12.2, -8.2, 0.4); place(m, 12.2, -8.2, 2); place(m, -12.2, 8.3, 1.2, 0.9); });
  loadModel('modern_arm_chair_01').then(m => { place(m, 10.7, -6.8, Math.PI / 2 + 0.3); place(m, 12.3, -5.2, -Math.PI / 2 - 0.2); });
  loadModel('modern_coffee_table_01').then(m => place(m, 11.5, -6, 0.2));
  loadModel('potted_plant_04').then(m => { deskPlant = m; if (game) sync(game); });
  loadModel('industrial_microscope').then(m => {
    add(new THREE.BoxGeometry(1.4, 0.9, 0.7), new THREE.MeshStandardMaterial({ color: 0xd7dade, roughness: 0.35, metalness: 0.3 }), FAB.x - 6, 0.45, FAB.z + 7.4);
    place(m, FAB.x - 6, FAB.z + 7.4, 0.6, 1.3, 0.9);
  });
  Promise.all([loader.loadAsync(`${ASSET}Person.glb`), loadModel('round_spectacles').catch(() => null)]).then(([gltf, specs]) => {
    model = gltf; glasses = specs;
    if (game) sync(game);
  });

  return { sync, showChip, drawWall, view, setStations };
}
