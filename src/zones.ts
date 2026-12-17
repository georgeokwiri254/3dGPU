import * as THREE from 'three';
import { buildCard, buildRetailBox, CARD_W, type Card } from './gpucard.ts';
import {
  evalFor, dcStats, MEMS, rackSlots, MODELS, NODES, GPUS_PER_RACK, money,
  type Game, type Design, type Product,
} from './sim.ts';

/** World positions of the three process areas (the GPU architecture office sits at the origin). */
export const FAB = new THREE.Vector3(40, 0, 0);
export const DC = new THREE.Vector3(-40, 0, 0);
export const LAB = new THREE.Vector3(0, 0, -40);

export interface ZoneCtx {
  scene: THREE.Scene;
  add: (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, parent?: THREE.Object3D) => THREE.Mesh;
  neonMat: (color: number, intensity?: number) => THREE.Material;
  ledTex: THREE.Texture;
  screenTex: THREE.Texture;
  label: (html: string, color: number) => { obj: THREE.Object3D; el: HTMLDivElement };
}

const CYAN = 0x00e5ff, MAGENTA = 0xff2bd6, AMBER = 0xffb347, ACID = 0xb6ff00;
const tileTexture = (base: string, line: string, dots: boolean) => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = line; g.lineWidth = 3; g.strokeRect(1, 1, 254, 254);
  if (dots) { g.fillStyle = line; for (let x = 16; x < 256; x += 22) for (let y = 16; y < 256; y += 22) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); } }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(40, 30); // 0.6 m raised-floor tiles
  t.anisotropy = 8;
  return t;
};

export function buildZones(ctx: ZoneCtx) {
  const { scene, add, neonMat } = ctx;
  const root = (at: THREE.Vector3) => { const g = new THREE.Group(); g.position.copy(at); scene.add(g); return g; };
  const std = (color: number, roughness = 0.5, metalness = 0.2) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

  // ================= Chip manufacturing: cleanroom under amber lithography light =================
  const fab = root(FAB);
  add(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ map: tileTexture('#5a5d62', '#2e3136', true), roughness: 0.3, metalness: 0.1 }), 0, 0.001, 0, fab).rotation.x = -Math.PI / 2;
  const whitePanel = std(0x3a3d42, 0.3, 0.2); // dark cleanroom panels: the amber light does the work
  add(new THREE.BoxGeometry(24, 5, 0.2), whitePanel, 0, 2.5, -9, fab);
  add(new THREE.BoxGeometry(0.2, 5, 18), whitePanel, 12, 2.5, 0, fab);
  add(new THREE.BoxGeometry(24, 0.05, 0.05), neonMat(AMBER, 2), 0, 4.9, -8.88, fab);
  for (let x = -9; x <= 9; x += 6) add(new THREE.BoxGeometry(4, 0.06, 1.2), neonMat(0xffd27a, 0.9), x, 5.2, -1, fab); // ceiling light panels
  const fabLight = new THREE.PointLight(AMBER, 30, 28, 1.5);
  fabLight.position.set(0, 6, 0);
  fab.add(fabLight);
  let producing = false;
  const fabTag = ctx.label('', AMBER);
  fabTag.obj.position.set(0, 4.3, -6);
  fab.add(fabTag.obj);

  const machineGroup = new THREE.Group();
  fab.add(machineGroup);
  let machineCount = -1;
  const machineSpot = (i: number) => new THREE.Vector3(-8 + (i % 5) * 4, 0, i < 5 ? -4.5 : 1.5);
  function syncMachines(n: number) {
    if (n === machineCount) return;
    machineCount = n;
    machineGroup.clear();
    for (let i = 0; i < n; i++) {
      const p = machineSpot(i), m = new THREE.Group();
      m.position.copy(p);
      add(new THREE.BoxGeometry(2.8, 2.2, 1.8), whitePanel, 0, 1.1, 0, m);                                     // scanner body
      add(new THREE.BoxGeometry(1.2, 0.5, 0.02), new THREE.MeshBasicMaterial({ map: ctx.screenTex, toneMapped: false }), -0.5, 1.5, 0.91, m); // HMI screen
      add(new THREE.BoxGeometry(0.9, 0.9, 0.05), std(0x16181c, 0.1, 0.6), 0.8, 1.2, 0.9, m);                   // wafer load port window
      add(new THREE.BoxGeometry(2.8, 0.06, 0.06), neonMat(i % 3 ? ACID : AMBER, 2), 0, 2.21, 0.9, m);          // status light
      add(new THREE.BoxGeometry(0.5, 0.5, 1.6), std(0xbfc3c8, 0.4, 0.4), 1.6, 0.25, 0, m);                      // pump module
      machineGroup.add(m);
    }
  }
  // overhead hoist transport (OHT) rails with FOUP wafer pods
  for (const z of [-2.9, 3.1]) add(new THREE.BoxGeometry(22, 0.12, 0.25), std(0x8a8f96, 0.3, 0.8), 0, 3.4, z, fab);
  const foups: { mesh: THREE.Object3D; z: number; t: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const pod = new THREE.Group();
    add(new THREE.BoxGeometry(0.38, 0.34, 0.38), std(0xdde1e6, 0.3, 0.2), 0, 0, 0, pod);
    add(new THREE.BoxGeometry(0.39, 0.05, 0.39), neonMat(i % 2 ? CYAN : AMBER, 1.5), 0, -0.1, 0, pod);
    pod.position.y = 3.1;
    fab.add(pod);
    foups.push({ mesh: pod, z: i % 2 ? 3.1 : -2.9, t: i / 8 });
  }
  // wafer map: dies coloured by the current design's yield
  const waferCanvas = document.createElement('canvas');
  waferCanvas.width = waferCanvas.height = 512;
  const wg = waferCanvas.getContext('2d')!;
  const waferTex = new THREE.CanvasTexture(waferCanvas);
  waferTex.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.CylinderGeometry(0.15, 0.25, 1.2, 24), std(0x2a2d33, 0.3, 0.8), -9.3, 0.6, 7.4, fab);
  const wafer = add(new THREE.CylinderGeometry(1.1, 1.1, 0.02, 96), new THREE.MeshPhysicalMaterial({ map: waferTex, metalness: 0.5, roughness: 0.15, iridescence: 1, iridescenceIOR: 1.5 }), -9.3, 2.4, 7.4, fab);
  wafer.rotation.x = Math.PI / 2.4;
  const waferTag = ctx.label('', ACID);
  waferTag.obj.position.set(-9.3, 3.8, 7.4);
  fab.add(waferTag.obj);
  let lastWaferKey = '';
  function drawWafer(dieMm2: number, yieldRate: number) {
    const key = `${dieMm2.toFixed(0)}|${yieldRate.toFixed(3)}`;
    if (key === lastWaferKey) return;
    lastWaferKey = key;
    wg.fillStyle = '#1a1d22'; wg.fillRect(0, 0, 512, 512);
    wg.save(); wg.beginPath(); wg.arc(256, 256, 250, 0, Math.PI * 2); wg.clip();
    wg.fillStyle = '#6d7684'; wg.fillRect(0, 0, 512, 512);
    const die = Math.max(8, (Math.sqrt(dieMm2) / 300) * 512); // 300 mm wafer
    let k = 0;
    for (let y = 6; y < 506; y += die) for (let x = 6; x < 506; x += die) {
      const cx = x + die / 2 - 256, cy = y + die / 2 - 256;
      if (cx * cx + cy * cy > 240 * 240) continue;
      const h = Math.sin(++k * 91.7) * 43758.5453, bad = h - Math.floor(h) > yieldRate; // uniform hash, so red share = 1 - yield
      wg.fillStyle = bad ? '#ff3b5c' : '#3ddc84';
      wg.globalAlpha = 0.85; wg.fillRect(x + 1, y + 1, die - 2, die - 2); wg.globalAlpha = 1;
    }
    wg.restore();
    waferTex.needsUpdate = true;
  }

  // ================= GPU assembly line: bare board → GPU + memory → reflow → cooler → test → box =================
  const LINE_Z = 4.7, X0 = -10, X1 = 9.4, BELT_Y = 0.85, CARD_S = 3.2;
  const P_AND_P = -6, OVEN = -2.2, COOLER = 1.8, TEST = 5.2, BOXING = 8;
  const beltCanvas = document.createElement('canvas');
  beltCanvas.width = beltCanvas.height = 64;
  const bg = beltCanvas.getContext('2d')!;
  bg.fillStyle = '#121417'; bg.fillRect(0, 0, 64, 64);
  bg.fillStyle = '#262a31'; bg.fillRect(0, 0, 6, 64);
  const beltTex = new THREE.CanvasTexture(beltCanvas);
  beltTex.wrapS = beltTex.wrapT = THREE.RepeatWrapping;
  beltTex.repeat.set(40, 1);
  const steel = std(0xaeb4bc, 0.3, 0.9), darkSteel = std(0x23262b, 0.4, 0.7);
  add(new THREE.BoxGeometry(X1 - X0 + 1.2, 0.05, 0.95), new THREE.MeshStandardMaterial({ map: beltTex, roughness: 0.85 }), (X0 + X1) / 2, BELT_Y - 0.03, LINE_Z, fab);
  for (const dz of [-0.52, 0.52]) add(new THREE.BoxGeometry(X1 - X0 + 1.2, 0.12, 0.08), steel, (X0 + X1) / 2, BELT_Y - 0.04, LINE_Z + dz, fab);
  for (let x = X0; x <= X1; x += 2.4) for (const dz of [-0.45, 0.45]) add(new THREE.BoxGeometry(0.08, BELT_Y - 0.1, 0.08), darkSteel, x, (BELT_Y - 0.1) / 2, LINE_Z + dz, fab);
  const stationTag = (x: number, html: string, color: number) => { const t = ctx.label(html, color); t.obj.position.set(x, 2.75, LINE_Z); fab.add(t.obj); return t; };
  const gantry = (x: number, color: number) => { // two posts, a beam and a moving head
    for (const dz of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.12, 1.5, 0.12), steel, x, BELT_Y + 0.75, LINE_Z + dz, fab);
    add(new THREE.BoxGeometry(0.16, 0.16, 1.6), darkSteel, x, BELT_Y + 1.5, LINE_Z, fab);
    add(new THREE.BoxGeometry(0.17, 0.03, 1.6), neonMat(color, 1.6), x, BELT_Y + 1.59, LINE_Z, fab);
    const head = new THREE.Group();
    head.position.set(x, BELT_Y + 1.15, LINE_Z);
    add(new THREE.BoxGeometry(0.26, 0.5, 0.26), std(0xd9dde2, 0.3, 0.6), 0, 0, 0, head);
    add(new THREE.CylinderGeometry(0.02, 0.03, 0.25, 12), steel, 0, -0.37, 0, head);
    fab.add(head);
    return head;
  };
  const ppHead = gantry(P_AND_P, CYAN);
  stationTag(P_AND_P, '<b>1 · PICK &amp; PLACE</b><span>GPU + memory onto the board</span>', CYAN);
  // reflow oven: a tunnel with a glowing interior
  add(new THREE.BoxGeometry(2.6, 0.14, 1.2), darkSteel, OVEN, BELT_Y + 0.62, LINE_Z, fab);
  for (const dz of [-0.56, 0.56]) add(new THREE.BoxGeometry(2.6, 0.62, 0.08), darkSteel, OVEN, BELT_Y + 0.3, LINE_Z + dz, fab);
  add(new THREE.BoxGeometry(2.5, 0.02, 1.0), neonMat(0xff6a1a, 1.4), OVEN, BELT_Y + 0.54, LINE_Z, fab);
  add(new THREE.BoxGeometry(2.6, 0.04, 0.02), neonMat(0xff6a1a, 2), OVEN, BELT_Y + 0.4, LINE_Z + 0.61, fab);
  const ovenLight = new THREE.PointLight(0xff6a1a, 3, 3, 2);
  ovenLight.position.set(OVEN, BELT_Y + 0.3, LINE_Z);
  fab.add(ovenLight);
  stationTag(OVEN, '<b>2 · REFLOW OVEN</b><span>solder melts at 245 °C</span>', 0xff6a1a);
  const coolerHead = gantry(COOLER, MAGENTA);
  stationTag(COOLER, '<b>3 · COOLER MOUNT</b><span>heatsink, fans, backplate</span>', MAGENTA);
  // burn-in test arch with a sweeping scan light
  for (const dz of [-0.62, 0.62]) add(new THREE.BoxGeometry(0.18, 1.2, 0.18), darkSteel, TEST, BELT_Y + 0.6, LINE_Z + dz, fab);
  add(new THREE.BoxGeometry(0.4, 0.18, 1.42), darkSteel, TEST, BELT_Y + 1.2, LINE_Z, fab);
  const scan = add(new THREE.BoxGeometry(0.03, 0.02, 1.1), neonMat(ACID, 3), TEST, BELT_Y + 1.08, LINE_Z, fab);
  stationTag(TEST, '<b>4 · BURN-IN TEST</b><span>stress test at full power</span>', ACID);
  // boxing machine
  add(new THREE.BoxGeometry(1.0, 0.25, 1.25), std(0x3a3e45, 0.35, 0.4), BOXING, BELT_Y + 0.95, LINE_Z, fab);
  for (const dz of [-0.6, 0.6]) add(new THREE.BoxGeometry(1.0, 0.95, 0.06), std(0x3a3e45, 0.35, 0.4), BOXING, BELT_Y + 0.45, LINE_Z + dz, fab);
  add(new THREE.BoxGeometry(1.02, 0.03, 0.03), neonMat(AMBER, 2), BOXING, BELT_Y + 1.08, LINE_Z + 0.63, fab);
  stationTag(BOXING, '<b>5 · BOXING</b><span>retail box, sealed</span>', AMBER);
  // finished goods pallet
  const PALLET = new THREE.Vector3(10.6, 0, LINE_Z);
  add(new THREE.BoxGeometry(1.2, 0.14, 1.2), std(0x6b4a2b, 0.85, 0), PALLET.x, 0.07, PALLET.z, fab);
  const stack = new THREE.Group();
  fab.add(stack);
  const goodsTag = ctx.label('', ACID);
  goodsTag.obj.position.set(PALLET.x, 2.75, PALLET.z);
  fab.add(goodsTag.obj);
  const lineTag = ctx.label('', CYAN);
  lineTag.obj.position.set(X0 + 0.5, 3.5, LINE_Z);
  fab.add(lineTag.obj);

  // cards riding the belt; each shows the parts it has received so far
  const BELT_SPEED = 0.45; // m/s
  let lineCards: { card: Card; holder: THREE.Group; box: THREE.Mesh; x: number }[] = [];
  let lineKey = '', stackKey = '';
  function syncLine(d: Design, name: string) {
    const key = JSON.stringify(d) + name;
    if (key === lineKey) return;
    lineKey = key;
    for (const c of lineCards) fab.remove(c.holder);
    lineCards = [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const card = buildCard(d), holder = new THREE.Group(), box = buildRetailBox(name);
      holder.add(card.group, box);
      box.position.y = 0.035;
      holder.scale.setScalar(CARD_S);
      holder.position.set(X0 + ((X1 - X0) * i) / n, BELT_Y + 0.005 * CARD_S, LINE_Z);
      fab.add(holder);
      lineCards.push({ card, holder, box, x: holder.position.x });
    }
  }
  function syncStack(units: number, name: string) {
    const boxes = Math.min(24, Math.round(Math.log10(1 + units) * 4));
    const key = `${boxes}|${name}`;
    if (key === stackKey) return;
    stackKey = key;
    stack.clear();
    const proto = buildRetailBox(name);
    for (let i = 0; i < boxes; i++) {
      const b = proto.clone();
      b.scale.multiplyScalar(2.6);
      const layer = Math.floor(i / 3), slot = i % 3;
      b.position.set(PALLET.x, 0.14 + 0.075 * 2.6 * (layer + 0.5), PALLET.z + (slot - 1) * 0.17 * 2.6 * 1.02);
      b.rotation.y = Math.PI / 2 * 0 + (layer % 2 ? 0.02 : -0.02);
      stack.add(b);
    }
  }

  // ---- showroom: every launched product on a rotating pedestal ----
  const SHOW_Z = 7.7, SHOW_S = 5;
  const showroom = new THREE.Group();
  fab.add(showroom);
  let showCards: { card: Card; holder: THREE.Group; phase: number }[] = [];
  let showKey = '';
  function syncShowroom(items: { name: string; design: Design; html: string }[]) {
    const key = JSON.stringify(items);
    if (key === showKey) return;
    showKey = key;
    showroom.clear();
    showCards = [];
    items.forEach((it, i) => {
      const x = (i - (items.length - 1) / 2) * 3.4;
      add(new THREE.CylinderGeometry(0.55, 0.65, 1.0, 40), std(0x111317, 0.3, 0.8), x, 0.5, SHOW_Z, showroom);
      add(new THREE.TorusGeometry(0.56, 0.012, 8, 64), neonMat(i % 2 ? MAGENTA : CYAN, 2.2), x, 1.0, SHOW_Z, showroom).rotation.x = Math.PI / 2;
      const card = buildCard(it.design), holder = new THREE.Group();
      card.group.rotation.x = Math.PI / 2; // stand it up: fans face the visitor, PCIe edge down
      holder.add(card.group);
      holder.scale.setScalar(SHOW_S);
      holder.position.set(x, 1.08 + (CARD_W / 2) * SHOW_S, SHOW_Z);
      showroom.add(holder);
      const spot = new THREE.SpotLight(0xffffff, 18, 6, 0.45, 0.6, 1.5);
      spot.position.set(x, 4.2, SHOW_Z + 2);
      spot.target = holder;
      showroom.add(spot);
      const tag = ctx.label(it.html, i % 2 ? MAGENTA : CYAN);
      tag.obj.position.set(x, 2.45, SHOW_Z);
      showroom.add(tag.obj);
      showCards.push({ card, holder, phase: i * 1.7 });
    });
    // "inside the card": the lead design with its cooler removed, on a tilted display
    const x = ((items.length - 1) / 2) * 3.4 + 3.6;
    add(new THREE.BoxGeometry(2.0, 0.9, 1.2), std(0x111317, 0.3, 0.8), x, 0.45, SHOW_Z, showroom);
    add(new THREE.BoxGeometry(2.02, 0.025, 0.025), neonMat(ACID, 0.5), x, 0.9, SHOW_Z + 0.61, showroom); // neon edge only: a lit top would drown the board in bloom
    const bare = buildCard(items[0].design);
    bare.cooler.visible = false;
    bare.group.rotation.x = 0.55; // tilt towards the visitor
    bare.group.scale.setScalar(6);
    bare.group.position.set(x, 1.12, SHOW_Z);
    showroom.add(bare.group);
    const lamp = new THREE.SpotLight(0xffffff, 8, 6, 0.5, 0.5, 1.5);
    lamp.position.set(x, 3.6, SHOW_Z + 1.4);
    lamp.target = bare.group;
    showroom.add(lamp);
    const tag = ctx.label(`<b>INSIDE THE CARD</b><span>${items[0].name}: GPU die, ${MEMS_LABEL(items[0].design)}, power stages</span>`, ACID);
    tag.obj.position.set(x, 2.1, SHOW_Z);
    showroom.add(tag.obj);
  }
  const MEMS_LABEL = (d: Design) => (MEMS[d.mem].hbm ? `${MEMS[d.mem].name} stacks` : `${Math.min(12, d.channels)} ${MEMS[d.mem].name} chips`);
  const segName = { gaming: 'Gaming', training: 'AI training', inference: 'AI inference' } as Record<string, string>;
  const productHtml = (p: Product) => `<b>${p.name}</b><span>${segName[p.seg] ?? p.seg} · ${money(p.price)} · ${p.lastUnits.toLocaleString()} sold last quarter</span>`;

  // ================= Data centre: rows of racks, cold aisles, cooling units =================
  const dc = root(DC);
  add(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ map: tileTexture('#1b1e23', '#2c323b', true), roughness: 0.55, metalness: 0.3 }), 0, 0.001, 0, dc).rotation.x = -Math.PI / 2;
  const dcWall = std(0x0b0d10, 0.6, 0.4);
  add(new THREE.BoxGeometry(24, 5, 0.2), dcWall, 0, 2.5, -9, dc);
  add(new THREE.BoxGeometry(0.2, 5, 18), dcWall, -12, 2.5, 0, dc);
  add(new THREE.BoxGeometry(24, 0.05, 0.05), neonMat(CYAN, 2), 0, 0.03, -8.88, dc);
  add(new THREE.BoxGeometry(0.05, 0.05, 18), neonMat(CYAN, 2), -11.88, 0.03, 0, dc);
  const dcLight = new THREE.PointLight(0x7fd8ff, 35, 26, 1.5);
  dcLight.position.set(0, 6, 1);
  dc.add(dcLight);
  const dcTag = ctx.label('', CYAN);
  dcTag.obj.position.set(0, 4.3, -6);
  dc.add(dcTag.obj);
  const rackFront = new THREE.MeshStandardMaterial({ color: 0x0a0c10, emissive: 0xffffff, emissiveMap: ctx.ledTex, emissiveIntensity: 2.2, roughness: 0.4, metalness: 0.6 });
  const rackBody = std(0x111318, 0.35, 0.8);
  const RACK_ROWS = [-6, -3.6, 0.4, 2.8];  // facing pairs share a cold aisle
  const rackSpot = (i: number) => new THREE.Vector3(-9 + (i % 12) * 0.75 + (i % 12 >= 6 ? 1.6 : 0), 0, RACK_ROWS[Math.floor(i / 12) % 4]);
  for (const z of RACK_ROWS) add(new THREE.BoxGeometry(10.6, 0.08, 0.3), std(0xc9a227, 0.5, 0.6), -4.4, 2.55, z, dc); // cable trays
  const rackGroup = new THREE.Group(), slotGroup = new THREE.Group(), coolerGroup = new THREE.Group();
  dc.add(rackGroup, slotGroup, coolerGroup);
  let rackKey = '';
  function syncRacks(racks: number, slots: number, coolers: number) {
    const key = `${racks}|${slots}|${coolers}`;
    if (key === rackKey) return;
    rackKey = key;
    rackGroup.clear(); slotGroup.clear(); coolerGroup.clear();
    for (let i = 0; i < Math.min(slots, 48); i++) {
      const p = rackSpot(i), facing = Math.floor(i / 12) % 2 ? Math.PI : 0;
      if (i < racks) {
        const r = new THREE.Group();
        r.position.copy(p); r.rotation.y = facing;
        add(new THREE.BoxGeometry(0.6, 2.0, 1.0), rackBody, 0, 1.0, 0, r);
        add(new THREE.PlaneGeometry(0.52, 1.85), rackFront, 0, 1.0, 0.51, r);
        add(new THREE.BoxGeometry(0.6, 0.03, 0.03), neonMat(CYAN, 1.6), 0, 2.01, 0.5, r);
        rackGroup.add(r);
      } else {
        const m = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.6, 1.0)), new THREE.LineBasicMaterial({ color: 0x1d4a55 }));
        m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.01, p.z);
        slotGroup.add(m);
      }
    }
    for (let i = 0; i < coolers; i++) { // CRAH cooling units along the back wall
      const c = new THREE.Group();
      c.position.set(3 + i * 1.6, 0, -8.3);
      add(new THREE.BoxGeometry(1.3, 2.3, 0.9), std(0x8d939b, 0.35, 0.7), 0, 1.15, 0, c);
      for (const y of [0.7, 1.6]) add(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 32), neonMat(0x2b8cff, 0.8), 0, y, 0.46, c).rotation.x = Math.PI / 2;
      coolerGroup.add(c);
    }
  }

  // ================= AI training lab: a neural network hologram =================
  const lab = root(LAB);
  add(new THREE.PlaneGeometry(24, 18), new THREE.MeshStandardMaterial({ map: tileTexture('#0d0f13', '#1d2129', false), roughness: 0.35, metalness: 0.4 }), 0, 0.001, 0, lab).rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(24, 6, 0.2), std(0x07080a, 0.6, 0.4), 0, 3, -9, lab);
  add(new THREE.BoxGeometry(24, 0.05, 0.05), neonMat(MAGENTA, 2), 0, 0.03, -8.88, lab);
  add(new THREE.CylinderGeometry(3.2, 3.4, 0.25, 64), std(0x111318, 0.3, 0.9), 0, 0.125, -1, lab);
  add(new THREE.TorusGeometry(3.25, 0.03, 8, 128), neonMat(MAGENTA, 2), 0, 0.26, -1, lab).rotation.x = Math.PI / 2;
  const labLight = new THREE.PointLight(MAGENTA, 25, 20, 1.5);
  labLight.position.set(0, 5, 2);
  lab.add(labLight);
  const labCanvas = document.createElement('canvas');
  labCanvas.width = 1024; labCanvas.height = 384;
  const lg = labCanvas.getContext('2d')!;
  const labTex = new THREE.CanvasTexture(labCanvas);
  labTex.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.PlaneGeometry(9, 3.4), new THREE.MeshBasicMaterial({ map: labTex, toneMapped: false }), 0, 3.4, -8.85, lab);
  const net = new THREE.Group();
  net.position.set(0, 2.4, -1);
  lab.add(net);
  const pulseGeo = new THREE.SphereGeometry(0.05, 8, 8);
  const pulses: { mesh: THREE.Mesh; a: THREE.Vector3; b: THREE.Vector3; t: number }[] = [];
  let edges: [THREE.Vector3, THREE.Vector3][] = [];
  let netTier = -2;
  function buildNet(tier: number) {
    if (tier === netTier) return;
    netTier = tier;
    net.clear();
    const layers = [5, 8, 10, 8, 5].map(n => n + Math.max(0, tier) * 2);
    if (tier >= 2) layers.splice(2, 0, layers[2]);
    const nodes: THREE.Vector3[][] = layers.map((n, li) => Array.from({ length: n }, (_, i) =>
      new THREE.Vector3((li - (layers.length - 1) / 2) * 1.1, ((i - (n - 1) / 2) / Math.max(1, n - 1)) * 2.6, Math.sin(i * 1.7 + li) * 0.4)));
    const all = nodes.flat();
    const nodeMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 16, 12), neonMat(CYAN, 2.5), all.length);
    all.forEach((p, i) => nodeMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
    net.add(nodeMesh);
    edges = [];
    const pos: number[] = [];
    for (let l = 0; l + 1 < nodes.length; l++) for (const a of nodes[l]) for (const b of nodes[l + 1]) { edges.push([a, b]); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    net.add(new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: MAGENTA, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false })));
    pulses.length = 0;
    for (let i = 0; i < 40; i++) {
      const mesh = new THREE.Mesh(pulseGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      net.add(mesh);
      const [a, b] = edges[Math.floor(Math.random() * edges.length)];
      pulses.push({ mesh, a, b, t: Math.random() });
    }
  }
  const modelGroup = new THREE.Group();
  lab.add(modelGroup);
  let modelKey = '';
  const TIER_COLORS = [CYAN, ACID, MAGENTA, 0xffc857];
  function syncModels(models: { tier: number }[]) {
    const key = models.map(m => m.tier).join(',');
    if (key === modelKey) return;
    modelKey = key;
    modelGroup.clear();
    models.slice(-8).forEach((m, i) => { // deployed models: glowing cores on pedestals
      const x = -9 + (i % 4) * 1.4 + (i >= 4 ? 13.8 : 0);
      add(new THREE.CylinderGeometry(0.3, 0.35, 1, 24), std(0x15171b, 0.3, 0.9), x, 0.5, 4, modelGroup);
      add(new THREE.IcosahedronGeometry(0.22 + m.tier * 0.05, 1), neonMat(TIER_COLORS[m.tier], 1.8), x, 1.4, 4, modelGroup);
    });
  }
  let training = false, trainSpeed = 0;
  function drawLab(g: Game) {
    lg.fillStyle = '#020306'; lg.fillRect(0, 0, 1024, 384);
    lg.strokeStyle = '#ff2bd6'; lg.lineWidth = 3; lg.strokeRect(5, 5, 1014, 374);
    lg.font = '600 30px Bahnschrift, "Segoe UI", sans-serif'; lg.fillStyle = '#ff2bd6';
    lg.fillText('AI TRAINING // CLUSTER', 26, 48);
    const run = g.ai.run, st = dcStats(g);
    lg.font = '22px Bahnschrift, sans-serif'; lg.fillStyle = '#8aa0b5';
    lg.fillText(`Training compute: ${st.train.toFixed(0)} TFLOPS · ${Math.round(g.dc.trainShare * 100)}% of ${st.racks} racks`, 26, 90);
    if (run) {
      const f = Math.min(1, run.progress / MODELS[run.tier].compute);
      lg.fillStyle = '#e8f6ff'; lg.font = '600 26px Bahnschrift, sans-serif'; lg.fillText(MODELS[run.tier].name, 26, 140);
      lg.fillStyle = '#2a0f24'; lg.fillRect(26, 156, 460, 18); lg.fillStyle = '#ff2bd6'; lg.fillRect(26, 156, 460 * f, 18);
      lg.strokeStyle = '#b6ff00'; lg.lineWidth = 3; lg.beginPath(); // loss curve so far
      for (let i = 0; i <= 100 * f; i++) { const x = 540 + i * 4.4, y = 140 + 190 * Math.exp(-i / 22) * (1 + 0.08 * Math.sin(i * 1.3)); i ? lg.lineTo(x, y) : lg.moveTo(x, y); }
      lg.stroke(); lg.fillStyle = '#b6ff00'; lg.font = '18px Bahnschrift, sans-serif'; lg.fillText('LOSS', 540, 128);
    } else { lg.fillStyle = '#5b6b7b'; lg.font = '24px Bahnschrift, sans-serif'; lg.fillText('No training run. Open the AI Training tab to start one.', 26, 150); }
    lg.fillStyle = '#8aa0b5'; lg.font = '20px Bahnschrift, sans-serif';
    lg.fillText(`Deployed models: ${g.ai.models.length}`, 26, 330);
    labTex.needsUpdate = true;
  }

  return {
    update(g: Game, d: Design) {
      syncMachines(2 + 2 * g.upgrades.fab);
      const s = evalFor(g, d);
      drawWafer(s.area, s.yieldRate);
      const lead = g.products[0];
      syncLine(lead?.design ?? d, lead?.name ?? 'Prototype');
      const units = g.products.reduce((a, p) => a + p.lastUnits, 0);
      syncStack(units, lead?.name ?? 'Prototype');
      producing = !!lead;
      lineTag.el.innerHTML = `<b>GPU ASSEMBLY LINE</b><span>${lead ? `building ${lead.name}` : 'prototype run: launch a chip to start production'}</span>`;
      goodsTag.el.innerHTML = `<b>FINISHED GOODS</b><span>${units.toLocaleString()} cards shipped last quarter</span>`;
      syncShowroom(g.products.length
        ? g.products.map(p => ({ name: p.name, design: p.design, html: productHtml(p) }))
        : [{ name: 'Prototype', design: d, html: '<b>PROTOTYPE</b><span>your current design · launch it to sell</span>' }]);
      fabTag.el.innerHTML = `<b>CHIP FAB · ${g.upgrades.fab ? `${g.upgrades.fab} own line${g.upgrades.fab > 1 ? 's' : ''}` : 'foundry partner'}</b><span>${NODES[d.node].name} wafer · yield ${(s.yieldRate * 100).toFixed(0)}% · ${money(s.unitCost)} per GPU</span>`;
      waferTag.el.innerHTML = `<b>WAFER MAP</b><span>${Math.floor(s.diesPerWafer * s.yieldRate)} good of ${s.diesPerWafer} dies</span>`;
      const st = dcStats(g);
      syncRacks(st.racks, rackSlots(g), 1 + g.upgrades.cooling);
      dcTag.el.innerHTML = `<b>DATA HALL · ${st.racks}/${rackSlots(g)} racks · ${st.racks * GPUS_PER_RACK} GPUs</b><span>rent ${money(st.rent)}/q · power ${money(st.power)}/q</span>`;
      const top = g.ai.run?.tier ?? g.ai.models.reduce((a, m) => Math.max(a, m.tier), -1);
      buildNet(top);
      syncModels(g.ai.models);
      training = !!g.ai.run;
      trainSpeed = Math.min(3, 0.3 + st.train / 400);
      drawLab(g);
    },
    animate(dt: number, t: number) {
      const speed = producing ? BELT_SPEED : BELT_SPEED * 0.4;
      beltTex.offset.x -= (dt * speed * 40) / (X1 - X0 + 1.2);
      for (const c of lineCards) {
        c.x += dt * speed;
        if (c.x > X1) c.x = X0;
        c.holder.position.x = c.x;
        c.card.pkg.visible = c.x > P_AND_P;
        c.card.cooler.visible = c.x > COOLER;
        c.box.visible = c.x > BOXING;
        c.card.group.visible = c.x < BOXING + 0.3; // inside the box from here on
        if (c.card.cooler.visible && Math.abs(c.x - TEST) < 0.8) c.card.spin(dt); // fans spin up during the test
      }
      ppHead.position.z = LINE_Z + Math.sin(t * 2.2) * 0.45;
      ppHead.position.y = BELT_Y + 1.15 + Math.max(0, Math.sin(t * 4.4)) * -0.25;
      coolerHead.position.y = BELT_Y + 1.15 + Math.max(0, Math.sin(t * 1.6)) * -0.3;
      scan.position.x = TEST + Math.sin(t * 3) * 0.3;
      for (const s of showCards) {
        s.holder.rotation.y = Math.sin(t * 0.35 + s.phase) * 0.7;
        s.card.spin(dt * 0.6);
      }
      for (const f of foups) {
        f.t = (f.t + dt * 0.05) % 1;
        f.mesh.position.set(-10.5 + f.t * 21, 3.1 + Math.max(0, Math.sin(f.t * Math.PI * 10)) * -0.4, f.z); // dips at each tool
      }
      net.rotation.y = Math.sin(t * 0.2) * 0.35;
      for (const p of pulses) {
        p.t += dt * (training ? trainSpeed : 0.15);
        if (p.t >= 1) { p.t = 0; [p.a, p.b] = edges[Math.floor(Math.random() * edges.length)]; }
        p.mesh.position.lerpVectors(p.a, p.b, p.t);
      }
    },
  };
}
