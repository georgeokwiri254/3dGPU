import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCard, type Design } from './gpucard.ts';
import type { Item } from './game.ts';
import { buildCpu } from './cpu.ts';
import { buildHumanoid } from './robot.ts';

/**
 * Realistic carryable items, modelled at real size and then scaled to the game's scale (see REAL).
 * Each item is built once and baked into one mesh per material, so a stack of twenty costs little to draw.
 */
export const DESIGN: Design = { sms: 132, tensor: 4, cacheMB: 50, mem: 3, channels: 6 }; // a big HBM data-centre GPU

const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

// 300 mm wafer: rectangular dies inside the round edge, with the edge exclusion left bare
const waferTex = (patterned: boolean) => canvasTex(512, 512, g => {
  g.fillStyle = patterned ? '#5a6472' : '#b9c0c8'; g.fillRect(0, 0, 512, 512);
  if (!patterned) return;
  const die = 34;
  for (let x = 0; x < 512; x += die) for (let y = 0; y < 512; y += die * 0.8) {
    if (Math.hypot(x + die / 2 - 256, y + die * 0.4 - 256) > 236) continue;
    const hue = 180 + ((x * 7 + y * 3) % 90);
    g.fillStyle = `hsl(${hue}, 45%, 42%)`; g.fillRect(x + 1.5, y + 1.5, die - 3, die * 0.8 - 3);
    g.fillStyle = 'rgba(220,230,255,0.35)'; g.fillRect(x + 4, y + 4, die * 0.45, die * 0.25);
  }
});
// photomask: chrome pattern on quartz, a 4× image of one die
const maskTex = canvasTex(512, 512, g => {
  g.fillStyle = '#c9d3dc'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = '#2a2f36'; g.fillRect(56, 56, 400, 400);
  g.fillStyle = '#b8c4cf';
  for (let i = 0; i < 18; i++) for (let j = 0; j < 18; j++) if ((i * 7 + j * 3) % 5) g.fillRect(64 + i * 21.5, 64 + j * 21.5, 15, 15);
  g.fillStyle = '#2a2f36'; g.fillRect(56, 236, 400, 40); // L2 band
  g.fillStyle = '#1a1d22'; g.font = 'bold 20px monospace'; g.fillText('GPU-M1  L01', 60, 40); g.fillText('+', 20, 30); g.fillText('+', 480, 500);
});

const mat = {
  wafer: new THREE.MeshPhysicalMaterial({ map: waferTex(false), metalness: 0.9, roughness: 0.08, iridescence: 0.3 }),
  pwafer: new THREE.MeshPhysicalMaterial({ map: waferTex(true), metalness: 0.6, roughness: 0.15, iridescence: 1, iridescenceIOR: 1.8 }),
  waferEdge: new THREE.MeshStandardMaterial({ color: 0x8a929c, metalness: 0.8, roughness: 0.3 }),
  quartz: new THREE.MeshPhysicalMaterial({ color: 0xdfeaf2, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.45 }),
  mask: new THREE.MeshStandardMaterial({ map: maskTex, metalness: 0.85, roughness: 0.2 }),
};

function wafer(patterned: boolean) {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.15, 0.15, 0.004, 72);
  g.add(new THREE.Mesh(geo, [mat.waferEdge, patterned ? mat.pwafer : mat.wafer, mat.waferEdge]));
  return g;
}
function photomask() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.152, 0.0064, 0.152), mat.quartz));
  const pattern = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.15), mat.mask);
  pattern.rotation.x = -Math.PI / 2; pattern.position.y = 0.0033;
  g.add(pattern);
  return g;
}

/** Merge every mesh under `root` into one mesh per material (instanced parts expanded). */
export function bake(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const put = (m: THREE.Material, geo: THREE.BufferGeometry) => { const l = byMat.get(m) ?? []; l.push(geo); byMat.set(m, l); };
  const m4 = new THREE.Matrix4();
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !o.visible) return;
    const base = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    for (const name of Object.keys(base.attributes)) if (!['position', 'normal', 'uv'].includes(name)) base.deleteAttribute(name);
    const inst = (o as THREE.InstancedMesh).isInstancedMesh ? o as THREE.InstancedMesh : null;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < (inst ? inst.count : 1); i++) {
      if (inst) { inst.getMatrixAt(i, m4); m4.premultiply(o.matrixWorld); } else m4.copy(o.matrixWorld);
      const geo = base.clone().applyMatrix4(m4);
      if (Array.isArray(mesh.material) && base.groups.length) {
        for (const grp of base.groups) { // split multi-material geometry by group
          const part = new THREE.BufferGeometry();
          for (const [name, a] of Object.entries(geo.attributes)) {
            const attr = a as THREE.BufferAttribute;
            part.setAttribute(name, new THREE.BufferAttribute(attr.array.slice(grp.start * attr.itemSize, (grp.start + grp.count) * attr.itemSize), attr.itemSize));
          }
          put(mats[grp.materialIndex ?? 0], part);
        }
      } else { geo.clearGroups(); put(mats[0], geo); }
    }
  });
  const out = new THREE.Group();
  for (const [m, geos] of byMat) {
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m);
    mesh.castShadow = mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

// humanoid robot product: the same modern robot as the factory robots, shrunk to item size, shipped in a crate
function humanoid() {
  const h = buildHumanoid();
  h.pose(0, false, false);
  h.root.scale.setScalar(0.065);
  return crate(h.root);
}
/** Ships `inner` standing in a crate: cardboard sides, a clear window at the front, a pallet-strap band. */
function crate(inner: THREE.Object3D, color = 0xb8875a) {
  const g = new THREE.Group();
  g.add(inner);
  const b = new THREE.Box3().setFromObject(inner), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  inner.position.set(-c.x, 0.004 - b.min.y, -c.z);
  const w = s.x + 0.012, ht = s.y + 0.01, d = Math.max(s.z, w * 0.6) + 0.01, t = 0.0025;
  const card = new THREE.MeshStandardMaterial({ color, roughness: 0.9 }), strap = new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.6 });
  const win = new THREE.MeshPhysicalMaterial({ color: 0xcfe8ff, roughness: 0.05, transparent: true, opacity: 0.18 });
  const p = (gw: number, gh: number, gd: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), m); o.position.set(x, y, z); g.add(o); };
  p(w, t, d, card, 0, t / 2, 0); p(w, t, d, card, 0, ht, 0); // floor and lid
  p(t, ht, d, card, -w / 2, ht / 2, 0); p(t, ht, d, card, w / 2, ht / 2, 0); p(w, ht, t, card, 0, ht / 2, -d / 2); // sides and back
  p(w, ht, t / 2, win, 0, ht / 2, d / 2); // window
  p(w + 0.002, 0.006, d + 0.002, strap, 0, ht * 0.75, 0);
  return g;
}
// quantum computer: the gold dilution-refrigerator chandelier with its qubit chip, shipped in a wooden crate
function qpu() {
  const g = new THREE.Group(), gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.25 });
  const c = (r: number, h: number, y: number) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), gold); o.position.y = y; g.add(o); };
  [0.05, 0.043, 0.036, 0.029, 0.022].forEach((r, i) => { c(r, 0.006, 0.2 - i * 0.045); for (let k = 0; k < 6 && i < 4; k++) { const a = k / 6 * Math.PI * 2, o = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.04, 6), gold); o.position.set(Math.cos(a) * r * 0.7, 0.2 - i * 0.045 - 0.022, Math.sin(a) * r * 0.7); g.add(o); } });
  c(0.012, 0.03, 0.01);
  return crate(g, 0x9c7a4f);
}
/** AR glasses about 14 cm wide: two waveguide lenses, a bridge and temples with the electronics. */
export function glasses() {
  const g = new THREE.Group(), frame = plain(0x15171b, 0.3, 0.4), lens = new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.4, roughness: 0.08 });
  const b = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); };
  for (const s of [-1, 1]) {
    b(0.055, 0.035, 0.004, lens, s * 0.034, 0.02, 0);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 24), frame); r.scale.y = 0.7; r.position.set(s * 0.034, 0.02, 0); g.add(r);
    b(0.005, 0.012, 0.13, frame, s * 0.066, 0.025, -0.065);
    b(0.004, 0.006, 0.03, glowMat(0x00e5ff), s * 0.069, 0.027, -0.03);
  }
  b(0.016, 0.005, 0.005, frame, 0, 0.03, 0);
  return g;
}
// AR glasses in a white retail box with a printed product shot and a cyan stripe
function glassesBox() {
  const g = new THREE.Group();
  box(g, 0.17, 0.06, 0.09, plain(0xf2f3f5, 0, 0.6));
  box(g, 0.15, 0.001, 0.07, plain(0x0c0f14, 0.1, 0.5), 0, 0.06);
  box(g, 0.15, 0.0012, 0.006, glowMat(0x00e5ff), 0, 0.06, 0.03);
  const gl = glasses(); gl.scale.setScalar(0.9); gl.position.set(0, 0.058, 0.005); g.add(gl);
  return g;
}

const box = (g: THREE.Group, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); g.add(o); return o;
};
const plain = (color: number, metalness = 0.2, roughness = 0.5) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const glowMat = (color: number) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5 });
// microcontroller: small black QFP package with gull-wing pins on four sides
function mcu() {
  const g = new THREE.Group(), pin = plain(0xc9ccd0, 0.9, 0.3);
  box(g, 0.01, 0.0016, 0.01, plain(0x1a1c1f, 0.1, 0.6));
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
    box(g, 0.0004, 0.0003, 0.0016, pin, -0.0042 + i * 0.0012, 0.0002, s * 0.0055);
    box(g, 0.0016, 0.0003, 0.0004, pin, s * 0.0055, 0.0002, -0.0042 + i * 0.0012);
  }
  return g;
}
// phone chip: package-on-package (memory on top of the SoC) on a small substrate
function soc() {
  const g = new THREE.Group();
  box(g, 0.014, 0.0008, 0.014, plain(0x2c5a3a));
  box(g, 0.012, 0.0008, 0.012, plain(0x3a3e44, 0.6, 0.3), 0, 0.0008);
  box(g, 0.011, 0.0007, 0.011, plain(0x111316, 0.2, 0.4), 0, 0.0016);
  return g;
}
// ATX motherboard: black PCB, CPU socket, RAM slots, PCIe slots, VRM heatsinks, chipset
function mobo() {
  const g = new THREE.Group();
  box(g, 0.244, 0.0016, 0.244, plain(0x15181c, 0.1, 0.7));
  box(g, 0.045, 0.004, 0.045, plain(0x9aa0a6, 0.8, 0.3), -0.02, 0.0016, -0.05);           // CPU socket
  for (let i = 0; i < 4; i++) box(g, 0.006, 0.006, 0.13, plain(0x2a2d33), 0.04 + i * 0.009, 0.0016, -0.04); // RAM slots
  for (const z of [0.04, 0.085]) box(g, 0.09, 0.008, 0.007, plain(0x8a9099, 0.6), -0.03, 0.0016, z);        // PCIe slots
  for (const [x, z, w, d] of [[-0.07, -0.05, 0.016, 0.06], [-0.02, -0.095, 0.06, 0.016]]) box(g, w, 0.012, d, plain(0x50565e, 0.8, 0.35), x, 0.0016, z); // VRM heatsinks
  box(g, 0.03, 0.006, 0.03, plain(0x3b4048, 0.7), 0.06, 0.0016, 0.07);                  // chipset
  box(g, 0.2, 0.0008, 0.003, glowMat(0xff2bd6), 0, 0.0016, 0.118);                     // RGB strip
  return g;
}
// gaming PC, boxed for shipping: a printed retail carton (dark product panel with a glowing tower, brand stripe,
// hand-hold slots) on cardboard, the way finished PCs leave the line
function pc() {
  const g = new THREE.Group(), W = 0.26, H = 0.56, D = 0.54;
  const card = plain(0xb8875a, 0, 0.9), print = plain(0x0c0f14, 0.1, 0.5), tape = plain(0xd8c49a, 0, 0.6);
  box(g, W, H, D, card);
  for (const x of [-1, 1]) box(g, 0.002, H * 0.82, D * 0.78, print, x * (W / 2 + 0.001), H * 0.08); // printed side panels
  for (const x of [-1, 1]) { // the PC pictured on each side: case outline, RGB fan rings, a cyan light bar
    box(g, 0.002, H * 0.5, D * 0.34, plain(0x1c2129, 0.3, 0.4), x * (W / 2 + 0.002), H * 0.2, -D * 0.12);
    for (const y of [0.24, 0.36, 0.48]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.004, 6, 20), glowMat(0xff2bd6)); r.rotation.y = Math.PI / 2; r.position.set(x * (W / 2 + 0.004), H * y, -D * 0.2); g.add(r); }
    box(g, 0.002, H * 0.04, D * 0.6, glowMat(0x00e5ff), x * (W / 2 + 0.003), H * 0.12, 0); // brand stripe
    box(g, 0.003, 0.025, 0.08, plain(0x2a1e12), x * (W / 2 + 0.001), H * 0.78, 0);      // hand-hold slot
  }
  box(g, W + 0.002, 0.002, 0.06, tape, 0, H, 0); // packing tape across the top
  return g;
}

// 1U AI network switch: a black chassis with a row of cyan port lights on the front
function netSwitch() {
  const g = new THREE.Group();
  box(g, 0.44, 0.045, 0.5, plain(0x15181d, 0.6, 0.4));
  for (let i = 0; i < 16; i++) box(g, 0.018, 0.012, 0.004, glowMat(i % 2 ? 0x00e5ff : 0xb6ff00), -0.19 + i * 0.025, 0.016, 0.251);
  return g;
}
// self-driving car computer: a finned aluminium case with automotive connectors
function carComputer() {
  const g = new THREE.Group(), al = plain(0xa9b0b8, 0.8, 0.35);
  box(g, 0.24, 0.04, 0.18, al);
  for (let i = 0; i < 9; i++) box(g, 0.004, 0.02, 0.17, al, -0.1 + i * 0.025, 0.04);
  for (const x of [-0.06, 0, 0.06]) box(g, 0.04, 0.02, 0.012, plain(0x1a1d22), x, 0.01, 0.095);
  box(g, 0.2, 0.002, 0.006, glowMat(0x00e5ff), 0, 0.041, -0.087);
  return g;
}
// a retail software box with a glowing stripe (the licence key is inside)
function softBox(color: number) {
  const g = new THREE.Group();
  box(g, 0.14, 0.19, 0.035, plain(0x0c0f14, 0.1, 0.5));
  box(g, 0.12, 0.012, 0.036, glowMat(color), 0, 0.14);
  box(g, 0.06, 0.06, 0.036, plain(0xf2f3f5, 0, 0.6), 0, 0.05);
  return g;
}

// a memory module: green board with black DRAM packages and gold contacts
function memStick() {
  const g = new THREE.Group();
  box(g, 0.133, 0.031, 0.002, plain(0x1d6b3a, 0.1, 0.6));
  for (let i = 0; i < 8; i++) box(g, 0.012, 0.01, 0.002, plain(0x111316, 0.2, 0.4), -0.056 + i * 0.016, 0.012, 0.002);
  box(g, 0.125, 0.004, 0.0025, plain(0xd4a630, 0.9, 0.3), 0, 0, 0);
  return g;
}
// a chip-making tool in its white shipping crate, with a blue band and status light
function toolCrate() {
  const g = new THREE.Group();
  box(g, 0.5, 0.42, 0.36, plain(0xeef1f4, 0.1, 0.5));
  box(g, 0.502, 0.06, 0.362, plain(0x1e5bd8, 0.2, 0.4), 0, 0.3);
  box(g, 0.04, 0.04, 0.005, glowMat(0xb6ff00), 0.19, 0.34, 0.182);
  return g;
}

let templates: Record<Item, THREE.Object3D> | null = null;
function build() {
  const card = buildCard(DESIGN);
  const chip = new THREE.Group();
  card.pkg.position.x = 0.025; // centre the package (it sits off-centre on the card)
  chip.add(card.pkg);
  const cardOnly = buildCard(DESIGN).group;
  const cpu = buildCpu().group;
  cpu.position.y = 0.0009;
  const t: Record<Item, THREE.Object3D> = { mask: photomask(), wafer: wafer(false), pwafer: wafer(true), chip, card: cardOnly, cpu, humanoid: humanoid(), mcu: mcu(), soc: soc(), mobo: mobo(), pc: pc(), qpu: qpu(), glasses: glassesBox(), switch: netSwitch(), carai: carComputer(), app: softBox(0xff2bd6), gamepass: softBox(0xb6ff00), dram: memStick(), tool: toolCrate(), edalic: softBox(0x00e5ff), game: softBox(0xffc857) };
  for (const k of Object.keys(t) as Item[]) { // scale each product to its real size (largest side, in game metres; people are ~1.2 m)
    const o = bake(t[k]), box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), f = REAL[k] / Math.max(size.x, size.y, size.z);
    o.scale.setScalar(f); ITEM_H[k] = size.y * f + 0.002; FOOT[k] = Math.max(size.x, size.z) * f; t[k] = o;
  }
  return t;
}

/** Height each item adds to a stack (after enlarging). */
/** Largest side of each product in game metres (about 0.7 × real, matching the people). */
const REAL: Record<Item, number> = { wafer: 0.21, pwafer: 0.21, mask: 0.11, chip: 0.075, cpu: 0.05, soc: 0.035, mcu: 0.03, card: 0.22, mobo: 0.21, pc: 0.33, humanoid: 0.85, qpu: 0.6, glasses: 0.17, switch: 0.3, carai: 0.17, app: 0.13, gamepass: 0.13, dram: 0.1, tool: 0.6, edalic: 0.13, game: 0.12 };
/** Height each item adds to a stack, and its footprint (filled in when the models are built). */
export const ITEM_H = {} as Record<Item, number>;
const FOOT = {} as Record<Item, number>;
export const makeItem = (it: Item) => (templates ??= build())[it].clone();

/** A pile of items that rebuilds only when its contents change. */
export class Pile {
  group = new THREE.Group();
  private key = '';
  private max: number;
  constructor(max = 16) { this.max = max; }
  set(items: Item[]) {
    const shown = items.slice(-this.max), key = shown.join();
    if (key === this.key) return;
    this.key = key;
    this.group.clear();
    let y = 0, standing = 0;
    shown.forEach((it, i) => {
      const o = makeItem(it);
      if (it === 'humanoid' || it === 'pc' || it === 'qpu') { // crates and PC boxes go on a pallet three wide and two high, then the next row behind
        const n = standing++;
        o.position.set((n % 3 - 1) * FOOT[it] * 0.75, Math.floor(n / 3) % 2 * ITEM_H[it], Math.floor(n / 6) * FOOT[it] * 0.6);
      } else {
        o.position.set(Math.sin(i * 2.3) * 0.01, y, Math.cos(i * 1.7) * 0.01);
        o.rotation.y = Math.sin(i * 3.1) * 0.06;
        y += ITEM_H[it];
      }
      this.group.add(o);
    });
  }
}
