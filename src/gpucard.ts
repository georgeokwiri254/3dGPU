import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
/** The parts of a GPU design the card model shows. mem: 0-2 GDDR, 3+ HBM. */
export interface Design { sms: number; tensor: number; cacheMB: number; mem: number; channels: number }
const isHbm = (d: Design) => d.mem >= 3;

/**
 * A realistic graphics card built from the player's design, modelled at real size in metres (about 300 × 120 mm).
 * The card lies flat: +y is the cooler/fan side, +z the PCIe edge. Parts come in three groups so the factory can
 * show assembly stages: the bare board (always visible), `pkg` (GPU + memory) and `cooler` (heatsink, shroud, fans).
 */
export const CARD_L = 0.3, CARD_W = 0.12;
const FAN_X = [-0.094, 0, 0.094], FAN_R = 0.043;
const PKG_X = -0.025; // GPU package centre

/** flow: paths data takes (memory → die edge → L2 → SM, and PCIe → die), in the card's own coordinates. */
export interface Card { group: THREE.Group; pkg: THREE.Group; cooler: THREE.Group; flow: THREE.Vector3[][]; spin(dt: number): void }

// one seeded random stream so every card looks the same (and the PCB texture is stable)
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const lazy = <T>(f: () => T) => { let v: T | undefined; return () => (v ??= f()); };
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };

// ---- textures --------------------------------------------------------------------------------
export const pcbTex = lazy(() => {
  const [c, g] = canvas(1024, 410), r = rng(7);
  g.fillStyle = '#0e1113'; g.fillRect(0, 0, 1024, 410);
  g.lineCap = 'round';
  for (let i = 0; i < 520; i++) { // copper traces under black solder mask: orthogonal runs with 45° jogs
    let x = r() * 1024, y = r() * 410;
    g.strokeStyle = `rgba(${38 + r() * 20},${44 + r() * 18},${46 + r() * 16},0.9)`;
    g.lineWidth = 1 + r() * 2.2;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      const len = 20 + r() * 120, dir = Math.floor(r() * 4);
      x += [len, -len, 0, 0][dir]; y += [0, 0, len, -len][dir]; g.lineTo(x, y);
      const j = 6 + r() * 16; x += j * (r() < 0.5 ? 1 : -1); y += j * (r() < 0.5 ? 1 : -1); g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.7 ? '#2b302f' : '#8b7a52'; g.beginPath(); g.arc(r() * 1024, r() * 410, 1.2 + r() * 1.6, 0, 7); g.fill(); } // vias + bare pads
  g.strokeStyle = 'rgba(205,210,215,0.45)'; g.lineWidth = 1.5; // silkscreen footprints
  for (let i = 0; i < 60; i++) g.strokeRect(r() * 1000, r() * 390, 10 + r() * 30, 8 + r() * 20);
  g.fillStyle = 'rgba(215,220,225,0.7)'; g.font = '14px monospace';
  g.fillText('SE-G1 REV 1.2', 760, 395); g.fillText('PCIe 5.0 x16', 300, 395); g.fillText('VRM 16+3', 790, 30);
  return tex(c);
});

const fingerTex = lazy(() => {
  const [c, g] = canvas(512, 16);
  g.fillStyle = '#0e1113'; g.fillRect(0, 0, 512, 16);
  g.fillStyle = '#ffffff';
  for (let x = 2; x < 510; x += 6.2) if (Math.abs(x - 150) > 8) g.fillRect(x, 0, 4, 14); // key notch near pin 11
  return tex(c);
});

const dieTexCache = new Map<string, THREE.Texture>();
function dieTex(d: Design) {
  const key = `${d.sms}|${d.cacheMB}|${d.tensor > 0}|${isHbm(d)}`;
  const hit = dieTexCache.get(key);
  if (hit) return hit;
  const [c, g] = canvas(512, 512), r = rng(d.sms * 31 + d.cacheMB);
  g.fillStyle = '#121712'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#a8842c'; // I/O and memory PHY ring
  for (let i = 18; i < 494; i += 9) { g.fillRect(i, 6, 5, 8); g.fillRect(i, 498, 5, 8); g.fillRect(6, i, 8, 5); g.fillRect(498, i, 8, 5); }
  const l2h = 22 + Math.min(70, d.cacheMB * 1.2); // central L2 cache band
  const cols = Math.max(2, Math.ceil(Math.sqrt(d.sms * 1.5))), rows = Math.max(2, Math.ceil(d.sms / cols));
  const top = 26, bottom = 486, mid = (top + bottom) / 2;
  const half = Math.ceil(rows / 2), bh = (bottom - top - l2h - 8) / 2 / half, bw = (512 - 52) / cols;
  let n = 0;
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols && n < d.sms; cI++, n++) {
    const upper = rI < half, row = upper ? rI : rI - half;
    const x = 26 + cI * bw, y = upper ? top + row * bh : mid + l2h / 2 + 4 + row * bh;
    const v = 60 + r() * 30;
    g.fillStyle = `rgb(${v * 0.75},${v + 25},${v * 0.6})`; g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);   // SM
    g.fillStyle = 'rgba(15,25,15,0.55)'; g.fillRect(x + bw * 0.15, y + bh * 0.2, bw * 0.3, bh * 0.6); // register file
    if (d.tensor) { g.fillStyle = 'rgba(190,220,60,0.75)'; g.fillRect(x + bw * 0.55, y + bh * 0.25, bw * 0.3, bh * 0.5); } // tensor cores
  }
  g.fillStyle = '#4b5f44'; g.fillRect(26, mid - l2h / 2, 460, l2h);
  g.strokeStyle = 'rgba(20,30,20,0.6)';
  for (let x = 30; x < 486; x += 12) { g.beginPath(); g.moveTo(x, mid - l2h / 2); g.lineTo(x, mid + l2h / 2); g.stroke(); }
  const t = tex(c);
  dieTexCache.set(key, t);
  return t;
}

const boxTexCache = new Map<string, THREE.Texture>();
function boxTex(name: string) {
  const hit = boxTexCache.get(name);
  if (hit) return hit;
  const [c, g] = canvas(1024, 480);
  const grad = g.createLinearGradient(0, 0, 1024, 480);
  grad.addColorStop(0, '#05070a'); grad.addColorStop(1, '#10141c');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 480);
  g.strokeStyle = '#00e5ff'; g.lineWidth = 6; g.strokeRect(14, 14, 996, 452);
  g.strokeStyle = '#ff2bd6'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 380); g.lineTo(600, 380); g.lineTo(660, 466); g.stroke();
  for (const [x, rad] of [[640, 120], [880, 95]] as const) { // fans printed on the box
    g.strokeStyle = '#2a3340'; g.lineWidth = 10; g.beginPath(); g.arc(x, 210, rad, 0, 7); g.stroke();
    g.strokeStyle = '#1a212b'; g.lineWidth = 6;
    for (let a = 0; a < 9; a++) { g.beginPath(); g.arc(x, 210, rad * 0.65, a * 0.7, a * 0.7 + 0.45); g.stroke(); }
  }
  g.fillStyle = '#ff2bd6'; g.font = 'bold 34px Bahnschrift, sans-serif'; g.fillText('SILICON EMPIRE', 48, 82);
  g.fillStyle = '#ffffff'; g.font = 'bold 86px Bahnschrift, sans-serif'; g.fillText(name.toUpperCase().slice(0, 12), 44, 200);
  g.fillStyle = '#b6ff00'; g.font = '30px Bahnschrift, sans-serif'; g.fillText('GRAPHICS CARD', 48, 250);
  const t = tex(c);
  boxTexCache.set(name, t);
  return t;
}

const brandTex = lazy(() => {
  const [c, g] = canvas(512, 32);
  g.fillStyle = '#1d2026'; g.fillRect(0, 0, 512, 32);
  g.fillStyle = '#e8ecf0'; g.font = 'bold 22px Bahnschrift, sans-serif'; g.fillText('SILICON EMPIRE', 150, 24);
  return tex(c);
});

// ---- shared materials ------------------------------------------------------------------------
const std = (color: number, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const M = lazy(() => ({
  pcb: std(0xffffff, 0.42, 0.15, { map: pcbTex() }),
  pcbEdge: std(0x0c0e10, 0.5, 0.1),
  fingers: std(0xffd27a, 0.28, 1, { map: fingerTex() }),
  substrate: std(0x3f7470, 0.5, 0.15),
  silver: std(0xc9cdd3, 0.32, 1),
  interposer: std(0x23272d, 0.25, 0.7),
  hbm: std(0xb8902f, 0.3, 0.95),
  mem: std(0x34373d, 0.42, 0.35), // GDDR packages: dark grey with a satin sheen, so they read against the black PCB
  choke: std(0x8e939b, 0.45, 0.85),
  fet: std(0x141517, 0.5, 0.3),
  cap: std(0x9aa0a8, 0.3, 0.95),
  smd: std(0xffffff, 0.55, 0.2),
  copper: std(0xc0794a, 0.32, 1),
  hole: std(0x050506, 0.9, 0),
  plastic: std(0x0d0e10, 0.6, 0.1),
  fins: std(0xa7aeb7, 0.28, 1),
  shroud: std(0x2b2f36, 0.36, 0.75),
  accent: std(0x8c939d, 0.22, 1),
  blade: std(0x121417, 0.5, 0.15, { side: THREE.DoubleSide }),
  hub: std(0xdfe3e8, 0.12, 1),
  backplate: std(0x17191d, 0.38, 0.8),
  bracket: std(0xc2c6cc, 0.3, 1),
  port: std(0x050505, 0.8, 0),
  brand: new THREE.MeshStandardMaterial({ map: brandTex(), roughness: 0.4, metalness: 0.5 }),
  rgb: new THREE.MeshBasicMaterial({ color: 0xff2bd6, toneMapped: false }),
}));

// ---- shared geometries -----------------------------------------------------------------------
const G = lazy(() => {
  // fan rotor: swept blades merged into one geometry
  const blade = new THREE.Shape();
  const r0 = 0.015, r1 = FAN_R - 0.002;
  blade.moveTo(r0, -0.007);
  blade.quadraticCurveTo((r0 + r1) / 2, -0.016, r1, -0.006);
  blade.quadraticCurveTo(r1 + 0.002, 0.004, r1 - 0.003, 0.011);
  blade.quadraticCurveTo((r0 + r1) / 2, 0.008, r0, 0.007);
  const one = new THREE.ExtrudeGeometry(blade, { depth: 0.0011, bevelEnabled: false, curveSegments: 8 });
  one.rotateX(-Math.PI / 2); // into the fan plane (xz)
  one.rotateX(0.42);         // blade pitch
  const blades = mergeGeometries(Array.from({ length: 11 }, (_, i) => one.clone().rotateY((i / 11) * Math.PI * 2)));

  // shroud: chamfered outline with three fan openings, extruded upwards
  const outline = new THREE.Shape([[-0.148, -0.05], [-0.13, -0.058], [0.13, -0.058], [0.148, -0.045], [0.148, 0.045], [0.13, 0.058], [-0.13, 0.058], [-0.148, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const x of FAN_X) { const h = new THREE.Path(); h.absarc(x, 0, FAN_R + 0.001, 0, Math.PI * 2, true); outline.holes.push(h); }
  const shroud = new THREE.ExtrudeGeometry(outline, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 2, curveSegments: 40 });
  shroud.rotateX(-Math.PI / 2);

  const ring = (x: number, z: number) => new THREE.RingGeometry(0.0022, 0.0042, 20).rotateX(-Math.PI / 2).translate(x, 0, z);
  const hole = (x: number, z: number) => new THREE.CircleGeometry(0.0022, 16).rotateX(-Math.PI / 2).translate(x, 0, z);
  const spots = [[PKG_X - 0.032, -0.032], [PKG_X + 0.032, -0.032], [PKG_X - 0.032, 0.032], [PKG_X + 0.032, 0.032], [-0.14, -0.052], [0.14, -0.052], [0.14, 0.05], [-0.14, 0.05]];
  return {
    blades, shroud,
    rings: mergeGeometries(spots.map(([x, z]) => ring(x, z))),
    holes: mergeGeometries(spots.map(([x, z]) => hole(x, z))),
    fanFrame: new THREE.TorusGeometry(FAN_R + 0.0015, 0.0016, 8, 48).rotateX(Math.PI / 2),
    hub: new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 32),
    cap: new THREE.CylinderGeometry(0.011, 0.011, 0.0012, 32),
    box: new THREE.BoxGeometry(1, 1, 1),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  };
});

const SMD = lazy(() => { // tiny resistors/capacitors scattered over the board, kept clear of the big parts
  const r = rng(42), out: { x: number; z: number; w: number; d: number; c: number }[] = [];
  while (out.length < 170) {
    const x = (r() - 0.5) * 0.28, z = (r() - 0.5) * 0.105;
    if (Math.abs(x - PKG_X) < 0.062 && Math.abs(z) < 0.058) continue; // GPU + memory area
    if (x > 0.038 && Math.abs(z) < 0.04) continue;                     // VRM area
    const big = r() < 0.25;
    out.push({ x, z, w: big ? 0.0032 : 0.0016, d: big ? 0.0016 : 0.0008, c: r() < 0.55 ? 0x6e6250 : 0x141414 });
  }
  return out;
});

const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};
const boxAt = (w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], parent: THREE.Object3D, x: number, y: number, z: number) => {
  const m = mesh(G().box, mat, parent, x, y, z);
  m.scale.set(w, h, d);
  return m;
};
function instances(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, items: { pos: THREE.Vector3; scale: THREE.Vector3; color?: number }[]) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  items.forEach((it, i) => {
    im.setMatrixAt(i, m4.compose(it.pos, q, it.scale));
    if (it.color !== undefined) im.setColorAt(i, new THREE.Color(it.color));
  });
  im.castShadow = im.receiveShadow = true;
  parent.add(im);
  return im;
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildCard(d: Design): Card {
  const m = M(), g = G();
  const group = new THREE.Group(), pkg = new THREE.Group(), cooler = new THREE.Group();
  group.add(pkg, cooler);
  const T = 0.0016, top = T / 2; // PCB thickness; components sit on `top`

  // ---- bare board: PCB, edge connector, power stages, passives ----
  boxAt(CARD_L, T, CARD_W, [m.pcbEdge, m.pcbEdge, m.pcb, m.pcbEdge, m.pcbEdge, m.pcbEdge], group, 0, 0, 0);
  boxAt(0.085, T * 1.02, 0.009, [m.pcbEdge, m.pcbEdge, m.fingers, m.fingers, m.pcbEdge, m.pcbEdge], group, -0.03, 0, CARD_W / 2 + 0.0045);
  mesh(g.rings, m.copper, group, 0, top + 0.0001, 0);
  mesh(g.holes, m.hole, group, 0, top + 0.00015, 0);
  const vrm: { pos: THREE.Vector3; scale: THREE.Vector3 }[] = [], fets: typeof vrm = [], caps: typeof vrm = [];
  for (let i = 0; i < 8; i++) {
    const x = 0.046 + i * 0.0115;
    for (const z of [-0.022, 0.022]) {
      vrm.push({ pos: v(x, top + 0.0033, z), scale: v(0.009, 0.0065, 0.009) });
      fets.push({ pos: v(x, top + 0.0006, z * 1.6), scale: v(0.0055, 0.0012, 0.006) });
    }
    caps.push({ pos: v(x, top + 0.004, 0), scale: v(0.0028, 0.008, 0.0028) });
  }
  instances(g.box, m.choke, group, vrm);
  instances(g.box, m.fet, group, fets);
  instances(g.cyl, m.cap, group, caps);
  instances(g.box, m.smd, group, SMD().map(s => ({ pos: v(s.x, top + 0.0003, s.z), scale: v(s.w, 0.0006, s.d), color: s.c })));
  boxAt(0.021, 0.009, 0.0085, m.plastic, group, 0.132, top + 0.0045, -0.046); // 16-pin power connector

  // ---- GPU package + memory (placed by pick-and-place) ----
  const hbm = isHbm(d);
  // the die glows faintly from its own texture so the SM layout is always readable, as in product shots
  const dieMat = new THREE.MeshPhysicalMaterial({ map: dieTex(d), emissiveMap: dieTex(d), emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.35 });
  const sub = 0.05, py = top + 0.001;
  boxAt(sub, 0.002, sub, m.substrate, pkg, PKG_X, py, 0);
  for (const [w, dd, x, z] of [[0.044, 0.004, 0, -0.02], [0.044, 0.004, 0, 0.02], [0.004, 0.036, -0.02, 0], [0.004, 0.036, 0.02, 0]]) // stiffener frame
    boxAt(w, 0.0022, dd, m.silver, pkg, PKG_X + x, py + 0.002, z);
  const dieSide = THREE.MathUtils.clamp(0.012 + d.sms * 0.00012, 0.014, 0.026); // bigger designs, bigger die
  const mems: THREE.Vector3[] = [];
  if (hbm) {
    boxAt(0.034, 0.001, 0.03, m.interposer, pkg, PKG_X, py + 0.0015, 0);
    boxAt(dieSide * 0.8, 0.0012, dieSide, [m.interposer, m.interposer, dieMat, m.interposer, m.interposer, m.interposer], pkg, PKG_X, py + 0.0026, 0);
    const stacks = Math.min(6, Math.max(2, Math.round(d.channels / 2)));
    for (let i = 0; i < stacks; i++) {
      const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), per = Math.ceil(stacks / 2);
      boxAt(0.0055, 0.0014, 0.0075, m.hbm, pkg, PKG_X + side * (dieSide * 0.4 + 0.0045), py + 0.0027, (k - (per - 1) / 2) * 0.0085);
      mems.push(v(PKG_X + side * (dieSide * 0.4 + 0.0045), py + 0.0038, (k - (per - 1) / 2) * 0.0085));
    }
  } else {
    boxAt(dieSide, 0.0012, dieSide * 0.92, [m.interposer, m.interposer, dieMat, m.interposer, m.interposer, m.interposer], pkg, PKG_X, py + 0.0016, 0);
    const spots = [ // GDDR around three sides of the GPU, like a real board
      [PKG_X - 0.008, -0.047], [PKG_X - 0.008, 0.047], [PKG_X + 0.012, -0.047], [PKG_X + 0.012, 0.047],
      [PKG_X - 0.05, -0.012], [PKG_X - 0.05, 0.012], [PKG_X - 0.028, -0.047], [PKG_X - 0.028, 0.047],
      [PKG_X + 0.032, -0.047], [PKG_X + 0.032, 0.047], [PKG_X - 0.05, -0.034], [PKG_X - 0.05, 0.034],
    ];
    spots.slice(0, Math.min(12, d.channels)).forEach(([x, z]) => mems.push(v(x, top + 0.0016, z)));
    instances(g.box, m.mem, pkg, spots.slice(0, Math.min(12, d.channels)).map(([x, z]) => ({ pos: v(x, top + 0.0006, z), scale: v(0.014, 0.0012, 0.012) })));
  }

  // ---- data paths: memory → die edge → L2 cache band → an SM, and host PCIe → die ----
  const dieY = py + (hbm ? 0.0036 : 0.0026), D = v(PKG_X, dieY, 0), half = dieSide * 0.4;
  const flow = mems.map((p, i) => {
    const edge = v(PKG_X + THREE.MathUtils.clamp(p.x - PKG_X, -half, half), dieY, THREE.MathUtils.clamp(p.z, -half, half));
    const sm = v(PKG_X + (i % 2 ? 1 : -1) * half * 0.6, dieY, (i % 4 < 2 ? 1 : -1) * half * 0.7);
    return [p, edge, v(edge.x, dieY, 0), D, sm];
  });
  flow.push([v(-0.03, top + 0.0005, CARD_W / 2), v(PKG_X, top + 0.0005, 0.03), v(PKG_X, dieY, half), D]);

  // ---- cooler: copper base, heat pipes, fin stack, shroud, fans, backplate, bracket ----
  boxAt(0.05, 0.003, 0.05, m.copper, cooler, PKG_X, 0.0065, 0);
  for (const z of [-0.03, -0.01, 0.01, 0.03]) {
    const p = mesh(g.cyl, m.copper, cooler, 0, 0.0095, z);
    p.scale.set(0.003, 0.27, 0.003); p.rotation.z = Math.PI / 2;
  }
  const fins: { pos: THREE.Vector3; scale: THREE.Vector3 }[] = [];
  for (let x = -0.14; x <= 0.14; x += 0.0024) fins.push({ pos: v(x, 0.0205, 0), scale: v(0.0005, 0.023, CARD_W - 0.014) });
  instances(g.box, m.fins, cooler, fins);
  mesh(g.shroud, m.shroud, cooler, 0, 0.032, 0);
  for (const sx of [-1, 1]) { // brushed accent bars between the fans
    const a = boxAt(0.032, 0.0012, 0.004, m.accent, cooler, sx * 0.047, 0.0418, -0.046);
    a.rotation.y = sx * 0.6;
    const b = boxAt(0.032, 0.0012, 0.004, m.accent, cooler, sx * 0.047, 0.0418, 0.046);
    b.rotation.y = -sx * 0.6;
  }
  boxAt(0.22, 0.002, 0.0025, m.rgb, cooler, 0, 0.039, -0.0592); // RGB strip along the top edge
  const brand = mesh(new THREE.PlaneGeometry(0.14, 0.009), m.brand, cooler, 0.02, 0.034, -0.0595);
  brand.rotation.y = Math.PI;
  const rotors: THREE.Object3D[] = [];
  for (const x of FAN_X) {
    mesh(g.fanFrame, m.accent, cooler, x, 0.0405, 0);
    const rotor = new THREE.Group();
    rotor.position.set(x, 0.035, 0);
    cooler.add(rotor);
    mesh(g.blades, m.blade, rotor);
    mesh(g.hub, m.shroud, rotor, 0, 0.002, 0);
    mesh(g.cap, m.hub, rotor, 0, 0.0052, 0);
    rotors.push(rotor);
  }
  boxAt(CARD_L - 0.004, 0.0015, CARD_W - 0.004, m.backplate, cooler, 0, -0.0045, 0);
  boxAt(0.0012, 0.05, CARD_W + 0.008, m.bracket, cooler, -CARD_L / 2 - 0.0015, 0.018, 0.004); // I/O bracket
  for (let i = 0; i < 4; i++) boxAt(0.0014, 0.0055, i === 3 ? 0.014 : 0.017, m.port, cooler, -CARD_L / 2 - 0.0022, 0.012, -0.045 + i * 0.024);
  for (let i = 0; i < 6; i++) boxAt(0.0014, 0.018, 0.0035, m.port, cooler, -CARD_L / 2 - 0.0022, 0.032, -0.05 + i * 0.006); // vent slots

  return {
    group, pkg, cooler, flow,
    spin(dt: number) { rotors.forEach((r, i) => { r.rotation.y += dt * (i === 1 ? -22 : 22); }); }, // middle fan counter-rotates, like real cards
  };
}

/** Retail box for a finished card, printed with the product name (real size, metres). */
export function buildRetailBox(name: string) {
  const side = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.5, metalness: 0.2 });
  const printed = new THREE.MeshStandardMaterial({ map: boxTex(name), roughness: 0.35, metalness: 0.1 });
  const m = new THREE.Mesh(G().box, [side, side, printed, side, side, side]);
  m.scale.set(0.36, 0.075, 0.17);
  m.castShadow = m.receiveShadow = true;
  return m;
}
