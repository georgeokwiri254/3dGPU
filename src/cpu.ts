import * as THREE from 'three';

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

export function buildCpu() {
  const group = new THREE.Group(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const sub = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.0012, 0.04), new THREE.MeshStandardMaterial({ color: 0x1d4a2a, roughness: 0.6 }));
  group.add(sub);
  const side = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.3, metalness: 0.4 });
  const die = (w: number, d: number, x: number, z: number, map: THREE.Texture) => {
    const top = new THREE.MeshPhysicalMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.25, clearcoat: 1, iridescence: 0.35 });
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

  const y = 0.0016, flow: THREE.Vector3[][] = [];
  for (const mz of [-0.006, 0.006]) for (const cz of [-0.008, 0.008]) for (const cx of [0.0075, 0.0125]) {
    // DDR5 channel at the package edge → memory controller → fabric → core die → a core
    flow.push([v(-0.02, y, mz), v(-0.008, y, mz * 1.2), v(-0.008, y, 0), v(0.002, y, cz * 0.5), v(0.01, y, cz), v(cx, y, cz + (cx > 0.01 ? 0.003 : -0.003))]);
  }
  flow.push([v(-0.008, y, 0.02), v(-0.008, y, 0.006), v(-0.008, y, 0)]); // PCIe devices → I/O die
  return { group, flow };
}
