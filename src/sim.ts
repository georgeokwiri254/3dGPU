// Pure game simulation: no DOM, no Three.js, so it can be tested in Node or moved to a Web Worker / other engine.
// Units: mm², W, GB/s, TFLOPS, USD. Educational models, not calibrated to real products.

export interface Design {
  node: number; sms: number; tensor: number; cacheMB: number;
  mem: number; channels: number; clock: number; powerLimit: number;
}

export const NODES = [
  { name: '28nm', rp: 0,    smArea: 9,    mbArea: 1.6,  d0: 0.0008, wafer: 3000,  nre: 5e6,   energy: 1,    leak: 0.02 },
  { name: '16nm', rp: 100,  smArea: 5,    mbArea: 0.9,  d0: 0.001,  wafer: 6000,  nre: 15e6,  energy: 0.6,  leak: 0.025 },
  { name: '7nm',  rp: 300,  smArea: 2.6,  mbArea: 0.45, d0: 0.0012, wafer: 9500,  nre: 40e6,  energy: 0.38, leak: 0.03 },
  { name: '5nm',  rp: 700,  smArea: 1.8,  mbArea: 0.3,  d0: 0.0011, wafer: 16000, nre: 80e6,  energy: 0.28, leak: 0.035 },
  { name: '3nm',  rp: 1400, smArea: 1.25, mbArea: 0.22, d0: 0.0013, wafer: 20000, nre: 150e6, energy: 0.22, leak: 0.04 },
];

// One "channel" = a 32-bit GDDR chip or one HBM stack.
export const MEMS = [
  { name: 'GDDR5',  rp: 0,   hbm: false, bw: 32,  maxCh: 12, cost: 8,   watts: 2.5, gb: 1,  phy: 4 },
  { name: 'GDDR6',  rp: 60,  hbm: false, bw: 64,  maxCh: 12, cost: 14,  watts: 3,   gb: 2,  phy: 4 },
  { name: 'GDDR6X', rp: 150, hbm: false, bw: 84,  maxCh: 12, cost: 20,  watts: 4,   gb: 2,  phy: 4 },
  { name: 'HBM2e',  rp: 300, hbm: true,  bw: 460, maxCh: 6,  cost: 120, watts: 8,   gb: 16, phy: 12 },
  { name: 'HBM3',   rp: 800, hbm: true,  bw: 820, maxCh: 8,  cost: 200, watts: 10,  gb: 24, phy: 12 },
];

export const TENSOR_RP = 50;
export const RETICLE_MM2 = 858;

export type Seg = 'gaming' | 'training' | 'inference';
export const SEG_KEYS: Seg[] = ['gaming', 'training', 'inference'];

export const SEGS: Record<Seg, {
  label: string; units: number; growth: number; rivalGrowth: number; refPrice: number; elasticity: number;
  intensity: number; workingSetMB: number; needGB: number; ref: Design;
}> = {
  gaming: {
    label: 'Gaming', units: 5e5, growth: 0.01, rivalGrowth: 0.06, refPrice: 500, elasticity: 2.5,
    intensity: 24, workingSetMB: 32, needGB: 4,
    ref: { node: 0, sms: 32, tensor: 0, cacheMB: 4, mem: 0, channels: 8, clock: 1.1, powerLimit: 250 },
  },
  training: {
    label: 'AI training', units: 5e3, growth: 0.08, rivalGrowth: 0.09, refPrice: 20000, elasticity: 1.2,
    intensity: 150, workingSetMB: 64, needGB: 48,
    ref: { node: 0, sms: 48, tensor: 0, cacheMB: 8, mem: 0, channels: 12, clock: 1.0, powerLimit: 300 },
  },
  inference: {
    label: 'AI inference', units: 2e4, growth: 0.07, rivalGrowth: 0.08, refPrice: 6000, elasticity: 1.6,
    intensity: 8, workingSetMB: 256, needGB: 16,
    ref: { node: 0, sms: 32, tensor: 0, cacheMB: 8, mem: 0, channels: 12, clock: 1.0, powerLimit: 250 },
  },
};

export interface Workload { perf: number; bound: 'compute' | 'memory' }
export interface Stats {
  area: number; yieldRate: number; diesPerWafer: number; dieCost: number; unitCost: number;
  memGB: number; bandwidth: number; watts: number; clock: number; throttled: boolean;
  fp32: number; tensorTF: number; work: Record<Seg, Workload>;
}

/** Manufacturing modifiers from your own fab: wafer cost and defect density multipliers. */
export interface FabFx { wafer: number; d0: number }

export function evaluate(d: Design, fx: FabFx = { wafer: 1, d0: 1 }): Stats {
  const n = NODES[d.node], m = MEMS[d.mem];
  const area = d.sms * n.smArea * (1 + 0.25 * d.tensor) + d.cacheMB * n.mbArea + d.channels * m.phy + 20;
  const yieldRate = Math.exp(-area * n.d0 * fx.d0); // Poisson defect model
  const diesPerWafer = Math.max(1, Math.floor((Math.PI * 150 ** 2) / area - (Math.PI * 300) / Math.sqrt(2 * area)));
  const dieCost = (n.wafer * fx.wafer) / (diesPerWafer * yieldRate);
  // Dynamic power ~ C·V²·f (voltage rises with clock) + leakage ~ area·V + memory I/O.
  const power = (f: number) => {
    const v = 0.7 + 0.2 * f;
    return d.sms * 2.4 * n.energy * (1 + 0.35 * d.tensor) * v * v * f + area * n.leak * v + d.channels * m.watts;
  };
  let clock = d.clock;
  while (clock > 0.3 && power(clock) > d.powerLimit) clock -= 0.01; // power-limit throttling
  const fp32 = (d.sms * 256 * clock) / 1000;
  const tensorTF = d.tensor ? (d.sms * d.tensor * 2048 * clock) / 1000 : fp32 * 2;
  const memGB = d.channels * m.gb, bandwidth = d.channels * m.bw;
  // Roofline: perf = min(compute peak, arithmetic intensity × effective bandwidth). Cache hits cut DRAM traffic.
  const roof = (peak: number, s: Seg): Workload => {
    const seg = SEGS[s];
    const hit = d.cacheMB / (d.cacheMB + seg.workingSetMB);
    const memRoof = (seg.intensity * bandwidth) / (1 - 0.8 * hit) / 1000;
    const capacity = Math.min(1, Math.sqrt(memGB / seg.needGB));
    return { perf: Math.min(peak, memRoof) * capacity, bound: peak <= memRoof ? 'compute' : 'memory' };
  };
  return {
    area, yieldRate, diesPerWafer, dieCost, memGB, bandwidth, clock, fp32, tensorTF,
    unitCost: dieCost + d.channels * m.cost + 30 + 0.12 * d.powerLimit,
    watts: power(clock),
    throttled: clock < d.clock - 1e-9,
    work: { gaming: roof(fp32, 'gaming'), training: roof(tensorTF, 'training'), inference: roof(tensorTF, 'inference') },
  };
}

// Datacenter buyers also pay for electricity, so their score includes perf per watt.
export const score = (s: Stats, seg: Seg) => (seg === 'gaming' ? s.work[seg].perf : s.work[seg].perf / s.watts ** 0.25);
export const rivalScore = (seg: Seg, q: number) => score(evaluate(SEGS[seg].ref), seg) * (1 + SEGS[seg].rivalGrowth) ** q;
export const marketUnits = (seg: Seg, q: number) => SEGS[seg].units * (1 + SEGS[seg].growth) ** q;

/** Logit share against three rivals priced at the reference price. */
export function share(s: Stats, seg: Seg, price: number, q: number) {
  const S = SEGS[seg];
  const u = (score(s, seg) / rivalScore(seg, q)) ** 2 * (S.refPrice / price) ** S.elasticity;
  return u / (u + 3);
}

// ---- Company: staff, upgrades, design projects ----------------------------

export type Role = 'architect' | 'rtl' | 'verification' | 'physical' | 'research';
export const ROLES: Record<Role, { label: string; color: number }> = {
  architect: { label: 'Architect', color: 0x00e5ff },
  rtl: { label: 'RTL engineer', color: 0xff2bd6 },
  verification: { label: 'Verification', color: 0xb6ff00 },
  physical: { label: 'Physical design', color: 0xffb000 },
  research: { label: 'Researcher', color: 0x9d7bff },
};
const ROLE_KEYS = Object.keys(ROLES) as Role[];
export interface Staff { id: number; name: string; role: Role; skill: number; salary: number }

export type UpgradeKey = 'desks' | 'workstations' | 'cluster' | 'recruiting' | 'fab' | 'yield' | 'dcHall' | 'cooling';
export type Area = 'office' | 'fab' | 'dc';
export const UPGRADES: Record<UpgradeKey, { label: string; desc: string; base: number; max: number; area: Area }> = {
  desks: { label: 'Expand floor', desc: '+4 desks', base: 2e6, max: 4, area: 'office' },
  workstations: { label: 'Workstations', desc: '+15% engineering output', base: 1e6, max: 5, area: 'office' },
  cluster: { label: 'Simulation cluster', desc: '+20% engineering, +15% research', base: 4e6, max: 4, area: 'office' },
  recruiting: { label: 'Recruiting', desc: 'Better candidates, up to world-class talent', base: 3e6, max: 3, area: 'office' },
  fab: { label: 'Own fab line', desc: '-12% wafer cost per line instead of paying a foundry', base: 40e6, max: 4, area: 'fab' },
  yield: { label: 'Yield engineering', desc: '-12% defect density: more good dies per wafer', base: 8e6, max: 5, area: 'fab' },
  dcHall: { label: 'Data hall', desc: '+8 rack slots', base: 10e6, max: 5, area: 'dc' },
  cooling: { label: 'Liquid cooling', desc: 'Lower PUE: less electricity wasted on cooling', base: 6e6, max: 4, area: 'dc' },
};
export const upgradeCost = (k: UpgradeKey, level: number) => UPGRADES[k].base * 2 ** level;

export interface Project { name: string; seg: Seg; design: Design; price: number; effort: number; progress: number }
export interface Product { name: string; seg: Seg; design: Design; price: number; launchedQ: number; lastUnits: number; lastProfit: number }
export interface RackGroup { name: string; design: Design; racks: number }
export interface Game {
  q: number; qProgress: number; cash: number; rp: number; rdBudget: number;
  products: Product[]; staff: Staff[]; candidates: Staff[]; upgrades: Record<UpgradeKey, number>;
  project?: Project; nextId: number; log: string[]; over?: string;
  dc: { groups: RackGroup[]; trainShare: number };
  ai: { run?: { tier: number; progress: number }; models: { tier: number; age: number }[] };
  ceoSkin: number;
}

export const salary = (skill: number) => 40000 * skill ** 2; // per quarter
export const capacity = (g: Game) => 2 + 4 * g.upgrades.desks;
export const designEffort = (d: Design) =>
  Math.round((30 + evaluate(d).area / 8) * (1 + 0.25 * d.node) * (d.tensor ? 1.2 : 1));

const FIRST = ['Amara', 'Wei', 'Priya', 'Kofi', 'Elena', 'Hiro', 'Zara', 'Mateo', 'Aisha', 'Lars', 'Nia', 'Ravi', 'Sofia', 'Jun', 'Omar', 'Ingrid', 'Tunde', 'Mei'];
const LAST = ['Okafor', 'Chen', 'Nair', 'Mensah', 'Petrova', 'Tanaka', 'Haddad', 'Silva', 'Kariuki', 'Berg', 'Osei', 'Iyer', 'Rossi', 'Park', 'Farouk', 'Novak'];
const pick = <T>(a: T[], r: () => number) => a[Math.floor(r() * a.length)];

export function rollCandidates(g: Game, r: () => number = Math.random) {
  const maxSkill = 5 + 1.5 * g.upgrades.recruiting; // world-class (9-10) needs recruiting upgrades
  g.candidates = Array.from({ length: 3 }, () => {
    const skill = Math.max(2, Math.min(10, Math.round(2 + r() * (maxSkill - 2) + (r() < 0.1 ? 1 : 0))));
    return { id: g.nextId++, name: `${pick(FIRST, r)} ${pick(LAST, r)}`, role: pick(ROLE_KEYS, r), skill, salary: salary(skill) };
  });
}

export const newGame = (): Game => {
  const g: Game = {
    q: 0, qProgress: 0, cash: 50e6, rp: 0, rdBudget: 2e6, products: [], candidates: [], nextId: 1,
    staff: [{ id: 0, name: 'You (founder)', role: 'architect', skill: 6, salary: 0 }],
    upgrades: { desks: 0, workstations: 0, cluster: 0, recruiting: 0, fab: 0, yield: 0, dcHall: 0, cooling: 0 },
    dc: { groups: [], trainShare: 0.5 }, ai: { models: [] }, ceoSkin: 2,
    log: ['You start alone with $50M and one desk. Design your first chip, then hire a team.'],
  };
  rollCandidates(g);
  return g;
};

/** Engineering points (design work) and research points produced per quarter. */
export function rates(g: Game) {
  let ep = 0, rp = g.rdBudget / 1e5;
  for (const s of g.staff) if (s.role === 'research') rp += s.skill * 3; else ep += s.skill * 4;
  ep *= (1 + 0.15 * g.upgrades.workstations) * (1 + 0.2 * g.upgrades.cluster);
  rp *= 1 + 0.15 * g.upgrades.cluster;
  return { ep, rp };
}

// ---- Chip manufacturing --------------------------------------------------------
export const fabFx = (g: Game): FabFx => ({ wafer: 0.88 ** g.upgrades.fab, d0: 0.88 ** g.upgrades.yield });
/** Stats of a design as *this* company manufactures it. */
export const evalFor = (g: Game, d: Design) => evaluate(d, fabFx(g));

// ---- Data centre -------------------------------------------------------------------
export const GPUS_PER_RACK = 8, RACK_INFRA = 60e3, RENT_PER_GPU = 2500, POWER_PER_W = 0.35;
export const rackSlots = (g: Game) => 4 + 8 * g.upgrades.dcHall;
export const pue = (g: Game) => 1.6 - 0.12 * g.upgrades.cooling; // power used per watt of compute
export const rackCost = (g: Game, d: Design) => GPUS_PER_RACK * evalFor(g, d).unitCost + RACK_INFRA;
const rivalPerf = (seg: Seg, q: number) => evaluate(SEGS[seg].ref).work[seg].perf * (1 + SEGS[seg].rivalGrowth) ** q;

/** Quarterly rent, power bill and training throughput (TFLOPS·quarter per quarter) of the data centre. */
export function dcStats(g: Game) {
  let rent = 0, power = 0, train = 0, racks = 0;
  for (const grp of g.dc.groups) {
    const s = evalFor(g, grp.design), n = grp.racks * GPUS_PER_RACK;
    racks += grp.racks;
    rent += n * RENT_PER_GPU * (s.work.inference.perf / rivalPerf('inference', g.q)); // market rate tracks rivals
    power += n * s.watts * pue(g) * POWER_PER_W;
    train += n * s.work.training.perf;
  }
  return { racks, rent: rent * (1 - g.dc.trainShare), power, train: train * g.dc.trainShare };
}

export function buildRacks(g: Game, productName: string, n: number): string | null {
  const p = g.products.find(x => x.name === productName);
  if (!p) return 'Pick a chip you have launched';
  if (dcStats(g).racks + n > rackSlots(g)) return 'Data hall is full: build a bigger hall';
  const cost = rackCost(g, p.design) * n;
  if (g.cash < cost) return `Needs ${money(cost)}`;
  g.cash -= cost;
  const grp = g.dc.groups.find(x => x.name === p.name);
  if (grp) grp.racks += n; else g.dc.groups.push({ name: p.name, design: { ...p.design }, racks: n });
  say(g, `installed ${n} rack${n > 1 ? 's' : ''} of ${p.name} (${money(cost)})`);
  return null;
}

// ---- AI training ---------------------------------------------------------------------
export const MODELS = [
  { name: 'Assistant S · 1B params', compute: 300, cost: 2e6, revenue: 4e6 },
  { name: 'Assistant M · 10B params', compute: 3000, cost: 10e6, revenue: 18e6 },
  { name: 'Frontier L · 100B params', compute: 30000, cost: 40e6, revenue: 70e6 },
  { name: 'Frontier XL · 1T params', compute: 300000, cost: 150e6, revenue: 250e6 },
];
export const modelRevenue = (m: { tier: number; age: number }) => MODELS[m.tier].revenue * 0.92 ** m.age; // models age out

export function trainError(g: Game, tier: number): string | null {
  if (g.ai.run) return `Already training ${MODELS[g.ai.run.tier].name}`;
  if (tier > 0 && !g.ai.models.some(m => m.tier >= tier - 1)) return `Train ${MODELS[tier - 1].name} first`;
  if (g.cash < MODELS[tier].cost) return `Data and staff cost ${money(MODELS[tier].cost)}`;
  return null;
}
export function startTraining(g: Game, tier: number): string | null {
  const err = trainError(g, tier);
  if (err) return err;
  g.cash -= MODELS[tier].cost;
  g.ai.run = { tier, progress: 0 };
  say(g, `started training ${MODELS[tier].name}`);
  return null;
}

export const dateLabel = (q: number) => `${2012 + Math.floor(q / 4)} Q${(q % 4) + 1}`;

export function money(x: number) {
  const a = Math.abs(x), sign = x < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(1)}K`;
  return `${sign}$${a.toFixed(0)}`;
}

const say = (g: Game, msg: string) => { g.log.unshift(`${dateLabel(g.q)}: ${msg}`); g.log.length = Math.min(g.log.length, 40); };

export function launchError(g: Game, d: Design): string | null {
  const n = NODES[d.node], m = MEMS[d.mem], s = evalFor(g, d);
  if (g.over) return g.over;
  if (g.rp < n.rp) return `${n.name} needs ${n.rp} research points`;
  if (g.rp < m.rp) return `${m.name} needs ${m.rp} research points`;
  if (d.tensor > 0 && g.rp < TENSOR_RP) return `Tensor cores need ${TENSOR_RP} research points`;
  if (s.area > RETICLE_MM2) return `Die is ${s.area.toFixed(0)} mm², over the ${RETICLE_MM2} mm² reticle limit`;
  if (s.watts > d.powerLimit) return 'Chip exceeds its power limit even at minimum clock';
  if (g.project) return `Team is busy designing ${g.project.name}`;
  if (g.cash < n.nre) return `Mask set for ${n.name} costs ${money(n.nre)}`;
  return null;
}

/** Pay for masks now; the team designs the chip, then it ships automatically. */
export function startProject(g: Game, d: Design, seg: Seg, price: number, name: string): string | null {
  const err = launchError(g, d) ?? (price > 0 ? null : 'Price must be above zero');
  if (err) return err;
  g.cash -= NODES[d.node].nre;
  g.project = { name, seg, design: { ...d }, price, effort: designEffort(d), progress: 0 };
  say(g, `started designing ${name} (${g.project.effort} engineering points)`);
  return null;
}

export function hire(g: Game, id: number): string | null {
  const c = g.candidates.find(x => x.id === id);
  if (!c) return 'Candidate is gone';
  if (g.staff.length >= capacity(g)) return 'No free desk: expand the floor';
  if (g.cash < c.salary) return `Signing bonus is ${money(c.salary)}`;
  g.cash -= c.salary; // signing bonus = one quarter's pay
  g.staff.push(c);
  g.candidates = g.candidates.filter(x => x !== c);
  say(g, `hired ${c.name}, ${ROLES[c.role].label} (skill ${c.skill})`);
  return null;
}

export function fire(g: Game, id: number) {
  const s = g.staff.find(x => x.id === id);
  if (!s || s.id === 0) return;
  g.staff = g.staff.filter(x => x !== s);
  say(g, `${s.name} left the company`);
}

export function buyUpgrade(g: Game, k: UpgradeKey): string | null {
  const lvl = g.upgrades[k], cost = upgradeCost(k, lvl);
  if (lvl >= UPGRADES[k].max) return 'Fully upgraded';
  if (g.cash < cost) return `Needs ${money(cost)}`;
  g.cash -= cost;
  g.upgrades[k]++;
  say(g, `bought ${UPGRADES[k].label} level ${g.upgrades[k]}`);
  return null;
}

export function nextQuarter(g: Game) {
  if (g.over) return;
  let profit = 0;
  for (const p of g.products) {
    const s = evalFor(g, p.design);
    p.lastUnits = Math.round(marketUnits(p.seg, g.q) * share(s, p.seg, p.price, g.q));
    p.lastProfit = p.lastUnits * (p.price - s.unitCost);
    profit += p.lastProfit;
  }
  const payroll = g.staff.reduce((a, s) => a + s.salary, 0);
  const dc = dcStats(g);
  const ai = g.ai.models.reduce((a, m) => a + modelRevenue(m), 0);
  for (const m of g.ai.models) m.age++;
  const costs = 1e6 + 1e6 * g.products.length + payroll + g.rdBudget + dc.power;
  profit += dc.rent + ai;
  g.cash += profit - costs;
  const before = g.rp;
  g.rp += rates(g).rp;
  const unlocked = [
    ...NODES.map(n => [n.rp, `${n.name} process`] as const),
    ...MEMS.map(m => [m.rp, `${m.name} memory`] as const),
    [TENSOR_RP, 'Tensor cores'] as const,
  ].filter(([rp]) => rp > before && rp <= g.rp);
  for (const [, what] of unlocked) say(g, `R&D unlocked ${what}`);
  say(g, `sales profit ${money(profit)}, costs ${money(costs)}`);
  g.q++;
  rollCandidates(g);
  if (g.cash < 0) {
    g.over = `Bankrupt in ${dateLabel(g.q)}`;
    say(g, g.over);
  }
}

/** Advance the world by a fraction of a quarter (real-time play). */
export function tick(g: Game, dq: number) {
  if (g.over) return;
  const p = g.project;
  if (p) {
    p.progress += rates(g).ep * dq;
    if (p.progress >= p.effort) {
      g.products = g.products.filter(x => x.seg !== p.seg); // one product per market: the new one replaces the old
      g.products.push({ name: p.name, seg: p.seg, design: p.design, price: p.price, launchedQ: g.q, lastUnits: 0, lastProfit: 0 });
      g.project = undefined;
      say(g, `taped out and launched ${p.name} for ${SEGS[p.seg].label} at ${money(p.price)}`);
    }
  }
  const run = g.ai.run;
  if (run) {
    run.progress += dcStats(g).train * dq;
    if (run.progress >= MODELS[run.tier].compute) {
      g.ai.models.push({ tier: run.tier, age: 0 });
      g.ai.run = undefined;
      say(g, `finished training ${MODELS[run.tier].name}: it now earns API revenue`);
    }
  }
  g.qProgress += dq;
  if (g.qProgress >= 1) { g.qProgress -= 1; nextQuarter(g); }
}
