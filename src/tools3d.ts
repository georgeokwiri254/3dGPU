import * as THREE from 'three';
import { makeItem, glasses } from './items.ts';
import { buildCard, buildRetailBox } from './gpucard.ts';
import { buildCpu } from './cpu.ts';
import { DESIGN } from './items.ts';

/**
 * 3D models for every real-world manufacturing step (one key per step in PROCESSES).
 * Modelled loosely in metres; the process hall scales each one to fit its spot on the line.
 */
type G = THREE.Group;
const std = (color: number, metalness = 0.3, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const glow = (color: number, i = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: i });
const clear = (color: number, opacity = 0.35) => new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity, roughness: 0.08, metalness: 0, depthWrite: false });
const M = {
  white: std(0xe6eaee, 0.2, 0.35), steel: std(0xaab2bb, 0.9, 0.25), dark: std(0x2a2f36, 0.5, 0.45), black: std(0x121417, 0.3, 0.5),
  glass: clear(0x9fd6ff, 0.25), si: std(0x6d7884, 0.7, 0.25), oxide: clear(0x9ec9ff, 0.45), nitride: std(0xd9d2b0, 0.1, 0.5),
  metalGate: std(0x50545c, 0.9, 0.3), highk: std(0xc23b8a, 0.2, 0.4), sige: std(0xe08a2c, 0.3, 0.4), sip: std(0x3fae5a, 0.3, 0.4),
  nwell: clear(0x3a7bff, 0.55), pwell: clear(0xff5ca8, 0.55), tungsten: std(0x8d939b, 0.9, 0.3), cu: std(0xc87533, 1, 0.25),
  lowk: clear(0xb6c3cf, 0.18), al: std(0xd4d8dc, 0.9, 0.3), solder: std(0xd0d4d8, 1, 0.2), gold: std(0xd4a640, 1, 0.25),
  pcb: std(0x1d5a33, 0.1, 0.6), pcbBlack: std(0x15181c, 0.1, 0.6), sub: std(0x1f4d36, 0.1, 0.55), graphite: std(0x26282b, 0.2, 0.8),
  quartz: std(0xf2f4f5, 0, 0.6), hot: glow(0xff7a1a, 2.2), cyan: glow(0x00e5ff), mag: glow(0xff2bd6), acid: glow(0xb6ff00),
  yellow: std(0xf2c230, 0.4, 0.3), hbm: std(0xb8902f, 0.4, 0.5), plastic: std(0x22262b, 0.1, 0.6), ingot: std(0x9aa3ad, 0.95, 0.15),
  blue: std(0x2d6cdf, 0.3, 0.4), red: std(0xd23b3b, 0.3, 0.4), pad: std(0x3a3d42, 0.1, 0.9), amber: clear(0xffb000, 0.5),
};
const box = (g: G, w: number, h: number, d: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); g.add(o); return o;
};
const cyl = (g: G, r: number, h: number, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, seg = 28, r2 = r) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, seg), m); o.position.set(x, y + h / 2, z); g.add(o); return o;
};
const ball = (g: G, r: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), m); o.position.set(x, y, z); g.add(o); return o; };
const tex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const texMat = (t: THREE.Texture, emissive = 0) => new THREE.MeshStandardMaterial({ map: t, emissiveMap: emissive ? t : null, emissive: emissive ? 0xffffff : 0, emissiveIntensity: emissive, roughness: 0.4, metalness: 0.1 });
/** A flat panel showing a canvas drawing (screens, dies, boards), facing up or forward. */
const panel = (g: G, w: number, d: number, t: THREE.Texture, x = 0, y = 0, z = 0, upright = false, emissive = 0) => {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, d), texMat(t, emissive));
  if (!upright) o.rotation.x = -Math.PI / 2;
  o.position.set(x, y, z); g.add(o); return o;
};
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---- shared textures ----
const codeTex = tex(256, 160, c => {
  c.fillStyle = '#0b1016'; c.fillRect(0, 0, 256, 160); c.font = '9px monospace';
  const lines = ['module sm_core(', '  input clk, rst,', '  output [127:0] d);', 'always @(posedge clk)', '  if (rst) acc <= 0;', '  else acc <= acc + w*x;', 'warp_sched u0(.clk(clk));', 'tensor_core #(.N(4)) tc0;', 'l2_slice #(.MB(50)) l2;', 'endmodule'];
  lines.forEach((l, i) => { c.fillStyle = ['#7fdbff', '#b6ff00', '#ffffff', '#ff8ad8'][i % 4]; c.fillText(l, 8, 14 + i * 14); });
});
const dieTex = (kind: 'gpu' | 'cpu' | 'soc' | 'mcu' | 'gates' | 'route' | 'heat') => tex(256, 256, c => {
  seed = 7;
  c.fillStyle = '#141a14'; c.fillRect(0, 0, 256, 256);
  if (kind === 'gpu') {
    for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) { c.fillStyle = `hsl(${90 + rnd() * 30},40%,${30 + rnd() * 12}%)`; c.fillRect(10 + i * 20, 8 + j * 25 + (j > 4 ? 14 : 0), 17, 21); }
    c.fillStyle = '#4b5f44'; c.fillRect(10, 128 - 7, 236, 14);
  } else if (kind === 'cpu') {
    for (let i = 0; i < 8; i++) { const x = i < 4 ? 10 : 160, y = 10 + (i % 4) * 60; c.fillStyle = '#3d5a6b'; c.fillRect(x, y, 86, 54); c.fillStyle = '#6b8a3d'; c.fillRect(x + 6, y + 6, 30, 30); c.fillStyle = '#5b4a7a'; c.fillRect(x + 6, y + 40, 74, 10); }
    c.fillStyle = '#2f4f4f'; c.fillRect(100, 10, 56, 236);
  } else if (kind === 'soc' || kind === 'mcu') {
    const blocks: [string, string, number, number, number, number][] = kind === 'soc'
      ? [['CPU', '#3d5a6b', 10, 10, 110, 90], ['GPU', '#6b8a3d', 130, 10, 116, 120], ['NPU', '#8a3d6b', 10, 110, 110, 70], ['ISP', '#8a6b3d', 130, 140, 116, 50], ['5G modem', '#3d6b8a', 10, 190, 236, 56]]
      : [['CPU', '#3d5a6b', 10, 10, 90, 90], ['Flash', '#5b4a7a', 110, 10, 136, 140], ['SRAM', '#2f4f4f', 10, 110, 90, 40], ['ADC · timers · UART · CAN', '#6b8a3d', 10, 160, 236, 86]];
    for (const [n, col, x, y, w, h] of blocks) { c.fillStyle = col; c.fillRect(x, y, w, h); c.fillStyle = '#fff'; c.font = 'bold 14px sans-serif'; c.fillText(n, x + 6, y + 20); }
  } else if (kind === 'gates') {
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) { c.fillStyle = rnd() < 0.7 ? '#3d6b5a' : '#5a3d6b'; c.fillRect(i * 6.4 + 1, j * 6.4 + 1, 4.4, 4.4); }
  } else if (kind === 'route') {
    for (let i = 0; i < 300; i++) { c.strokeStyle = ['#ff5c5c', '#5cff8a', '#5cb8ff', '#ffd25c'][i % 4]; c.lineWidth = 1; c.beginPath(); const x = rnd() * 256, y = rnd() * 256; c.moveTo(x, y); c.lineTo(i % 2 ? x + rnd() * 80 : x, i % 2 ? y : y + rnd() * 80); c.stroke(); }
  } else {
    const gr = c.createRadialGradient(150, 110, 10, 128, 128, 170); gr.addColorStop(0, '#ff2a00'); gr.addColorStop(0.35, '#ffd000'); gr.addColorStop(0.7, '#20c060'); gr.addColorStop(1, '#1040ff');
    c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
  }
});
const waferTex = (pitch: number, hue: number) => tex(256, 256, c => {
  c.fillStyle = '#5a6472'; c.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += pitch) for (let y = 0; y < 256; y += pitch) {
    if (Math.hypot(x + pitch / 2 - 128, y + pitch / 2 - 128) > 120) continue;
    c.fillStyle = `hsl(${hue + ((x + y) % 40)},45%,45%)`; c.fillRect(x + 0.6, y + 0.6, pitch - 1.2, pitch - 1.2);
  }
});
const T = { gpu: dieTex('gpu'), cpu: dieTex('cpu'), soc: dieTex('soc'), mcu: dieTex('mcu'), gates: dieTex('gates'), route: dieTex('route'), heat: dieTex('heat'),
  wafer: waferTex(16, 190), dram: waferTex(10, 30), tiny: waferTex(4, 120), bare: waferTex(400, 0) };
const screenTex = (draw: (c: CanvasRenderingContext2D) => void) => tex(256, 160, c => { c.fillStyle = '#05080c'; c.fillRect(0, 0, 256, 160); draw(c); });

const wafer = (g: G, t: THREE.Texture = T.wafer, r = 0.15, x = 0, y = 0, z = 0) => {
  cyl(g, r, 0.004, [M.si, texMat(t), M.si], x, y, z, 48);
};
const die = (g: G, w: number, d: number, t: THREE.Texture, x = 0, y = 0, z = 0, h = 0.02) => box(g, w, h, d, [M.si, M.si, texMat(t, 0.25), M.si, M.si, M.si], x, y, z);
const cabinet = (g: G, w: number, h: number, d: number, x = 0, z = 0, m: THREE.Material = M.white) => {
  box(g, w, h, d, m, x, 0, z); box(g, w * 0.8, 0.03, 0.01, M.cyan, x, h * 0.85, z + d / 2 + 0.005); return h;
};
const monitor = (g: G, t: THREE.Texture, x = 0, y = 0.75, z = 0, w = 0.6) => {
  box(g, w, w * 0.6, 0.03, M.black, x, y, z); panel(g, w * 0.94, w * 0.54, t, x, y + w * 0.3, z + 0.017, true, 0.8); box(g, 0.04, y, 0.04, M.steel, x, 0, z - 0.04);
};
const desk = (g: G, x: number, z: number, t: THREE.Texture) => {
  box(g, 1.4, 0.05, 0.7, M.dark, x, 0.72, z); for (const dx of [-0.65, 0.65]) box(g, 0.05, 0.72, 0.6, M.steel, x + dx, 0, z);
  monitor(g, t, x - 0.32, 0.77, z - 0.2, 0.55); monitor(g, t, x + 0.32, 0.77, z - 0.2, 0.55);
  box(g, 0.45, 0.04, 0.45, M.plastic, x, 0.45, z + 0.55); box(g, 0.45, 0.5, 0.05, M.plastic, x, 0.47, z + 0.78);
};
const rack = (g: G, x: number, z: number, h = 2, led = M.cyan) => {
  box(g, 0.6, h, 1, M.black, x, 0, z);
  for (let i = 0; i < Math.floor(h / 0.12) - 1; i++) box(g, 0.5, 0.02, 0.01, i % 5 ? led : M.acid, x, 0.1 + i * 0.12, z + 0.505);
};
const tray = (g: G, x: number, z: number, chipM: THREE.Material, tag: THREE.Material) => {
  box(g, 0.32, 0.02, 0.14, M.black, x, 0, z);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) box(g, 0.028, 0.008, 0.028, chipM, x - 0.14 + i * 0.04, 0.02, z - 0.04 + j * 0.04);
  box(g, 0.06, 0.003, 0.03, tag, x + 0.13, 0.02, z + 0.06);
};
const probeStation = (g: G, t: THREE.Texture) => {
  cabinet(g, 1.2, 0.9, 1); wafer(g, t, 0.15, 0, 0.9, 0);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 40), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(0, 0.97, 0); g.add(ring);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; box(g, 0.006, 0.006, 0.12, M.steel, Math.cos(a) * 0.13, 0.95, Math.sin(a) * 0.13).rotation.y = -a + Math.PI / 2; }
  box(g, 0.9, 0.35, 0.8, M.dark, 0.5, 1.15, 0); box(g, 0.6, 0.02, 0.01, M.cyan, 0.5, 1.3, 0.405); // test head swung over
};
const pickPlace = (g: G, item: THREE.Object3D) => {
  cabinet(g, 1.6, 0.9, 1.2); box(g, 1.5, 0.6, 1.1, M.glass, 0, 0.9, 0);
  box(g, 1.4, 0.06, 0.08, M.steel, 0, 1.35, 0); box(g, 0.12, 0.3, 0.12, M.dark, 0.2, 1.1, 0);
  for (let i = 0; i < 4; i++) cyl(g, 0.012, 0.15, M.steel, 0.15 + i * 0.035, 0.97, 0);
  item.position.set(-0.2, 0.92, 0); g.add(item);
  for (let i = 0; i < 6; i++) cyl(g, 0.12, 0.06, M.black, -0.6 + i * 0.22, 0.9, 0.62, 20).rotation.x = Math.PI / 2; // component reels on feeders
};

// ---- the transistor, built layer by layer (cross-section of a FinFET) ----
function xsec(stage: number) {
  const g = new THREE.Group(), fins = [-0.9, -0.3, 0.3, 0.9];
  box(g, 2.4, 0.5, 1.4, M.si);                                                    // silicon substrate
  if (stage >= 1) for (const x of [-1.2, -0.6, 0, 0.6, 1.2]) box(g, 0.32, stage >= 3 ? 0.22 : 0.2, 1.4, M.oxide, x, stage >= 3 ? 0.5 : 0.3); // STI oxide
  if (stage >= 2) { box(g, 1.18, 0.28, 1.38, M.nwell, -0.6, 0.18); box(g, 1.18, 0.28, 1.38, M.pwell, 0.6, 0.18); } // wells: n left (pMOS), p right (nMOS)
  if (stage >= 3) for (const x of fins) box(g, 0.1, 0.5, 1.4, M.si, x, 0.5);      // fins rising out of the oxide
  if (stage >= 4) {                                                                // gate stack across the fins + spacers
    box(g, 2.3, 0.04, 0.32, M.highk, 0, 0.72); box(g, 2.3, 0.45, 0.28, M.metalGate, 0, 0.76);
    for (const z of [-0.2, 0.2]) box(g, 2.3, 0.49, 0.07, M.nitride, 0, 0.72, z);
  }
  if (stage >= 5) for (const x of fins) for (const z of [-0.45, 0.45]) {           // source/drain epitaxy (diamond shapes)
    const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.14), x < 0 ? M.sige : M.sip); e.scale.set(1, 1.2, 1.6); e.position.set(x, 0.92, z); g.add(e);
  }
  if (stage >= 6) {                                                                // contacts in interlayer oxide
    box(g, 2.4, 0.45, 1.4, M.lowk, 0, 0.72);
    for (const x of [-0.6, 0.6]) for (const z of [-0.45, 0.45]) cyl(g, 0.06, 0.32, M.tungsten, x, 0.92, z, 12);
    cyl(g, 0.06, 0.2, M.tungsten, 0, 1.0, 0, 12);
  }
  if (stage >= 7) for (let L = 0; L < 6; L++) {                                    // copper wiring: thin at the bottom, thick on top
    const y = 1.2 + L * (0.14 + L * 0.03), w = 0.05 + L * 0.03, n = 6 - Math.floor(L / 2) * 2, along = L % 2 === 0;
    box(g, 2.4, 0.12 + L * 0.03, 1.4, M.lowk, 0, y);
    for (let i = 0; i < n; i++) { const p = -1 + (i + 0.5) * (2 / n); along ? box(g, w, 0.06 + L * 0.02, 1.36, M.cu, p, y + 0.03, 0) : box(g, 2.36, 0.06 + L * 0.02, w, M.cu, 0, y + 0.03, p * 0.55); }
    if (L) for (let i = 0; i < 3; i++) cyl(g, 0.02 + L * 0.006, 0.05, M.cu, -0.6 + i * 0.6, y - 0.03, 0.2, 8);
  }
  if (stage >= 8) { box(g, 2.4, 0.08, 1.4, M.nitride, 0, 2.6); box(g, 0.5, 0.04, 0.5, M.al, 0, 2.68, 0); ball(g, 0.16, M.solder, 0, 2.86, 0); }
  return g;
}

// ---- a gaming PC, assembled step by step ----
function pcBuild(stage: number) {
  const g = new THREE.Group();
  const board = new THREE.Group();
  box(board, 0.3, 0.02, 0.3, M.pcbBlack); box(board, 0.07, 0.01, 0.07, M.steel, -0.05, 0.02, -0.06); // ATX board + socket
  for (let i = 0; i < 2; i++) box(board, 0.2, 0.012, 0.012, M.dark, -0.02, 0.02, 0.06 + i * 0.05); // PCIe slots
  for (let i = 0; i < 4; i++) box(board, 0.012, 0.012, 0.15, M.dark, 0.06 + i * 0.018, 0.02, -0.06); // DIMM slots
  if (stage >= 1) { box(board, 0.05, 0.008, 0.05, M.steel, -0.05, 0.03, -0.06); box(board, 0.09, 0.14, 0.06, M.steel, -0.05, 0.04, -0.06); for (let i = 0; i < 12; i++) box(board, 0.09, 0.002, 0.06, M.al, -0.05, 0.05 + i * 0.01, -0.06); cyl(board, 0.045, 0.02, M.cyan, -0.05, 0.11, -0.095).rotation.x = Math.PI / 2; } // CPU + tower cooler
  if (stage >= 2) { for (let i = 0; i < 2; i++) box(board, 0.008, 0.035, 0.14, M.red, 0.06 + i * 0.036, 0.025, -0.06); box(board, 0.08, 0.004, 0.022, M.black, -0.02, 0.022, 0.03); } // DDR5 + M.2 SSD
  if (stage >= 5) { const card = buildCard(DESIGN).group; card.scale.setScalar(0.9); card.position.set(0.0, 0.05, 0.11); board.add(card); } // graphics card
  if (stage < 3) { board.position.set(0, 0.1, 0); g.add(board); }
  if (stage === 0) { // the parts laid out on a bench
    box(g, 1.2, 0.05, 0.6, M.dark, 0, 0.05); board.position.set(-0.35, 0.1, 0); g.add(board);
    const card = buildCard(DESIGN).group; card.scale.setScalar(1.2); card.position.set(0.25, 0.12, -0.12); g.add(card);
    box(g, 0.15, 0.08, 0.14, M.black, 0.4, 0.1, 0.18); box(g, 0.05, 0.005, 0.05, M.steel, 0.15, 0.1, 0.2); // PSU + CPU
    for (let i = 0; i < 2; i++) box(g, 0.13, 0.03, 0.008, M.red, 0.0, 0.1, 0.15 + i * 0.03);
    return g;
  }
  if (stage >= 3) { // case: frame, glass side, fans, PSU shroud
    box(g, 0.24, 0.02, 0.5, M.black); box(g, 0.24, 0.02, 0.5, M.black, 0, 0.5); box(g, 0.02, 0.5, 0.5, M.black, -0.12, 0);
    box(g, 0.24, 0.5, 0.02, M.black, 0, 0, -0.25); box(g, 0.005, 0.48, 0.48, M.glass, 0.12, 0.01);
    for (const y of [0.15, 0.32]) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 8, 24), M.mag); f.rotation.y = Math.PI / 2; f.position.set(0, y, 0.24); g.add(f); }
    box(g, 0.22, 0.1, 0.48, M.dark, 0, 0.02); box(g, 0.12, 0.08, 0.15, M.black, 0, 0.03, -0.15); // PSU
    board.rotation.z = Math.PI / 2; board.position.set(-0.1, 0.27, 0); board.scale.setScalar(1.05); g.add(board);
  }
  if (stage >= 4) for (const [y, z] of [[0.25, 0.05], [0.4, -0.08], [0.18, 0.12]]) { const c = cyl(g, 0.008, 0.3, M.black, -0.02, y - 0.15, z, 8); c.rotation.x = 0.3; } // power cables
  if (stage >= 6) { // monitor showing the boot screen, then the desktop, then a stress test
    const t = stage === 6 ? screenTex(c => { c.fillStyle = '#1a3a8a'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#fff'; c.font = '12px monospace'; ['UEFI BIOS', 'CPU 16C 5.7 GHz', 'DDR5-6000 EXPO on', 'Boot: NVMe SSD'].forEach((l, i) => c.fillText(l, 12, 26 + i * 18)); })
      : stage === 7 ? screenTex(c => { c.fillStyle = '#0d6db8'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#fff'; c.fillRect(0, 140, 256, 20); c.font = '12px sans-serif'; c.fillText('Installing drivers… 87%', 60, 80); })
      : screenTex(c => { c.strokeStyle = '#b6ff00'; c.beginPath(); for (let x = 0; x < 256; x += 4) c.lineTo(x, 110 - Math.sin(x / 12) * 8 - x / 6); c.stroke(); c.fillStyle = '#fff'; c.font = '12px monospace'; c.fillText('Stress test 4h · CPU 78°C · GPU 71°C', 8, 20); });
    monitor(g, t, 0.55, 0.15, 0, 0.6);
  }
  return g;
}

// ---- the CUDA software stack: layers on top of the GPU, current one lit ----
const STACK = ['Driver', 'CUDA runtime + nvcc', 'cuBLAS · cuFFT · CUTLASS', 'cuDNN → PyTorch / JAX', 'NCCL multi-GPU', 'TensorRT · Triton · Dynamo', 'Applications: chat, robots, science'];
function cudaStack(level: number) {
  const g = new THREE.Group();
  const chip = makeItem('chip'); chip.scale.multiplyScalar(4); g.add(chip);
  STACK.forEach((name, i) => {
    const t = tex(512, 64, c => { c.fillStyle = i === level ? '#00343c' : '#14181e'; c.fillRect(0, 0, 512, 64); c.fillStyle = i === level ? '#00e5ff' : '#9fb0bf'; c.font = 'bold 30px sans-serif'; c.fillText(name, 16, 42); });
    const m = i === level ? new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1 }) : texMat(t, 0.4);
    box(g, 1.2, 0.08, 0.5, [M.dark, M.dark, M.dark, M.dark, m, M.dark], 0, 0.15 + i * 0.12, 0);
  });
  return g;
}

const item = (it: Parameters<typeof makeItem>[0], s = 1) => { const o = makeItem(it); o.scale.multiplyScalar(s); return o; };
const wrap = (...objs: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...objs); return g; };

export const MODELS: Record<string, () => THREE.Object3D> = {
  // 1. silicon wafer
  arcFurnace: () => { const g = new THREE.Group(); cyl(g, 0.8, 0.8, M.dark); cyl(g, 0.7, 0.02, M.hot, 0, 0.79); for (let i = 0; i < 3; i++) { const a = i * 2.1; cyl(g, 0.08, 1.4, M.graphite, Math.cos(a) * 0.35, 0.5, Math.sin(a) * 0.35); } seed = 3; for (let i = 0; i < 14; i++) { const q = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06 + rnd() * 0.05), M.quartz); q.position.set(1.1 + rnd() * 0.4, 0.05, -0.4 + rnd() * 0.8); g.add(q); } return g; },
  siemens: () => { const g = new THREE.Group(); cyl(g, 0.7, 0.15, M.steel); for (const x of [-0.3, 0, 0.3]) { cyl(g, 0.05, 1.1, M.hot, x - 0.08, 0.15); cyl(g, 0.05, 1.1, M.hot, x + 0.08, 0.15); box(g, 0.21, 0.08, 0.1, M.hot, x, 1.2); } cyl(g, 0.62, 1.3, M.glass, 0, 0.15); ball(g, 0.62, M.glass, 0, 1.45); return g; },
  czochralski: () => { const g = new THREE.Group(); cyl(g, 0.6, 0.9, M.steel); cyl(g, 0.4, 0.05, M.hot, 0, 0.9); cyl(g, 0.25, 1.6, M.glass, 0, 0.95); const ing = cyl(g, 0.15, 0.9, M.ingot, 0, 1.15); ing.add(new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.2, 28), M.ingot).translateY(-0.55).rotateX(Math.PI)); cyl(g, 0.01, 0.8, M.steel, 0, 1.75); box(g, 0.5, 0.25, 0.3, M.dark, 0, 2.55); return g; },
  ingotGrind: () => { const g = new THREE.Group(); box(g, 1.8, 0.7, 0.6, M.dark); const ing = cyl(g, 0.15, 1.3, M.ingot, 0, 0.75 + 0.15); ing.rotation.z = Math.PI / 2; ing.position.y = 0.92; const w = cyl(g, 0.25, 0.08, M.graphite, 0.2, 0.9, -0.42); w.rotation.x = Math.PI / 2; box(g, 0.2, 0.05, 0.2, M.steel, -0.25, 0.92, 0.16); return g; },
  wireSaw: () => { const g = new THREE.Group(); box(g, 1.6, 0.6, 1, M.white); for (const [x, y] of [[-0.6, 0.7], [0.6, 0.7], [-0.6, 1.3], [0.6, 1.3]]) { const r = cyl(g, 0.12, 0.9, M.steel, x, y, -0.45); r.rotation.x = Math.PI / 2; r.position.z = 0; } for (let i = 0; i < 30; i++) box(g, 1.2, 0.004, 0.004, M.steel, 0, 0.82, -0.4 + i * 0.027); const blk = box(g, 0.9, 0.3, 0.3, M.ingot, 0, 0.85, 0); blk.scale.z = 2.6; return g; },
  polisher: () => { const g = new THREE.Group(); cabinet(g, 1.4, 0.8, 1.2); cyl(g, 0.55, 0.06, M.pad, 0, 0.8); box(g, 0.08, 0.08, 0.6, M.steel, 0.25, 1.05, 0); cyl(g, 0.17, 0.12, M.dark, 0.25, 0.86, 0.25); wafer(g, T.bare, 0.15, -0.2, 0.87, -0.15); cyl(g, 0.015, 0.4, M.steel, -0.4, 0.86, 0.3); return g; },
  epi: () => { const g = new THREE.Group(); cabinet(g, 1.4, 0.9, 1); cyl(g, 0.4, 0.08, M.steel, 0, 0.9); wafer(g, T.bare, 0.15, 0, 0.99); const d = ball(g, 0.4, M.glass, 0, 0.98); d.scale.y = 0.6; for (let i = 0; i < 8; i++) { const a = i * 0.785; box(g, 0.05, 0.03, 0.18, M.hot, Math.cos(a) * 0.45, 1.05, Math.sin(a) * 0.45).rotation.y = -a; } box(g, 0.3, 0.32, 0.3, clear(0xdfe6ec, 0.7), 0.95, 0); return g; },
  // 2. design
  desks: () => { const g = new THREE.Group(); desk(g, -0.8, 0, codeTex); desk(g, 0.8, 0, codeTex); return g; },
  rtl: () => { const g = new THREE.Group(); box(g, 1.6, 0.05, 0.8, M.dark, 0, 0.72); monitor(g, codeTex, 0, 0.77, -0.15, 1.2); box(g, 0.5, 0.02, 0.18, M.black, 0, 0.77, 0.2); return g; },
  emulator: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) rack(g, -0.95 + i * 0.63, 0, 2, M.mag); return g; },
  synthesis: () => { const g = new THREE.Group(); box(g, 0.2, 0.6, 0.2, M.steel); die(g, 1.2, 1.2, T.gates, 0, 0.6); return g; },
  placeRoute: () => { const g = new THREE.Group(); die(g, 1.2, 1.2, T.gates, 0, 0); for (let i = 0; i < 4; i++) { const p = panel(g, 1.2, 1.2, T.route, 0, 0.18 + i * 0.16, 0); (p.material as THREE.MeshStandardMaterial).transparent = true; (p.material as THREE.MeshStandardMaterial).opacity = 0.75; } return g; },
  signoff: () => { const g = new THREE.Group(); die(g, 1.2, 1.2, T.heat, 0, 0); for (let i = 0; i < 6; i++) box(g, 0.08, 0.15 + i * 0.12, 0.08, i > 3 ? M.red : M.acid, 0.8, 0, -0.5 + i * 0.2); return g; },
  tapeout: () => { const g = new THREE.Group(); const cols = [0x3a7bff, 0xff5ca8, 0xb6ff00, 0xffd25c, 0x00e5ff, 0xc87533, 0x9b6bff, 0xffffff]; cols.forEach((c, i) => box(g, 1.1, 0.015, 1.1, clear(c, 0.5), 0, i * 0.12)); return g; },
  maskWriter: () => { const g = new THREE.Group(); cabinet(g, 1.4, 0.8, 1.2); cyl(g, 0.22, 1.1, M.steel, 0, 0.8, 0, 28, 0.3); cyl(g, 0.12, 0.3, M.dark, 0, 1.9); box(g, 0.3, 0.012, 0.3, M.quartz, 0.35, 0.8, 0.2); box(g, 0.02, 0.45, 0.02, M.cyan, 0, 0.35 + 0.45, 0); return g; },
  // 3. front-end fab
  litho: () => { const g = new THREE.Group(); cabinet(g, 1.3, 1.6, 1, -0.75); box(g, 0.5, 0.5, 0.9, M.steel, -0.55, 1.6); cabinet(g, 0.9, 1.1, 1, 0.55, 0, M.white); for (const x of [0.35, 0.75]) cyl(g, 0.15, 0.05, M.dark, x, 1.1); wafer(g, T.wafer, 0.13, 0.35, 1.16); return g; },
  sti: () => xsec(1), wells: () => xsec(2), fins: () => xsec(3), gate: () => xsec(4), sd: () => xsec(5), contacts: () => xsec(6), beol: () => xsec(7), pads: () => xsec(8),
  metrology: () => { const g = new THREE.Group(); cabinet(g, 1.2, 0.9, 1); cyl(g, 0.18, 0.8, M.steel, 0, 0.9, 0, 24, 0.24); monitor(g, screenTex(c => { c.fillStyle = '#9aa'; for (let x = 10; x < 256; x += 24) c.fillRect(x, 10, 10, 140); c.fillStyle = '#ff0'; c.font = '12px monospace'; c.fillText('CD 12.1 nm  overlay 1.4 nm', 10, 150); }), 0.95, 0.9, 0, 0.5); return g; },
  // 4. test, dicing, packaging
  probe: () => { const g = new THREE.Group(); probeStation(g, T.wafer); return g; },
  bumps: () => { const g = new THREE.Group(); wafer(g, T.wafer, 0.6); const n = 400, im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 8, 6), M.solder, n), m4 = new THREE.Matrix4(); let k = 0; for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) { const x = -0.38 + i * 0.04, z = -0.38 + j * 0.04; m4.makeTranslation(x, Math.hypot(x, z) < 0.55 ? 0.012 : -1, z); im.setMatrixAt(k++, m4); } g.add(im); return g; },
  backgrind: () => { const g = new THREE.Group(); cabinet(g, 1.2, 0.8, 1); cyl(g, 0.3, 0.04, M.steel, 0, 0.8); wafer(g, T.wafer, 0.28, 0, 0.84); cyl(g, 0.25, 0.08, M.graphite, 0.15, 0.95); cyl(g, 0.06, 0.5, M.steel, 0.15, 1.03); return g; },
  dicing: () => { const g = new THREE.Group(); cabinet(g, 1.2, 0.8, 1, 0, 0, M.dark); const fr = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.03, 6, 40), M.steel); fr.rotation.x = Math.PI / 2; fr.position.y = 0.82; g.add(fr); cyl(g, 0.36, 0.005, clear(0x88aaff, 0.5), 0, 0.81); wafer(g, T.wafer, 0.3, 0, 0.82); const b = cyl(g, 0.12, 0.01, M.steel, 0.1, 0.95, 0, 40); b.rotation.x = Math.PI / 2; box(g, 1.1, 0.5, 0.9, M.glass, 0, 0.8); return g; },
  flipchip: () => { const g = new THREE.Group(); box(g, 1, 0.08, 1, M.sub); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) ball(g, 0.018, M.solder, -0.21 + i * 0.06, 0.25, -0.21 + j * 0.06); die(g, 0.5, 0.5, T.gpu, 0, 0.27, 0, 0.05).rotation.z = Math.PI; return g; },
  underfill: () => { const g = new THREE.Group(); box(g, 1, 0.08, 1, M.sub); die(g, 0.5, 0.5, T.gpu, 0, 0.11); box(g, 0.58, 0.03, 0.58, M.amber, 0, 0.08); box(g, 0.8, 0.04, 0.8, M.steel, 0, 0.45); for (const [x, z] of [[-0.38, 0], [0.38, 0]]) box(g, 0.04, 0.3, 0.8, M.steel, x, 0.15, z); return g; },
  burnin: () => { const g = new THREE.Group(); cabinet(g, 1.2, 1.8, 0.9, 0, 0, M.dark); for (let i = 0; i < 6; i++) { box(g, 1, 0.02, 0.6, M.pcb, 0, 0.25 + i * 0.25, 0.2); for (let j = 0; j < 6; j++) box(g, 0.08, 0.03, 0.08, M.black, -0.4 + j * 0.16, 0.27 + i * 0.25, 0.2); } box(g, 1.1, 1.6, 0.02, M.amber, 0, 0.1, 0.46); return g; },
  binning: () => { const g = new THREE.Group(); tray(g, 0, -0.2, M.gold, M.acid); tray(g, 0, 0, M.steel, M.cyan); tray(g, 0, 0.2, M.hbm, M.mag); return g; },
  reel: () => { const g = new THREE.Group(); const r = cyl(g, 0.35, 0.03, M.blue, 0, 0.35); r.rotation.x = Math.PI / 2; cyl(g, 0.12, 0.04, M.white, 0, 0.35).rotation.x = Math.PI / 2; box(g, 1, 0.005, 0.06, M.black, 0.6, 0.02); for (let i = 0; i < 10; i++) box(g, 0.035, 0.01, 0.035, M.black, 0.2 + i * 0.08, 0.025); return g; },
  // 5. data-centre GPU
  gpuDie: () => { const g = new THREE.Group(); die(g, 1, 1, T.gpu, -0.52, 0, 0, 0.06); die(g, 1, 1, T.gpu, 0.52, 0, 0, 0.06); box(g, 0.06, 0.01, 0.6, M.cyan, 0, 0.06); return g; },
  dramWafer: () => { const g = new THREE.Group(); wafer(g, T.dram, 0.6); return g; },
  hbmStack: () => { const g = new THREE.Group(); box(g, 0.6, 0.05, 0.8, M.si); for (let i = 0; i < 12; i++) box(g, 0.6, 0.02, 0.8, i % 2 ? M.hbm : M.si, 0, 0.09 + i * 0.07); for (const x of [-0.2, 0, 0.2]) for (const z of [-0.3, 0, 0.3]) cyl(g, 0.012, 0.9, M.cu, x, 0.05, z, 8); return g; },
  cowos: () => { const g = new THREE.Group(); box(g, 1.6, 0.08, 1.4, M.sub); box(g, 1.3, 0.04, 1.1, M.si, 0, 0.25); die(g, 0.4, 0.8, T.gpu, -0.22, 0.45, 0, 0.04); die(g, 0.4, 0.8, T.gpu, 0.22, 0.45, 0, 0.04); for (const x of [-0.55, 0.55]) for (let i = 0; i < 4; i++) box(g, 0.14, 0.12, 0.18, M.hbm, x, 0.45, -0.32 + i * 0.21); return g; },
  gpuPkg: () => item('chip', 6),
  sxm: () => { const g = new THREE.Group(); box(g, 1.4, 0.03, 0.8, M.pcbBlack); const p = item('chip', 5); p.position.set(0, 0.03, 0); g.add(p); box(g, 0.7, 0.08, 0.6, M.cu, 0, 0.45); for (const x of [-0.4, 0.4]) cyl(g, 0.03, 0.3, M.blue, x, 0.53, 0).rotation.z = 0.2; for (let i = 0; i < 2; i++) box(g, 0.3, 0.04, 0.06, M.black, -0.4 + i * 0.8, 0.03, 0.36); return g; },
  rack: () => { const g = new THREE.Group(); box(g, 0.8, 2.2, 1.2, M.black); for (let i = 0; i < 18; i++) box(g, 0.72, 0.07, 0.02, i === 8 || i === 9 ? M.acid : M.cyan, 0, 0.15 + i * 0.11, 0.61); cyl(g, 0.04, 2, M.blue, -0.3, 0.1, -0.65); cyl(g, 0.04, 2, M.red, 0.3, 0.1, -0.65); return g; },
  // 6. gaming card
  pcbBare: () => { const c = buildCard(DESIGN); c.cooler.visible = false; c.pkg.visible = false; c.group.scale.setScalar(4); return wrap(c.group); },
  smt: () => { const g = new THREE.Group(); const c = buildCard(DESIGN); c.cooler.visible = false; c.group.scale.setScalar(2.5); pickPlace(g, c.group); return g; },
  firmware: () => { const g = new THREE.Group(); const c = buildCard(DESIGN); c.cooler.visible = false; c.group.scale.setScalar(2.5); g.add(c.group); box(g, 0.4, 0.02, 0.28, M.dark, 0.6, 0); const s = panel(g, 0.38, 0.22, screenTex(c2 => { c2.fillStyle = '#0f0'; c2.font = '14px monospace'; c2.fillText('flash VBIOS… OK', 10, 40); c2.fillText('power limit 450 W', 10, 70); }), 0.6, 0.15, -0.14, true, 0.8); s.rotation.x = -0.3; return g; },
  coolerExploded: () => { const c = buildCard(DESIGN); c.cooler.position.y = 0.06; c.group.scale.setScalar(4); return wrap(c.group); },
  boxed: () => { const b = buildRetailBox('SE-G1'); b.scale.multiplyScalar(4); b.position.y = 0.15; return wrap(b); },
  // 7. CPU
  cpuDie: () => { const g = new THREE.Group(); die(g, 1, 1.2, T.cpu, 0, 0, 0, 0.05); return g; },
  chiplets: () => { const c = buildCpu(false).group; c.scale.setScalar(25); c.children.slice(1).forEach((o, i) => { if (i > 0 && i < 4) o.position.y += 0.004; }); return wrap(c); },
  cpuPkg: () => { const c = buildCpu(false).group; c.scale.setScalar(25); return wrap(c); },
  ihs: () => { const c = buildCpu(true).group; c.scale.setScalar(14); return wrap(c); },
  cpuVariants: () => { const g = new THREE.Group(); box(g, 0.3, 0.02, 0.3, M.sub, -0.5); die(g, 0.15, 0.15, T.cpu, -0.5, 0.02); box(g, 0.8, 0.03, 0.8, M.sub, 0.3); for (let i = 0; i < 12; i++) die(g, 0.12, 0.16, T.cpu, 0.04 + (i % 4) * 0.17, 0.03, -0.25 + Math.floor(i / 4) * 0.2); die(g, 0.22, 0.5, T.gates, 0.3, 0.03, 0.32); return g; },
  // 8. phone chip
  socDie: () => { const g = new THREE.Group(); die(g, 1, 1, T.soc, 0, 0, 0, 0.05); return g; },
  wafer: () => { const g = new THREE.Group(); wafer(g, T.wafer, 0.6); return g; },
  fanout: () => { const g = new THREE.Group(); box(g, 1, 0.04, 1, M.black); die(g, 0.5, 0.5, T.soc, 0, 0.04, 0, 0.03); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; box(g, 0.25, 0.005, 0.01, M.cu, Math.cos(a) * 0.38, 0.041, Math.sin(a) * 0.38).rotation.y = -a; } return g; },
  pop: () => { const g = new THREE.Group(); box(g, 0.8, 0.05, 0.8, M.sub); die(g, 0.45, 0.45, T.soc, 0, 0.05, 0, 0.04); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) if (i === 0 || j === 0 || i === 5 || j === 5) ball(g, 0.025, M.solder, -0.3 + i * 0.12, 0.2, -0.3 + j * 0.12); box(g, 0.8, 0.1, 0.8, M.black, 0, 0.28); return g; },
  phoneBoard: () => { const g = new THREE.Group(); box(g, 0.6, 0.04, 1.2, M.al); box(g, 0.5, 0.02, 0.4, M.pcb, 0, 0.15, -0.35); die(g, 0.12, 0.12, T.soc, 0, 0.17, -0.35, 0.02); box(g, 0.45, 0.05, 0.6, M.dark, 0, 0.15, 0.25); box(g, 0.6, 0.01, 1.2, clear(0x223344, 0.7), 0, 0.35); return g; },
  // 9. microcontroller
  mcuDie: () => { const g = new THREE.Group(); die(g, 1, 1, T.mcu, 0, 0, 0, 0.05); return g; },
  wafer200: () => { const g = new THREE.Group(); wafer(g, T.tiny, 0.4); wafer(g, T.wafer, 0.6, 0, -0.01); return g; },
  waferTiny: () => { const g = new THREE.Group(); wafer(g, T.tiny, 0.6); return g; },
  wirebond: () => { const g = new THREE.Group(); box(g, 1, 0.02, 1, M.cu); die(g, 0.4, 0.4, T.mcu, 0, 0.02, 0, 0.04); for (let i = 0; i < 24; i++) { const side = Math.floor(i / 6), k = (i % 6) - 2.5, a = side * Math.PI / 2; const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.17, 0.06, k * 0.05), new THREE.Vector3(0.3, 0.22, k * 0.07), new THREE.Vector3(0.45, 0.02, k * 0.12)); const w = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.005, 4), M.gold); w.rotation.y = a; g.add(w); box(g, 0.06, 0.02, 0.03, M.steel, 0, 0.02, 0).position.set(Math.cos(a) * 0.46 - Math.sin(a) * k * 0.12, 0.03, -Math.sin(a) * 0.46 - Math.cos(a) * k * 0.12); } return g; },
  tempChamber: () => { const g = new THREE.Group(); cabinet(g, 1.1, 1.6, 0.9); box(g, 0.6, 0.6, 0.02, clear(0x99ddff, 0.6), -0.15, 0.6, 0.46); box(g, 0.2, 0.5, 0.02, M.black, 0.35, 0.7, 0.46); panel(g, 0.18, 0.1, screenTex(c => { c.fillStyle = '#0ff'; c.font = 'bold 40px monospace'; c.fillText('-40°C', 40, 100); }), 0.35, 1.05, 0.475, true, 1); return g; },
  // 10. motherboard
  innerLayer: () => { const g = new THREE.Group(); box(g, 1.2, 0.02, 1, M.nitride); panel(g, 1.2, 1, T.route, 0, 0.021, 0); return g; },
  lamination: () => { const g = new THREE.Group(); box(g, 1.4, 0.3, 1.1, M.steel); for (const x of [-0.6, 0.6]) for (const z of [-0.45, 0.45]) cyl(g, 0.06, 1.6, M.steel, x, 0.3, z); box(g, 1.4, 0.25, 1.1, M.steel, 0, 1.4); for (let i = 0; i < 8; i++) box(g, 1.1, 0.03, 0.9, i % 2 ? M.cu : M.nitride, 0, 0.32 + i * 0.035); return g; },
  drill: () => { const g = new THREE.Group(); box(g, 1.6, 0.7, 1.2, M.dark); box(g, 1.2, 0.02, 0.9, M.nitride, 0, 0.7); box(g, 1.6, 0.1, 0.1, M.steel, 0, 1.4, 0); for (const x of [-0.3, 0.3]) { cyl(g, 0.06, 0.4, M.white, x, 1.0); cyl(g, 0.008, 0.12, M.steel, x, 0.88); } for (let i = 0; i < 60; i++) cyl(g, 0.01, 0.005, M.black, -0.5 + (i % 12) * 0.09, 0.72, -0.3 + Math.floor(i / 12) * 0.15, 8); for (const x of [-0.8, 0.8]) box(g, 0.08, 0.8, 0.08, M.steel, x, 0.7); return g; },
  boardFinish: () => { const g = new THREE.Group(); box(g, 1.2, 0.03, 1.2, M.pcbBlack); for (let i = 0; i < 40; i++) box(g, 0.04, 0.005, 0.04, M.gold, -0.5 + (i % 8) * 0.14, 0.03, -0.5 + Math.floor(i / 8) * 0.25); box(g, 0.3, 0.005, 0.3, M.gold, 0.25, 0.03, -0.2); return g; },
  smtMobo: () => { const g = new THREE.Group(); pickPlace(g, item('mobo', 2.5)); return g; },
  reflow: () => { const g = new THREE.Group(); box(g, 2.2, 0.8, 0.8, M.white); for (let i = 0; i < 7; i++) box(g, 0.25, 0.03, 0.01, i < 5 ? M.hot : M.cyan, -0.8 + i * 0.27, 0.65, 0.405); box(g, 2.8, 0.04, 0.4, M.steel, 0, 0.45, 0); const b = item('mobo', 1.2); b.position.set(1.25, 0.5, 0); g.add(b); return g; },
  waveSolder: () => { const g = new THREE.Group(); box(g, 1.8, 0.6, 0.8, M.dark); box(g, 0.6, 0.05, 0.5, M.solder, 0, 0.6); const w = cyl(g, 0.08, 0.5, M.solder, 0, 0.56); w.rotation.x = Math.PI / 2; w.position.z = 0; box(g, 2, 0.03, 0.3, M.steel, 0, 0.8, 0).rotation.z = 0.12; const b = item('mobo', 1); b.position.set(-0.5, 0.85, 0); b.rotation.z = 0.12; g.add(b); return g; },
  ictTester: () => { const g = new THREE.Group(); box(g, 1.4, 0.6, 1.1, M.dark); for (let i = 0; i < 120; i++) cyl(g, 0.006, 0.12, M.gold, -0.5 + (i % 12) * 0.09, 0.6, -0.4 + Math.floor(i / 12) * 0.09, 6); const b = item('mobo', 1.3); b.position.y = 0.73; g.add(b); box(g, 1.4, 0.08, 1.1, M.steel, 0, 1.2); return g; },
  // 11. gaming PC (assembled step by step)
  pc0: () => pcBuild(0), pc1: () => pcBuild(1), pc2: () => pcBuild(2), pc3: () => pcBuild(3), pc4: () => pcBuild(4), pc5: () => pcBuild(5), pc6: () => pcBuild(6), pc7: () => pcBuild(7), pc8: () => pcBuild(8),
  // 12. CUDA stack
  cuda0: () => cudaStack(0), cuda1: () => cudaStack(1), cuda2: () => cudaStack(2), cuda3: () => cudaStack(3), cuda4: () => cudaStack(4), cuda5: () => cudaStack(5), cuda6: () => cudaStack(6),
  // 13. humanoid robot
  robotMotors: () => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { cyl(g, 0.12, 0.18, M.steel, -0.45 + i * 0.3, 0); cyl(g, 0.08, 0.06, M.dark, -0.45 + i * 0.3, 0.18); } for (let i = 0; i < 3; i++) { const gear = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 12), M.gold); gear.rotation.x = Math.PI / 2; gear.position.set(-0.3 + i * 0.3, 0.03, 0.35); g.add(gear); } return g; },
  robotSensors: () => { const g = new THREE.Group(); box(g, 0.3, 0.12, 0.08, M.black, -0.4, 0); cyl(g, 0.03, 0.02, M.cyan, -0.47, 0.06, 0.05).rotation.x = Math.PI / 2; cyl(g, 0.03, 0.02, M.cyan, -0.33, 0.06, 0.05).rotation.x = Math.PI / 2; cyl(g, 0.1, 0.12, M.dark, 0.05, 0); cyl(g, 0.08, 0.02, M.mag, 0.05, 0.12); for (let i = 0; i < 5; i++) { box(g, 0.035, 0.1, 0.035, M.white, 0.35 + i * 0.05, 0); box(g, 0.035, 0.01, 0.035, M.acid, 0.35 + i * 0.05, 0.1); } return g; },
  robotBattery: () => { const g = new THREE.Group(); box(g, 0.7, 0.2, 0.4, M.dark); for (let i = 0; i < 10; i++) for (let j = 0; j < 4; j++) cyl(g, 0.03, 0.18, M.blue, -0.3 + i * 0.066, 0.2, -0.15 + j * 0.1, 10); box(g, 0.3, 0.02, 0.2, M.pcb, 0.55, 0.05); return g; },
  robotBrain: () => { const g = new THREE.Group(); box(g, 0.8, 0.03, 0.6, M.pcbBlack); die(g, 0.2, 0.2, T.soc, -0.1, 0.03, 0, 0.02); for (let i = 0; i < 10; i++) box(g, 0.25, 0.12, 0.012, M.al, -0.1, 0.06, -0.1 + i * 0.022); box(g, 0.1, 0.05, 0.15, M.black, 0.3, 0.03, 0.15); box(g, 0.1, 0.05, 0.15, M.black, 0.3, 0.03, -0.1); return g; },
  robotAssembly: () => { const g = new THREE.Group(); cyl(g, 0.6, 0.06, M.steel); const r = item('humanoid', 2.4); r.position.y = 0.06; g.add(r); for (const s of [-1, 1]) { cyl(g, 0.1, 0.4, M.yellow, s * 0.9, 0); box(g, 0.08, 0.8, 0.08, M.yellow, s * 0.9, 0.4).rotation.z = s * 0.6; } return g; },
  robotSim: () => { const g = new THREE.Group(); box(g, 1.6, 0.01, 1.6, M.dark); for (let i = 0; i < 9; i++) { box(g, 1.6, 0.012, 0.01, M.cyan, 0, 0.005, -0.8 + i * 0.2); box(g, 0.01, 0.012, 1.6, M.cyan, -0.8 + i * 0.2, 0.005, 0); } const wire = new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true }); for (let i = 0; i < 3; i++) { const r = item('humanoid', 1.8); r.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = wire; }); r.position.set(-0.5 + i * 0.5, 0.01, (i - 1) * 0.3); r.rotation.z = (i - 1) * 0.3; g.add(r); } return g; },
  robotTest: () => { const g = new THREE.Group(); box(g, 0.8, 0.15, 1.6, M.dark); box(g, 0.7, 0.01, 1.5, M.black, 0, 0.15); for (const x of [-0.42, 0.42]) box(g, 0.04, 0.9, 0.04, M.steel, x, 0.15, -0.6); box(g, 0.88, 0.04, 0.2, M.steel, 0, 1.05, -0.6); const r = item('humanoid', 2.2); r.position.y = 0.16; g.add(r); return g; },
  // 14. frontier model
  dataPipeline: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) rack(g, -0.7 + i * 0.7, 0, 1.6, M.acid); seed = 5; for (let i = 0; i < 20; i++) box(g, 0.07, 0.07, 0.07, i % 3 ? M.cyan : M.mag, -0.9 + i * 0.09, 1.7 + Math.sin(i) * 0.08, 0.6); return g; },
  cluster: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) rack(g, -0.8 + i * 0.8, -1.4 + j * 1.4, 2, j === 1 ? M.mag : M.cyan); return g; },
  pretrain: () => { const g = new THREE.Group(); rack(g, -0.9, 0); rack(g, -0.25, 0); monitor(g, screenTex(c => { c.strokeStyle = '#00e5ff'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x < 256; x += 4) c.lineTo(x, 20 + 120 * Math.exp(-x / 60) + Math.sin(x) * 3); c.stroke(); c.fillStyle = '#fff'; c.font = '12px monospace'; c.fillText('loss ↓  15T tokens', 120, 20); }), 0.75, 0.4, 0, 1.1); return g; },
  finetune: () => { const g = new THREE.Group(); desk(g, 0, 0, screenTex(c => { c.strokeStyle = '#b6ff00'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x < 256; x += 4) c.lineTo(x, 140 - 100 * (1 - Math.exp(-x / 70))); c.stroke(); c.fillStyle = '#fff'; c.font = '12px monospace'; c.fillText('reward ↑', 10, 20); })); return g; },
  evals: () => { const g = new THREE.Group(); monitor(g, screenTex(c => { ['code', 'maths', 'science', 'safety', 'agents'].forEach((n, i) => { c.fillStyle = i === 3 ? '#ff2bd6' : '#00e5ff'; c.fillRect(70, 14 + i * 28, 60 + i * 25, 18); c.fillStyle = '#fff'; c.font = '12px sans-serif'; c.fillText(n, 8, 28 + i * 28); }); }), 0, 0.3, 0, 1.2); return g; },
  // 15. quantum computer
  qubitDesign: () => { const g = new THREE.Group(); desk(g, 0, 0, screenTex(c => { c.strokeStyle = '#00e5ff'; c.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = 40 + i * 56, y = 30 + j * 48; c.strokeRect(x - 10, y - 10, 20, 20); if (i < 3) { c.beginPath(); c.moveTo(x + 10, y); c.lineTo(x + 46, y); c.stroke(); } } c.fillStyle = '#ffd34d'; c.font = '12px monospace'; c.fillText('transmon 4.8 GHz', 8, 154); })); return g; },
  qubitDep: () => MODELS.epi(),
  ebeam: () => { const g = new THREE.Group(); cabinet(g, 1.3, 0.8, 1.1); cyl(g, 0.22, 1.1, M.white, 0, 0.8); cyl(g, 0.16, 0.25, M.steel, 0, 1.9); for (let i = 0; i < 4; i++) cyl(g, 0.24, 0.04, M.dark, 0, 0.95 + i * 0.25); box(g, 0.5, 0.5, 0.05, M.dark, 0.8, 0.8); return g; },
  qPackage: () => { const g = new THREE.Group(); box(g, 0.7, 0.08, 0.7, M.gold); die(g, 0.25, 0.25, T.gates, 0, 0.08, 0, 0.015); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; cyl(g, 0.025, 0.5, M.gold, Math.cos(a) * 0.3, 0.08, Math.sin(a) * 0.3, 10); } return g; },
  dilutionFridge: () => { const g = new THREE.Group(); for (const x of [-0.5, 0.5]) box(g, 0.06, 2.2, 0.06, M.steel, x, 0); box(g, 1.1, 0.06, 0.4, M.steel, 0, 2.2); const r = [0.42, 0.36, 0.3, 0.24, 0.18]; r.forEach((rr, i) => { cyl(g, rr, 0.05, M.gold, 0, 2.05 - i * 0.38); if (i < 4) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; cyl(g, 0.012, 0.33, M.gold, Math.cos(a) * rr * 0.7, 2.05 - (i + 1) * 0.38 + 0.05, Math.sin(a) * rr * 0.7, 6); } }); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; cyl(g, 0.006, 1.5, M.gold, Math.cos(a) * 0.12, 0.55, Math.sin(a) * 0.12, 6); } box(g, 0.12, 0.06, 0.12, M.gold, 0, 0.45); return g; },
  qControl: () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) rack(g, -0.7 + i * 0.7, 0, 2, i === 1 ? M.mag : M.cyan); return g; },
  qCalib: () => { const g = new THREE.Group(); desk(g, 0, 0, screenTex(c => { c.strokeStyle = '#ff2bd6'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x < 256; x += 3) c.lineTo(x, 80 - 55 * Math.cos(x / 14) * Math.exp(-x / 220)); c.stroke(); c.fillStyle = '#fff'; c.font = '12px monospace'; c.fillText('Rabi · T1 = 300 µs · 99.9% 2Q gate', 6, 18); })); return g; },
  qCloud: () => { const g = new THREE.Group(); rack(g, -0.5, 0); ball(g, 0.4, new THREE.MeshBasicMaterial({ color: 0xffd34d, wireframe: true }), 0.5, 0.7, 0); return g; },
  // 16. AR smart glasses
  waveguide: () => { const g = new THREE.Group(); cabinet(g, 1.4, 0.8, 1); for (let i = 0; i < 5; i++) { box(g, 0.22, 0.004, 0.16, M.glass, -0.45 + i * 0.22, 0.82, 0); box(g, 0.2, 0.002, 0.12, M.cyan, -0.45 + i * 0.22, 0.825, 0); } return g; },
  microled: () => { const g = new THREE.Group(); cabinet(g, 1.2, 0.8, 1); wafer(g, T.soc, 0.18, 0, 0.82); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) box(g, 0.02, 0.004, 0.02, [M.cyan, M.mag, M.acid][(i + j) % 3], -0.08 + i * 0.032, 0.83, -0.08 + j * 0.032); return g; },
  glassesAssembly: () => { const g = new THREE.Group(); cabinet(g, 1.2, 0.8, 0.9); const gl = glasses(); gl.scale.setScalar(4); gl.position.y = 0.85; g.add(gl); for (const s of [-1, 1]) { cyl(g, 0.06, 0.4, M.yellow, s * 0.45, 0.8); } return g; },
  opticCal: () => { const g = new THREE.Group(); box(g, 0.9, 0.7, 0.6, M.dark); const gl = glasses(); gl.scale.setScalar(4); gl.position.set(0, 0.72, 0.1); g.add(gl); for (const s of [-1, 1]) { cyl(g, 0.05, 0.12, M.black, s * 0.13, 0.82, -0.2).rotation.x = Math.PI / 2; } monitor(g, screenTex(c => { c.strokeStyle = '#00e5ff'; for (let i = 0; i < 8; i++) { c.beginPath(); c.arc(128, 80, 8 + i * 9, 0, 7); c.stroke(); } }), 0.7, 0.7, 0, 0.5); return g; },
  deploy: () => { const g = new THREE.Group(); rack(g, -0.8, 0); rack(g, -0.15, 0); const globe = ball(g, 0.4, new THREE.MeshBasicMaterial({ color: 0x00e5ff, wireframe: true }), 0.7, 0.6, 0); globe.scale.setScalar(1); return g; },
};
