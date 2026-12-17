import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildCard, type Design } from './gpucard.ts';
import type { Item } from './game.ts';

/**
 * Realistic carryable items, modelled at real size then enlarged by SHOW so they read from the game camera.
 * Each item is built once and baked into one mesh per material, so a stack of twenty costs little to draw.
 */
const SHOW = 2.6;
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
function bake(root: THREE.Object3D) {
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

let templates: Record<Item, THREE.Object3D> | null = null;
function build() {
  const card = buildCard(DESIGN);
  const chip = new THREE.Group();
  card.pkg.position.x = 0.025; // centre the package (it sits off-centre on the card)
  chip.add(card.pkg);
  const cardOnly = buildCard(DESIGN).group;
  const t = { mask: photomask(), wafer: wafer(false), pwafer: wafer(true), chip, card: cardOnly } as Record<Item, THREE.Object3D>;
  for (const k of Object.keys(t) as Item[]) { const b = bake(t[k]); b.scale.setScalar(SHOW * (k === 'chip' ? 2 : 1)); t[k] = b; }
  return t;
}

/** Height each item adds to a stack (after enlarging). */
export const ITEM_H: Record<Item, number> = { mask: 0.024, wafer: 0.018, pwafer: 0.018, chip: 0.024, card: 0.13 };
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
    let y = 0;
    shown.forEach((it, i) => {
      const o = makeItem(it);
      o.position.set(Math.sin(i * 2.3) * 0.01, y, Math.cos(i * 1.7) * 0.01);
      o.rotation.y = Math.sin(i * 3.1) * 0.06;
      this.group.add(o);
      y += ITEM_H[it];
    });
  }
}
