import * as THREE from 'three';
import { pcbTex } from './gpucard.ts';

/**
 * A chiplet desktop/server CPU at real size (metres), lid removed: two 8-core compute dies and one I/O die on an
 * organic substrate. flow = paths data takes: DDR5 memory → I/O die memory controller → fabric link → core die → a core.
 */
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};
const label = (g: CanvasRenderingContext2D, text: string, x: number, y: number) => { g.fillStyle = 'rgba(235,240,245,0.85)'; g.font = 'bold 22px sans-serif'; g.fillText(text, x, y); };

// compute die: 4 cores down each side, shared L3 cache in the middle
const ccdTex = () => canvasTex(512, 704, g => {
  g.fillStyle = '#15191c'; g.fillRect(0, 0, 512, 704);
  for (let i = 0; i < 8; i++) {
    const x = i < 4 ? 16 : 336, y = 16 + (i % 4) * 170;
    g.fillStyle = '#3d5a6b'; g.fillRect(x, y, 160, 160);              // core
    g.fillStyle = '#6b8a3d'; g.fillRect(x + 10, y + 10, 60, 60);      // execution units + SIMD
    g.fillStyle = '#8a6b3d'; g.fillRect(x + 80, y + 10, 70, 40);      // L1
    g.fillStyle = '#5b4a7a'; g.fillRect(x + 10, y + 90, 140, 60);     // L2
    label(g, `C${i}`, x + 84, y + 80);
  }
  g.fillStyle = '#2f4f4f'; g.fillRect(186, 16, 140, 672);             // shared L3
  g.strokeStyle = 'rgba(0,0,0,0.4)';
  for (let y = 24; y < 688; y += 14) { g.beginPath(); g.moveTo(186, y); g.lineTo(326, y); g.stroke(); }
  label(g, 'L3', 236, 360);
});
// I/O die: DDR5 memory controllers, PCIe lanes, fabric switch
const iodTex = () => canvasTex(512, 768, g => {
  g.fillStyle = '#181c20'; g.fillRect(0, 0, 512, 768);
  g.fillStyle = '#a8842c'; for (let y = 20; y < 748; y += 12) { g.fillRect(6, y, 14, 6); g.fillRect(492, y, 14, 6); } // PHYs
  g.fillStyle = '#4a3d6b'; g.fillRect(40, 30, 432, 150); label(g, 'DDR5 controllers', 150, 115);
  g.fillStyle = '#3d6b5a'; g.fillRect(40, 300, 432, 170); label(g, 'Fabric switch', 170, 390);
  g.fillStyle = '#6b4a3d'; g.fillRect(40, 590, 432, 150); label(g, 'PCIe 5.0 / USB', 160, 675);
});

const subTex = () => canvasTex(512, 512, g => {
  g.fillStyle = '#0d3324'; g.fillRect(0, 0, 512, 512);
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = 'rgba(200,160,70,0.35)'; g.lineWidth = 1.2;
  for (let i = 0; i < 260; i++) { // fine copper routing under the solder mask
    let x = rnd() * 512, y = rnd() * 512; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) { const l = 10 + rnd() * 60; if (rnd() < 0.5) x += rnd() < 0.5 ? l : -l; else y += rnd() < 0.5 ? l : -l; g.lineTo(x, y); }
    g.stroke();
  }
  g.fillStyle = '#d4a640'; for (const [x, y] of [[18, 18], [494, 18], [18, 494], [494, 494]]) { g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); } // fiducials
  g.fillStyle = 'rgba(230,235,240,0.75)'; g.font = 'bold 15px monospace'; g.fillText('SE-C1  16C/32T  7nm', 300, 500); g.fillText('▲', 8, 40);
});
// nickel-plated heat-spreader lid with a laser-etched model name
const lidTex = () => canvasTex(512, 512, g => {
  const gr = g.createLinearGradient(0, 0, 512, 512); gr.addColorStop(0, '#c9ced4'); gr.addColorStop(0.5, '#eef1f4'); gr.addColorStop(1, '#aeb4ba');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  g.fillStyle = 'rgba(40,46,54,0.85)'; g.font = 'bold 44px sans-serif'; g.fillText('SILICON EMPIRE', 70, 210);
  g.font = 'bold 30px sans-serif'; g.fillText('SE-C1 · 16-CORE', 120, 270); g.font = '22px monospace'; g.fillText('7nm · 5.7 GHz · 170 W', 120, 320); g.fillText('2026 · MADE IN FAB 1', 120, 355);
});

/** showcase: add the motherboard, LGA socket and a floating lid for the viewer (the factory item stays bare). */
export function buildCpu(showcase = false) {
  const group = new THREE.Group(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const subTop = new THREE.MeshPhysicalMaterial({ map: subTex(), roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const subSide = new THREE.MeshStandardMaterial({ color: 0x0a2419, roughness: 0.6 });
  const sub = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.0012, 0.04), [subSide, subSide, subTop, subSide, subSide, subSide]);
  group.add(sub);
  // decoupling capacitors on the substrate, in rows beside the dies
  const caps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0009, 0.0005, 0.0005), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, metalness: 0.5, roughness: 0.4 }), 48);
  const cm = new THREE.Matrix4(), capX = [-0.0172, 0.002, 0.0172]; // left edge, between I/O die and core dies, right edge
  for (let i = 0; i < 48; i++) { cm.makeTranslation(capX[Math.floor(i / 16)], 0.00085, -0.0165 + (i % 16) * 0.0022); caps.setMatrixAt(i, cm); }
  group.add(caps);
  const side = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.3, metalness: 0.4 });
  const die = (w: number, d: number, x: number, z: number, map: THREE.Texture) => {
    const top = new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.5, iridescenceIOR: 1.6 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0008, d), [side, side, top, side, side, side]);
    m.position.set(x, 0.001, z); group.add(m);
  };
  const ccd = ccdTex();
  die(0.008, 0.011, 0.01, -0.008, ccd);
  die(0.008, 0.011, 0.01, 0.008, ccd);
  die(0.012, 0.018, -0.008, 0, iodTex());
  // gold contact pads underneath (LGA socket side)
  const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.0006, 0.0002, 0.0006), new THREE.MeshStandardMaterial({ color: 0xd4a640, metalness: 1, roughness: 0.25 }), 60 * 60);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 3600; i++) pads.setMatrixAt(i, m4.makeTranslation(-0.0195 + (i % 60) * 0.00066, -0.0007, -0.0195 + Math.floor(i / 60) * 0.00066));
  group.add(pads);

  if (showcase) {
    // motherboard under the socket
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.0016, 0.13), new THREE.MeshStandardMaterial({ map: pcbTex(), roughness: 0.55, metalness: 0.2 }));
    board.position.y = -0.0035; group.add(board);
    // LGA socket: black body with a steel load frame and lever
    const steel = new THREE.MeshStandardMaterial({ color: 0xb8bec6, metalness: 0.95, roughness: 0.22 });
    const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5 });
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, yy: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, yy, z); group.add(o); return o; };
    box(0.048, 0.002, 0.048, black, 0, -0.0018, 0);
    for (const [w, d, x, z] of [[0.054, 0.004, 0, -0.025], [0.054, 0.004, 0, 0.025], [0.004, 0.046, -0.025, 0], [0.004, 0.046, 0.025, 0]] as const) box(w, 0.0012, d, steel, x, 0.0002, z);
    const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.05, 12), steel);
    lever.rotation.x = Math.PI / 2; lever.position.set(0.029, 0.0004, 0); group.add(lever);
    // the heat-spreader lid, lifted off and floating beside the chip (exploded view)
    const lidTop = new THREE.MeshPhysicalMaterial({ map: lidTex(), metalness: 0.9, roughness: 0.18, clearcoat: 0.5 });
    const lidSide = new THREE.MeshStandardMaterial({ color: 0xc4c9cf, metalness: 0.95, roughness: 0.2 });
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.003, 0.034), [lidSide, lidSide, lidTop, lidSide, lidSide, lidSide]);
    lid.position.set(0.04, 0.016, -0.036); lid.rotation.set(0.35, -0.3, 0.1); group.add(lid);
  }

  const y = 0.0016, flow: THREE.Vector3[][] = [];
  for (const mz of [-0.006, 0.006]) for (const cz of [-0.008, 0.008]) for (const cx of [0.0075, 0.0125]) {
    // DDR5 channel at the package edge → memory controller → fabric → core die → a core
    flow.push([v(-0.02, y, mz), v(-0.008, y, mz * 1.2), v(-0.008, y, 0), v(0.002, y, cz * 0.5), v(0.01, y, cz), v(cx, y, cz + (cx > 0.01 ? 0.003 : -0.003))]);
  }
  flow.push([v(-0.008, y, 0.02), v(-0.008, y, 0.006), v(-0.008, y, 0)]); // PCIe devices → I/O die
  return { group, flow };
}
