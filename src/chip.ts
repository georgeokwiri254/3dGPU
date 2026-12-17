import * as THREE from 'three';
import { MEMS, NODES, type Design, type Stats } from './sim.ts';

/**
 * 3D model of the designed GPU on its board: die with SM grid (coloured by power density), tensor cores,
 * L2 cache strip, GDDR chips or HBM stacks, and data packets streaming from memory into the die.
 * Built at 1 unit = 8 mm on a 10 × 7 board; the caller scales it.
 */
export function buildChip(d: Design, s: Stats) {
  const group = new THREE.Group();
  const packets: { mesh: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; speed: number; t: number }[] = [];
  const box = (w: number, h: number, dp: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const metal = (color: number, roughness = 0.35, metalness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

  box(10, 0.1, 7, new THREE.MeshStandardMaterial({ color: 0x06140f, roughness: 0.5, metalness: 0.2 }), 0, -0.05, 0); // PCB
  // neon edge trace around the board
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(10, 0.1, 7)), new THREE.LineBasicMaterial({ color: 0x00e5ff }));
  edge.position.y = -0.05;
  group.add(edge);

  const side = Math.sqrt(s.area) / 8;
  const mem = MEMS[d.mem];
  if (mem.hbm) box(side * 2.2, 0.05, side * 1.3, metal(0x2a2e35, 0.3, 0.6), 0, 0.025, 0); // silicon interposer
  box(side, 0.08, side, metal(0x15181d, 0.2, 0.9), 0, 0.09, 0); // die

  const cacheW = side * Math.max(0.05, (d.cacheMB * NODES[d.node].mbArea) / s.area);
  box(cacheW, 0.06, side * 0.9, new THREE.MeshStandardMaterial({ color: 0x2b6cff, emissive: 0x2b6cff, emissiveIntensity: 0.5 }), 0, 0.16, 0);
  const half = ((side - cacheW) / 2) * 0.92, depth = side * 0.9;
  const perHalf = Math.ceil(d.sms / 2);
  const cols = Math.max(1, Math.ceil(Math.sqrt((perHalf * half) / depth)));
  const rows = Math.ceil(perHalf / cols);
  const cw = half / cols, cd = depth / rows;
  const heat = Math.min(1, s.watts / s.area / 1.2); // W/mm² → 0..1: cyan (cool) → magenta/red (hot)
  const color = new THREE.Color().setHSL(0.5 - 0.5 * heat, 1, 0.5);
  const smMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.4 });
  const sm = new THREE.InstancedMesh(new THREE.BoxGeometry(cw * 0.8, 0.05, cd * 0.8), smMat, d.sms);
  const tc = d.tensor
    ? new THREE.InstancedMesh(new THREE.BoxGeometry(cw * 0.35, 0.02 * d.tensor, cd * 0.35),
        new THREE.MeshStandardMaterial({ color: 0xb6ff00, emissive: 0xb6ff00, emissiveIntensity: 0.7 }), d.sms)
    : null;
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < d.sms; i++) {
    const sign = i < perHalf ? -1 : 1, j = i % perHalf;
    const x = sign * (cacheW / 2 + ((j % cols) + 0.5) * cw);
    const z = -depth / 2 + (Math.floor(j / cols) + 0.5) * cd;
    sm.setMatrixAt(i, mtx.makeTranslation(x, 0.155, z));
    tc?.setMatrixAt(i, mtx.makeTranslation(x, 0.18 + 0.01 * d.tensor, z));
  }
  group.add(sm);
  if (tc) group.add(tc);

  const dieTop = new THREE.Vector3(0, 0.2, 0);
  const packetGeo = new THREE.SphereGeometry(0.06, 8, 8);
  const packetMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8 });
  const memMat = mem.hbm ? metal(0x9aa0aa, 0.25, 0.9) : metal(0x101010, 0.5, 0.3);
  for (let i = 0; i < d.channels; i++) {
    let pos: THREE.Vector3;
    if (mem.hbm) {
      const perSide = Math.ceil(d.channels / 2), k = Math.floor(i / 2);
      const pitch = (side * 1.2) / perSide, size = Math.min(side * 0.35, pitch * 0.85);
      pos = new THREE.Vector3((i % 2 ? 1 : -1) * side * 0.75, 0.2, -side * 0.6 + (k + 0.5) * pitch);
      box(size, 0.3, size, memMat, pos.x, 0.2, pos.z);
    } else {
      const a = (i / d.channels) * Math.PI * 2 + Math.PI / 4;
      pos = new THREE.Vector3(Math.cos(a) * (side / 2 + 1.3), 0.05, Math.sin(a) * (side / 2 + 1.1));
      box(0.6, 0.08, 0.5, memMat, pos.x, 0.04, pos.z).rotation.y = -a;
    }
    for (let p = 0; p < 2; p++) {
      const mesh = new THREE.Mesh(packetGeo, packetMat);
      group.add(mesh);
      packets.push({ mesh, from: pos.clone().setY(0.25), to: dieTop, speed: 0.2 + mem.bw / 400, t: p / 2 });
    }
  }

  return {
    group,
    animate(dt: number, t: number) {
      smMat.emissiveIntensity = 0.45 + 0.25 * Math.sin(t * 5);
      for (const p of packets) {
        p.t = (p.t + p.speed * dt) % 1;
        p.mesh.position.lerpVectors(p.from, p.to, p.t);
      }
    },
    dispose() {
      group.traverse(o => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    },
  };
}
