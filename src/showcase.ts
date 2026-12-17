// Showroom models (real size, metres) for the product viewer. Each one lists hotspots, the parts you can tap
// to learn what they do, and flows, the paths data (or power, or coolant) takes between them.
import * as THREE from 'three';
import { pcbTex } from './gpucard.ts';
import { buildHumanoid } from './robot.ts';
import { makeItem } from './items.ts';

export interface Spot { at: THREE.Vector3; name: string; text: string }
export interface Show { obj: THREE.Object3D; spots: Spot[]; flows: THREE.Vector3[][]; cam: THREE.Vector3; target: THREE.Vector3; spec: string }

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const S = (x: number, y: number, z: number, name: string, text: string): Spot => ({ at: v(x, y, z), name, text });
const mat = (color: number, metal = 0.3, rough = 0.5) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
const glow = (color: number, k = 2) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
const M = {
  black: mat(0x0d0f12, 0.4, 0.45), dark: mat(0x1b1f25, 0.5, 0.4), steel: mat(0xb9c0c8, 0.95, 0.22), alu: mat(0x8d949c, 0.85, 0.3),
  gold: mat(0xd4a640, 1, 0.25), copper: mat(0xc47a45, 1, 0.3), white: mat(0xdfe3e8, 0.1, 0.5), blue: mat(0x1f6fd1, 0.3, 0.35), red: mat(0xc8323c, 0.3, 0.35),
  chip: mat(0x16181c, 0.2, 0.3), green: mat(0x0f3d2a, 0.1, 0.6), pcb: new THREE.MeshStandardMaterial({ map: pcbTex(), roughness: 0.55, metalness: 0.2 }),
};
function box(p: THREE.Object3D, w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); p.add(o); return o;
}
function cyl(p: THREE.Object3D, r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 24) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m); o.position.set(x, y + h / 2, z); p.add(o); return o;
}
function fan(p: THREE.Object3D, r: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z', ring = 0xff2bd6) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.08, 8, 32), glow(ring, 1.4)); g.add(frame);
  const hub = new THREE.Mesh(new THREE.CircleGeometry(r * 0.28, 20), M.dark); g.add(hub);
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(r * 0.7, r * 0.22), M.dark); b.position.set(Math.cos(i * 0.9) * r * 0.55, Math.sin(i * 0.9) * r * 0.55, 0); b.rotation.z = i * 0.9; b.material.side = THREE.DoubleSide; g.add(b); }
  if (axis === 'x') g.rotation.y = Math.PI / 2; else if (axis === 'y') g.rotation.x = -Math.PI / 2;
  p.add(g); return g;
}

// ---------------------------------------------------------------- ATX motherboard
function moboParts(g: THREE.Group) {
  box(g, 0.305, 0.0016, 0.244, M.pcb, 0, 0, 0);
  const T = 0.0016;
  box(g, 0.058, 0.004, 0.058, M.black, -0.02, T, -0.03);                       // LGA socket
  box(g, 0.045, 0.004, 0.045, M.steel, -0.02, T + 0.004, -0.03);               // CPU heat spreader
  for (let i = 0; i < 4; i++) {                                                // DIMM slots with DDR5 sticks
    box(g, 0.0065, 0.008, 0.135, M.black, 0.05 + i * 0.0095, T, -0.03);
    box(g, 0.0035, 0.03, 0.133, M.dark, 0.05 + i * 0.0095, T + 0.006, -0.03);
    box(g, 0.0036, 0.003, 0.13, glow(0x00e5ff, 1.2), 0.05 + i * 0.0095, T + 0.036, -0.03);
  }
  box(g, 0.022, 0.035, 0.075, M.alu, -0.085, T, -0.03);                        // VRM heatsinks (L-shape round the socket)
  box(g, 0.075, 0.035, 0.022, M.alu, -0.02, T, -0.095);
  for (let i = 0; i < 7; i++) box(g, 0.009, 0.007, 0.009, M.dark, -0.062, T, -0.058 + i * 0.0095); // chokes
  box(g, 0.028, 0.042, 0.13, M.dark, -0.138, T, -0.04);                        // rear I/O shroud
  for (const z of [0.035, 0.09]) { box(g, 0.089, 0.011, 0.008, M.black, -0.045, T, z); box(g, 0.09, 0.0025, 0.0085, M.steel, -0.045, T + 0.011, z); } // PCIe x16 slots
  box(g, 0.08, 0.007, 0.026, M.alu, -0.035, T, 0.062);                         // M.2 SSD heatsink
  box(g, 0.045, 0.012, 0.045, M.alu, 0.075, T, 0.075);                         // chipset heatsink
  box(g, 0.012, 0.016, 0.052, M.white, 0.14, T, -0.02);                        // 24-pin ATX power
  box(g, 0.022, 0.014, 0.01, M.white, -0.1, T, -0.112);                        // 8-pin CPU power
  for (let i = 0; i < 4; i++) box(g, 0.008, 0.009, 0.006, M.black, 0.143, T, 0.05 + i * 0.012); // SATA ports
  cyl(g, 0.01, 0.003, M.steel, 0.03, T, 0.1);                                  // CMOS battery
  box(g, 0.02, 0.003, 0.02, M.alu, -0.12, T, 0.1);                             // audio codec shield
  box(g, 0.008, 0.002, 0.006, M.chip, 0.12, T, 0.112);                          // BIOS flash chip
  box(g, 0.003, 0.002, 0.2, glow(0xff2bd6, 1.5), 0.15, T, 0);                  // RGB edge strip
}
export function motherboard(): Show {
  const g = new THREE.Group(); moboParts(g);
  const y = 0.012, cpu = v(-0.02, y, -0.03), ram = v(0.064, 0.04, -0.03), gpu = v(-0.045, 0.016, 0.035), ssd = v(-0.035, 0.012, 0.062), pch = v(0.075, 0.016, 0.075);
  return {
    obj: g, cam: v(0.16, 0.26, 0.28), target: v(0, 0, 0),
    spec: 'ATX motherboard: LGA socket, 4 × DDR5, PCIe 5.0 x16, M.2 NVMe, Z-series chipset. <b style="color:#00e5ff">Cyan</b> and <b style="color:#ff2bd6">magenta</b> dots are data moving each way.',
    spots: [
      S(-0.02, 0.01, -0.03, 'CPU socket', 'The CPU sits in an LGA socket: ~1,700 spring pins touch pads under the chip. Everything else on the board exists to feed it data and power.'),
      S(0.064, 0.042, -0.03, 'DDR5 memory', 'Four DDR5 sticks on two channels (~90 GB/s). The CPU reads instructions and data here thousands of times faster than from the SSD.'),
      S(-0.045, 0.016, 0.035, 'PCIe 5.0 x16 slot', 'The graphics card plugs in here: 16 lanes straight to the CPU, ~64 GB/s each way. Steel armour stops a heavy GPU tearing it.'),
      S(-0.035, 0.012, 0.062, 'M.2 NVMe SSD', 'Storage on 4 PCIe lanes wired straight to the CPU: ~12 GB/s. Games and the OS load from here into RAM.'),
      S(0.075, 0.016, 0.075, 'Chipset', 'A hub for slower things: SATA drives, extra USB, Wi-Fi, LAN. It talks to the CPU over one fast DMI link.'),
      S(-0.085, 0.04, -0.03, 'VRM: power stages', 'Turns 12 V into ~1.1 V for the CPU at up to 300 A: many phases switching in turn, cooled by these heatsinks.'),
      S(0.14, 0.02, -0.02, '24-pin ATX power', 'Main power from the PSU; the 8-pin connector at the top feeds the CPU\'s VRM.'),
      S(-0.138, 0.045, -0.04, 'Rear I/O', 'USB, 10 Gb LAN, Wi-Fi antennas, audio and the BIOS flashback button: the board\'s connection to the outside world.'),
      S(0.12, 0.004, 0.112, 'BIOS chip', 'Flash memory holding the firmware that wakes the CPU, trains the memory and finds the boot drive.'),
    ],
    flows: [[ram, v(0.03, y, -0.03), cpu], [cpu, v(-0.02, y, 0.0), v(-0.045, y, 0.0), gpu], [cpu, v(-0.035, y, 0.0), ssd], [cpu, v(0.02, y, 0.03), v(0.075, y, 0.05), pch],
      [pch, v(0.14, y, 0.07)], [pch, v(0.02, y, 0.1), v(-0.13, y, 0.1), v(-0.138, 0.03, -0.04)]],
  };
}

// ---------------------------------------------------------------- gaming PC (open side panel)
export function gamingPc(): Show {
  const g = new THREE.Group(), W = 0.23, H = 0.47, D = 0.46;
  box(g, 0.004, H, D, M.black, -W / 2, 0, 0); box(g, W, 0.004, D, M.black, 0, 0, 0); box(g, W, 0.004, D, M.black, 0, H - 0.004, 0); // back wall, floor, roof
  box(g, W, H, 0.004, M.black, 0, 0, -D / 2);                                   // rear panel
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fc7ff, transparent: true, opacity: 0.08, roughness: 0.05, depthWrite: false });
  box(g, W, H, 0.003, glass, 0, 0, D / 2);                                       // front glass
  box(g, W - 0.01, 0.1, D - 0.01, M.dark, 0, 0.004, 0);                         // PSU shroud
  box(g, 0.15, 0.08, 0.14, M.black, 0, 0.01, -0.14);                             // PSU
  const mb = new THREE.Group(); moboParts(mb); mb.rotation.z = -Math.PI / 2; mb.rotation.y = Math.PI / 2; mb.position.set(-W / 2 + 0.008, 0.26, 0.02); g.add(mb); // board on the back wall
  box(g, 0.13, 0.045, 0.3, M.dark, 0.0, 0.135, 0.02);                            // graphics card
  for (const z of [-0.08, 0.02, 0.12]) fan(g, 0.04, 0.0, 0.133, z, 'y', 0x00e5ff);
  box(g, 0.13, 0.004, 0.28, glow(0x00e5ff, 1), 0.0, 0.181, 0.02);
  cyl(g, 0.03, 0.02, M.dark, -0.07, 0.3, -0.03).rotation.z = Math.PI / 2;        // AIO pump block on the CPU
  box(g, 0.12, 0.03, 0.36, M.dark, 0.0, H - 0.04, 0.0);                          // radiator in the roof
  for (const z of [-0.12, 0, 0.12]) fan(g, 0.055, 0.0, H - 0.045, z, 'y');
  for (const y of [0.14, 0.27, 0.4]) fan(g, 0.06, 0.0, y, D / 2 - 0.02, 'z');     // front intake fans
  fan(g, 0.055, 0.0, 0.36, -D / 2 + 0.02, 'z', 0x00e5ff);                        // rear exhaust
  const cpu = v(-0.07, 0.3, -0.03), ram = v(-0.075, 0.36, -0.07), gpu = v(0, 0.16, 0.02), ssd = v(-0.08, 0.22, 0.05), out = v(-0.11, 0.16, -0.23);
  return {
    obj: g, cam: v(0.55, 0.42, 0.62), target: v(0, 0.22, 0),
    spec: 'Gaming PC, glass side removed: CPU with 360 mm liquid cooler, RTX graphics card, DDR5, NVMe SSD, 1000 W PSU. Dots: data from SSD → RAM → CPU → GPU → monitor.',
    spots: [
      S(0, 0.185, 0.02, 'Graphics card', 'Does the heavy maths: tens of thousands of shader cores draw every frame and run AI upscaling. Gets data from the CPU over PCIe.'),
      S(-0.07, 0.3, -0.03, 'CPU + liquid-cooler pump', 'Runs the game logic, physics and the driver that tells the GPU what to draw. The pump moves coolant to the radiator.'),
      S(0, H - 0.03, 0, '360 mm radiator', 'Hot coolant from the CPU passes thin fins; three fans blow the heat out of the top of the case.'),
      S(0, 0.27, D / 2 - 0.02, 'Intake fans', 'Pull cool air in at the front; it flows over the GPU and leaves at the back and top: front-to-back airflow.'),
      S(-0.075, 0.37, -0.07, 'DDR5 memory', 'The game\'s working data: level geometry, textures waiting to go to the GPU, AI state.'),
      S(-0.08, 0.22, 0.05, 'NVMe SSD', 'Stores the game; DirectStorage streams assets at ~7 GB/s so worlds load in seconds.'),
      S(0, 0.06, -0.14, 'Power supply (PSU)', 'Turns wall AC into 12 V DC: up to 1000 W, most of it for the GPU through its 16-pin cable.'),
      S(-0.11, 0.16, -0.23, 'Display outputs', 'The finished frame leaves the GPU here over DisplayPort or HDMI: 4K at 144+ frames a second.'),
    ],
    flows: [[ssd, cpu], [ram, cpu], [cpu, v(-0.07, 0.2, 0.0), gpu], [gpu, v(-0.05, 0.16, -0.15), out]],
  };
}

// ---------------------------------------------------------------- AI data-centre rack (NVL72-style)
export function dcRack(): Show {
  const g = new THREE.Group(), W = 0.6, H = 1.76, D = 1.1, U = 0.0445; // trays fill the frame
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.03, H, 0.03, M.black, x * (W / 2 - 0.015), 0, z * (D / 2 - 0.015)); // frame posts
  box(g, W, 0.03, D, M.black, 0, 0, 0); box(g, W, 0.03, D, M.black, 0, H - 0.03, 0);
  const tray = (y: number, kind: 'gpu' | 'nvl' | 'psu' | 'tor') => {
    box(g, W - 0.06, U - 0.004, D - 0.08, kind === 'nvl' ? M.alu : M.dark, 0, y, 0);
    const front = box(g, W - 0.06, U - 0.006, 0.004, kind === 'psu' ? M.alu : M.black, 0, y + 0.001, D / 2 - 0.04);
    front.castShadow = false;
    if (kind === 'gpu') for (let i = 0; i < 4; i++) box(g, 0.08, 0.004, 0.002, glow(0x76b900, 1.6), -0.19 + i * 0.125, y + U / 2, D / 2 - 0.036);
    if (kind === 'nvl') box(g, W - 0.1, 0.004, 0.002, glow(0x00e5ff, 1.6), 0, y + U / 2, D / 2 - 0.036);
    if (kind === 'tor') for (let i = 0; i < 16; i++) box(g, 0.012, 0.01, 0.002, glow(0xffc857, 1.4), -0.23 + i * 0.031, y + U / 2, D / 2 - 0.036);
  };
  let y = 0.05;
  for (let i = 0; i < 4; i++) { tray(y, 'psu'); y += U; }
  for (let i = 0; i < 10; i++) { tray(y, 'gpu'); y += U; }
  for (let i = 0; i < 9; i++) { tray(y, 'nvl'); y += U; }
  for (let i = 0; i < 8; i++) { tray(y, 'gpu'); y += U; }
  for (let i = 0; i < 4; i++) { tray(y, 'psu'); y += U; }
  tray(y + 0.02, 'tor');
  for (let i = 0; i < 26; i++) box(g, 0.006, 1.3, 0.006, M.copper, -0.08 + (i % 13) * 0.013, 0.2, -D / 2 + 0.04 + Math.floor(i / 13) * 0.012); // NVLink cable spine
  box(g, 0.035, 1.55, 0.035, M.blue, -0.24, 0.1, -D / 2 + 0.05); box(g, 0.035, 1.55, 0.035, M.red, 0.24, 0.1, -D / 2 + 0.05); // coolant manifolds
  const tor = v(0, 1.66, D / 2 - 0.03), t1 = v(-0.15, 0.45, D / 2 - 0.03), sw = v(0, 0.87, -D / 2 + 0.06), t2 = v(0.15, 1.25, D / 2 - 0.03);
  return {
    obj: g, cam: v(2.0, 1.5, 2.4), target: v(0, 0.85, 0),
    spec: 'AI rack (NVL72-style): 18 compute trays = 72 GPUs + 36 CPUs, 9 NVLink switch trays, liquid cooled, ~130 kW. Dots: data from the network → GPUs ↔ NVLink switches.',
    spots: [
      S(0, 0.45, D / 2, 'Compute tray', 'Each 1U tray holds 4 Blackwell GPUs and 2 Grace CPUs on two superchip boards. 18 trays: 72 GPUs that act as one giant GPU.'),
      S(0, 0.87, D / 2, 'NVLink switch trays', '9 trays of NVLink switch chips connect every GPU to every other at 1.8 TB/s each, 130 TB/s in total.'),
      S(0, 0.85, -D / 2 + 0.04, 'NVLink copper spine', 'About 5,000 copper cables (2 miles) at the back. Copper instead of optics saves ~20 kW of transceiver power.'),
      S(-0.24, 1.1, -D / 2 + 0.05, 'Liquid cooling', 'Blue pipes bring cool water, red ones take it away hot. Cold plates touch every GPU and CPU: no air could carry 130 kW out.'),
      S(0, 0.12, D / 2, 'Power shelves', 'Turn 415 V AC into 54 V DC busbar power for every tray: ~33 kW per shelf, 8 shelves.'),
      S(0, 1.67, D / 2, 'Top-of-rack network', 'InfiniBand or Spectrum-X Ethernet: links this rack to thousands of others so a whole AI factory trains one model.'),
    ],
    flows: [[tor, v(0, 1.66, 0.3), v(-0.15, 0.45, 0.3), t1], [t1, v(-0.15, 0.45, -D / 2 + 0.06), sw], [sw, v(0.15, 1.25, -D / 2 + 0.06), v(0.15, 1.25, 0.3), t2],
      [v(-0.24, 1.6, -D / 2 + 0.05), v(-0.24, 0.12, -D / 2 + 0.05), v(0.24, 0.12, -D / 2 + 0.05), v(0.24, 1.6, -D / 2 + 0.05)]],
  };
}

// ---------------------------------------------------------------- phone logic board with the SoC
export function phoneBoard(): Show {
  const g = new THREE.Group();
  box(g, 0.072, 0.008, 0.15, M.alu, 0, -0.008, 0);                                // phone frame
  box(g, 0.06, 0.0008, 0.1, M.pcb, 0, 0, -0.015);                                   // logic board
  box(g, 0.014, 0.0012, 0.014, M.chip, 0, 0.0008, -0.02); box(g, 0.0135, 0.001, 0.0135, M.dark, 0, 0.002, -0.02); // SoC with memory stacked on top (PoP)
  box(g, 0.009, 0.0012, 0.009, M.chip, 0.016, 0.0008, -0.045);                      // modem
  box(g, 0.008, 0.001, 0.01, M.chip, -0.017, 0.0008, -0.045);                       // UFS storage
  box(g, 0.007, 0.001, 0.007, M.chip, -0.017, 0.0008, 0.005);                       // PMIC
  box(g, 0.012, 0.002, 0.008, M.steel, 0.017, 0.0008, 0.01);                        // RF front end shield
  for (const [x, z] of [[-0.012, -0.065], [0.008, -0.065]]) cyl(g, 0.006, 0.006, M.dark, x, 0.0008, z, 20); // camera modules
  box(g, 0.06, 0.004, 0.045, mat(0x2b2f36, 0.2, 0.6), 0, 0.0008, 0.045);          // battery
  const soc = v(0, 0.004, -0.02), cam = v(-0.012, 0.007, -0.065), modem = v(0.016, 0.003, -0.045), ufs = v(-0.017, 0.003, -0.045), rf = v(0.017, 0.004, 0.01);
  return {
    obj: g, cam: v(0.07, 0.12, 0.1), target: v(0, 0, -0.015),
    spec: 'Phone logic board: 3 nm SoC (CPU, GPU, NPU, ISP) with LPDDR5X stacked on top, 5G modem, UFS 4.0 storage. Dots: camera → ISP → memory; 5G → modem → SoC.',
    spots: [
      S(0, 0.004, -0.02, 'SoC (system-on-chip)', 'One chip with 8 CPU cores, a GPU, an NPU for AI, an image processor and video codecs. Memory sits stacked right on top (package-on-package) to keep wires short.'),
      S(-0.012, 0.008, -0.065, 'Camera modules', 'Sensors send raw pixels to the SoC\'s image signal processor, which de-noises and merges frames in milliseconds.'),
      S(0.016, 0.003, -0.045, '5G modem', 'Turns radio waves into data and back. On many phones it is built into the SoC; here it is a separate chip.'),
      S(-0.017, 0.003, -0.045, 'UFS storage', 'The phone\'s flash drive: apps and photos, ~4 GB/s.'),
      S(-0.017, 0.003, 0.005, 'PMIC', 'Power-management chip: makes a dozen exact voltages from the battery and turns unused blocks off to save power.'),
      S(0.017, 0.005, 0.01, 'RF front end', 'Amplifiers and filters for every radio band, under a metal shield so they don\'t disturb each other.'),
    ],
    flows: [[cam, soc], [rf, modem, soc], [ufs, soc]],
  };
}

// ---------------------------------------------------------------- microcontroller on a small dev board
export function mcuBoard(): Show {
  const g = new THREE.Group();
  box(g, 0.055, 0.0016, 0.023, M.blue, 0, 0, 0);
  box(g, 0.007, 0.0012, 0.007, M.chip, 0, 0.0016, 0);                              // MCU (QFP)
  for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { box(g, 0.0003, 0.0003, 0.0012, M.steel, -0.0027 + i * 0.0006, 0.0016, s * 0.0041); box(g, 0.0012, 0.0003, 0.0003, M.steel, s * 0.0041, 0.0016, -0.0027 + i * 0.0006); }
  for (let i = 0; i < 20; i++) for (const z of [-0.0102, 0.0102]) { box(g, 0.0025, 0.0025, 0.0025, M.black, -0.024 + i * 0.00254, 0.0016, z); box(g, 0.0006, 0.006, 0.0006, M.gold, -0.024 + i * 0.00254, 0.004, z); } // pin headers
  box(g, 0.009, 0.003, 0.007, M.steel, -0.026, 0.0016, 0);                         // USB-C
  box(g, 0.0032, 0.001, 0.0015, M.steel, 0.008, 0.0016, 0.003);                    // crystal
  box(g, 0.003, 0.0012, 0.003, M.chip, -0.012, 0.0016, 0.002);                     // voltage regulator
  box(g, 0.0016, 0.0006, 0.0008, glow(0xb6ff00, 2), 0.016, 0.0016, -0.004);       // LED
  box(g, 0.004, 0.001, 0.004, M.chip, 0.019, 0.0016, 0.003);                       // temperature sensor
  const mcu = v(0, 0.0032, 0), sensor = v(0.019, 0.003, 0.003), led = v(0.016, 0.0025, -0.004), usb = v(-0.026, 0.004, 0);
  return {
    obj: g, cam: v(0.03, 0.045, 0.045), target: v(0, 0, 0),
    spec: 'Microcontroller board: a 32-bit Arm Cortex-M MCU with flash and SRAM on one chip, USB-C, crystal, sensor and pin headers. Dots: sensor → MCU → LED, and USB ↔ MCU.',
    spots: [
      S(0, 0.0032, 0, 'Microcontroller', 'A whole tiny computer: an Arm Cortex-M core at ~100 MHz, 512 KB flash for the program, 128 KB SRAM, timers, ADCs and serial ports. Costs about a dollar.'),
      S(0.019, 0.003, 0.003, 'Temperature sensor', 'Talks to the MCU over I²C, two wires. The MCU reads it, decides, and acts: the loop inside a thermostat, a car seat or a washing machine.'),
      S(0.016, 0.0025, -0.004, 'Status LED', 'Driven by one GPIO pin: the MCU writes 1 or 0 to a register and the pin switches 3.3 V.'),
      S(0.008, 0.0028, 0.003, 'Crystal', 'Vibrates millions of times a second: the clock every instruction and timer counts from.'),
      S(-0.026, 0.005, 0, 'USB-C', 'Power in, and a way to load new firmware into the flash.'),
      S(0, 0.0075, 0.0102, 'GPIO pin headers', 'Each pin can read a button, drive a motor driver, or speak SPI, I²C or UART to other chips.'),
    ],
    flows: [[sensor, mcu, led], [usb, mcu]],
  };
}

// ---------------------------------------------------------------- humanoid robot
export function humanoid(): Show {
  const g = new THREE.Group(), h = buildHumanoid(); h.pose(0, false, false); g.add(h.root);
  const b = new THREE.Box3().setFromObject(h.root), sz = b.getSize(new THREE.Vector3()), f = 1.7 / sz.y;
  h.root.scale.multiplyScalar(f); h.root.position.y -= b.min.y * f;
  const H = 1.7, Wd = sz.x * f;
  const head = v(0, H * 0.94, 0.08), chest = v(0, H * 0.72, 0.1), hip = v(0, H * 0.5, 0.08), knee = v(Wd * 0.12, H * 0.28, 0.08), hand = v(Wd * 0.42, H * 0.47, 0.05);
  return {
    obj: g, cam: v(1.4, 1.5, 2.4), target: v(0, 0.9, 0),
    spec: 'General-purpose humanoid: 1.7 m, ~60 kg, ~40 actuators, one AI model that sees, plans and moves. Dots: cameras → AI computer → motors.',
    spots: [
      S(head.x, head.y, head.z, 'Cameras', 'Stereo cameras in the head see depth like eyes; every frame goes to the AI computer in the chest.'),
      S(chest.x, chest.y, chest.z, 'AI computer', 'A GPU module (Jetson Thor-class, your GPU chip inside) runs a vision-language-action model: from pixels and a spoken task to joint commands, many times a second.'),
      S(0, H * 0.6, 0.1, 'Battery', 'A ~2 kWh pack in the torso: 4-8 hours of work, swapped or charged on a dock.'),
      S(hip.x, hip.y, hip.z, 'Hip actuators', 'Motors with harmonic gearboxes give hundreds of newton-metres for walking and lifting; a CPU loop balances the robot 1,000 times a second.'),
      S(knee.x, knee.y, knee.z, 'Knee joint', 'Torque sensors in each joint feel the floor: the robot stays upright when pushed.'),
      S(hand.x, hand.y, hand.z, 'Dexterous hand', '22 joints and touch sensors in the fingertips: picks up an egg or a power drill.'),
    ],
    flows: [[head, chest], [chest, hip, knee], [chest, v(Wd * 0.3, H * 0.7, 0.08), hand]],
  };
}

// ---------------------------------------------------------------- patterned wafer
export function wafer(): Show {
  const g = new THREE.Group(), w = makeItem('pwafer'), b = new THREE.Box3().setFromObject(w), f = 0.3 / b.getSize(new THREE.Vector3()).x;
  w.scale.multiplyScalar(f); w.position.y -= b.min.y * f; g.add(w);
  return {
    obj: g, cam: v(0.18, 0.3, 0.3), target: v(0, 0, 0),
    spec: '300 mm patterned wafer: ~70 large GPU dies, or thousands of tiny microcontrollers, printed layer by layer. Next stop: probe test, then dicing.',
    spots: [
      S(0, 0.003, 0, 'One die', 'Each square is one chip: here about 26 × 33 mm, with tens of billions of transistors. They are all printed at once, field by field, by the scanner.'),
      S(0.05, 0.003, 0.05, 'Scribe lines', 'The thin streets between dies. Test structures live here, and the dicing saw or laser cuts along them later.'),
      S(0, 0.003, 0.145, 'Notch', 'A tiny notch on the edge tells every tool which way the crystal is turned, so each layer lands on the last within a few nanometres.'),
      S(-0.13, 0.003, 0, 'Edge dies', 'Dies that run off the round edge are lost: one reason bigger chips cost more per square millimetre.'),
      S(0.08, 0.003, -0.08, 'Yield', 'A speck of dust can kill a die. If 80% of the dies work, the yield is 80%: the single most important number in a fab.'),
    ],
    flows: [],
  };
}

export const SHOWROOM = { mobo: motherboard, pc: gamingPc, rack: dcRack, soc: phoneBoard, mcu: mcuBoard, robot: humanoid, wafer } as const;
