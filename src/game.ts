// Pure game rules: no DOM, no Three.js, so they run in Node tests.
// Carry-and-drop tycoon: stations make items, you (and hired workers) carry them to the next station or the dock.

export type Item = 'mask' | 'wafer' | 'pwafer' | 'chip' | 'card';
export const ITEMS: Record<Item, { name: string; price: number }> = {
  mask: { name: 'Photomask', price: 25 },          // the GPU design, written onto a quartz plate
  wafer: { name: 'Silicon wafer', price: 0 },      // raw material: not sold
  pwafer: { name: 'Patterned wafer', price: 140 },
  chip: { name: 'GPU chip', price: 90 },
  card: { name: 'Graphics card', price: 420 },
};
export const SELLABLE: Item[] = ['mask', 'pwafer', 'chip', 'card'];

export type Key = 'arch' | 'wafers' | 'litho' | 'dicer' | 'assembly' | 'dc';
export interface StationDef { name: string; zone: number; needs: Partial<Record<Item, number>>; makes: Item | null; n: number; time: number }
export const STATIONS: Record<Key, StationDef> = {
  arch: { name: 'Architecture lab', zone: 0, needs: {}, makes: 'mask', n: 1, time: 2.2 },
  wafers: { name: 'Wafer supply', zone: 1, needs: {}, makes: 'wafer', n: 1, time: 1.4 },
  litho: { name: 'Lithography scanner', zone: 1, needs: { mask: 1, wafer: 1 }, makes: 'pwafer', n: 1, time: 3 },
  dicer: { name: 'Dicing & packaging', zone: 2, needs: { pwafer: 1 }, makes: 'chip', n: 4, time: 4 },
  assembly: { name: 'Card assembly', zone: 3, needs: { chip: 1 }, makes: 'card', n: 1, time: 3 },
  dc: { name: 'Data centre', zone: 4, needs: { card: 1 }, makes: null, n: 0, time: 0 },
};
export const KEYS = Object.keys(STATIONS) as Key[];

export const ZONES = [
  { name: 'GPU Architecture', cost: 0 },
  { name: 'Chip Manufacturing', cost: 400 },
  { name: 'Packaging', cost: 2500 },
  { name: 'Card Assembly', cost: 9000 },
  { name: 'Data Centre', cost: 40000 },
];
export const DC_INCOME = 6; // $/s for each card installed in the data centre
export const DC_SLOTS = 64;

export type Up = Key | 'carry' | 'speed' | 'workers' | 'wspeed' | 'bots' | 'botsw';
export const UPGRADES: Record<Up, { name: string; base: number; max: number }> = {
  arch: { name: 'Architecture lab', base: 60, max: 10 },
  wafers: { name: 'Wafer supply', base: 150, max: 10 },
  litho: { name: 'Lithography scanner', base: 300, max: 11 },
  dicer: { name: 'Dicing & packaging', base: 1200, max: 10 },
  assembly: { name: 'Card assembly', base: 4000, max: 10 },
  dc: { name: 'Data centre cooling', base: 15000, max: 10 },
  carry: { name: 'Carry capacity', base: 80, max: 10 },
  speed: { name: 'Walk speed', base: 100, max: 10 },
  workers: { name: 'Hire worker', base: 250, max: 6 },
  wspeed: { name: 'Worker speed', base: 400, max: 10 },
  bots: { name: 'IoT factory robots', base: 1500, max: 8 },
  botsw: { name: 'Robot fleet control', base: 2500, max: 10 },
};
export const UP_KEYS = Object.keys(UPGRADES) as Up[];

export interface Station { inbox: Partial<Record<Item, number>>; out: number; t: number }
export interface Game {
  cash: number; zone: number; unlockPaid: number;
  st: Record<Key, Station>; carry: Item[];
  up: Record<Up, number>; market: Record<Item, number>;
  dc: number; earned: number;
  gift1m?: boolean; // one-time $1M top-up has been paid
}

export function newGame(): Game {
  return {
    cash: 0, zone: 0, unlockPaid: 0, carry: [], dc: 0, earned: 0,
    st: Object.fromEntries(KEYS.map(k => [k, { inbox: {}, out: 0, t: 0 }])) as Record<Key, Station>,
    up: Object.fromEntries(UP_KEYS.map(k => [k, 0])) as Record<Up, number>,
    market: { mask: 1, wafer: 1, pwafer: 1, chip: 1, card: 1 },
  };
}
/** Fill in anything a save from an older version lacks. */
export const loadGame = (saved: Partial<Game>): Game => {
  const g = newGame();
  return { ...g, ...saved, st: { ...g.st, ...saved.st }, up: { ...g.up, ...saved.up }, market: { ...g.market, ...saved.market } };
};

/** Real GPU design phases. The Architecture lab upgrade level moves the project through them (2 levels a phase). */
export const ARCH_PHASES = [
  { name: 'Architecture & performance modelling', months: '9-12', team: 150, stations: 2, labs: 1, lab: 'Performance modelling lab',
    work: 'Set targets (SM count, tensor cores, cache, HBM bandwidth, power). Build a cycle-accurate simulator and run real games and AI workloads on it to choose the design.' },
  { name: 'RTL design', months: '12-18', team: 500, stations: 4, labs: 2, lab: 'Logic design lab',
    work: 'Write the SMs, caches, memory controllers and NVLink/PCIe blocks in Verilog. Each block team owns its unit and hands it to verification.' },
  { name: 'Verification & emulation', months: '12-18 (overlaps RTL)', team: 800, stations: 6, labs: 3, lab: 'Emulation lab',
    work: 'Millions of random and directed tests. The whole chip runs on emulator racks at about 1 MHz so drivers can boot before silicon exists.' },
  { name: 'Physical design & timing', months: '6-9', team: 300, stations: 8, labs: 3, lab: 'Physical design lab',
    work: 'Place and route about 80 billion transistors, close timing at the target clock, check power, IR drop and heat, then sign off.' },
  { name: 'Tape-out & photomasks', months: '2-3', team: 60, stations: 10, labs: 4, lab: 'Mask data lab',
    work: 'Send the final GDSII layout to the mask shop. About 80 photomasks are written, one per layer, and shipped to the fab: the start of Chip Manufacturing.' },
];
export const archPhase = (g: Game) => Math.min(ARCH_PHASES.length - 1, Math.floor(g.up.arch / 2));

/** One-time top-up to $1M (asked for by the player). Returns true if it was paid now. */
export function giveMillion(g: Game): boolean {
  if (g.gift1m) return false;
  g.cash = Math.max(g.cash, 1e6); g.gift1m = true;
  return true;
}

export const unlocked = (g: Game, k: Key) => STATIONS[k].zone <= g.zone;
export const cycleTime = (g: Game, k: Key) => STATIONS[k].time * 0.85 ** g.up[k];
export const outCap = (g: Game, k: Key) => 12 + g.up[k] * 4;
export const inCap = (g: Game, k: Key) => 8 + g.up[k] * 2;
export const carryCap = (g: Game) => 4 + g.up.carry * 2;
export const walkSpeed = (g: Game) => 3.2 * (1 + g.up.speed * 0.08);
export const workerSpeed = (g: Game) => 2.2 * (1 + g.up.wspeed * 0.1);
export const workerCap = (g: Game) => 3 + Math.floor(g.up.wspeed / 2);
export const dcIncome = (g: Game) => g.dc * DC_INCOME * (1 + g.up.dc * 0.15);
export const upCost = (g: Game, u: Up) => Math.round(UPGRADES[u].base * 1.7 ** g.up[u]);
/** Lithography machine generations; the scanner upgrade level moves through them. Finer nodes make every chip worth more. */
export const LITHO_TIERS = [
  { name: 'DUV dry scanner', spec: 'ArF 193 nm · 38 nm lines', from: 0 },
  { name: 'DUV immersion scanner', spec: 'ArF-i 193 nm in water · 7 nm with multi-patterning', from: 3 },
  { name: 'EUV scanner', spec: '13.5 nm light from tin plasma · 5 nm and 3 nm', from: 6 },
  { name: 'High-NA EUV scanner', spec: '0.55 NA optics · 2 nm and beyond', from: 9 },
];
export const lithoTier = (g: Game) => LITHO_TIERS.findLastIndex(t => g.up.litho >= t.from);
export const NODE_BONUS = 0.25; // +25% on wafers, chips and cards per lithography tier
const nodeMult = (g: Game, it: Item) => it === 'pwafer' || it === 'chip' || it === 'card' ? 1 + lithoTier(g) * NODE_BONUS : 1;
export const price = (g: Game, it: Item) => Math.round(ITEMS[it].price * g.market[it] * nodeMult(g, it));
export const botSpeed = (g: Game) => 3.4 * (1 + g.up.botsw * 0.1);
export const botCap = (g: Game) => 6 + g.up.botsw;
/** Upgrades for stations in locked zones are hidden; hiring is capped by how many stations there are to staff. */
export const upAvailable = (g: Game, u: Up) => u in STATIONS ? unlocked(g, u as Key) : u === 'workers' ? g.up.workers < Math.min(UPGRADES.workers.max, g.zone + 2)
  : u === 'bots' ? g.zone >= 1 && g.up.bots < Math.min(UPGRADES.bots.max, g.zone * 2) : u === 'botsw' ? g.up.bots > 0 : true;

/** The unlocked station that uses this item (the next step in the chain), if any. */
export const consumer = (g: Game, it: Item): Key | null => KEYS.find(k => unlocked(g, k) && STATIONS[k].needs[it]) ?? null;

export function tick(g: Game, dt: number, rand: () => number = Math.random) {
  for (const k of KEYS) {
    const def = STATIONS[k], s = g.st[k];
    if (!def.makes || !unlocked(g, k)) continue;
    const ready = Object.entries(def.needs).every(([it, n]) => (s.inbox[it as Item] ?? 0) >= n!);
    if (!ready || s.out + def.n > outCap(g, k)) { s.t = 0; continue; }
    s.t += dt;
    if (s.t >= cycleTime(g, k)) {
      s.t = 0;
      for (const [it, n] of Object.entries(def.needs)) s.inbox[it as Item]! -= n!;
      s.out += def.n;
    }
  }
  const income = dcIncome(g) * dt;
  g.cash += income; g.earned += income;
  // market prices drift, pulled back towards normal
  for (const it of SELLABLE) {
    const m = g.market[it] + (rand() - 0.5) * 0.08 * Math.sqrt(dt) + (1 - g.market[it]) * 0.02 * dt;
    g.market[it] = Math.min(1.5, Math.max(0.6, m));
  }
}

/** Move one item from a station's output to a carrier. Returns the item or null. */
export function take(g: Game, k: Key, carry: Item[], cap: number): Item | null {
  const it = STATIONS[k].makes, s = g.st[k];
  if (!it || !unlocked(g, k) || s.out < 1 || carry.length >= cap) return null;
  s.out--;
  carry.push(it);
  return it;
}

/** Drop one item the station needs from a carrier. Returns the item or null. */
export function drop(g: Game, k: Key, carry: Item[]): Item | null {
  if (!unlocked(g, k)) return null;
  const s = g.st[k], i = carry.findLastIndex(it => STATIONS[k].needs[it] && (k === 'dc' ? g.dc < DC_SLOTS : (s.inbox[it] ?? 0) < inCap(g, k)));
  if (i < 0) return null;
  const [it] = carry.splice(i, 1);
  if (k === 'dc') g.dc++; else s.inbox[it] = (s.inbox[it] ?? 0) + 1;
  return it;
}

/** Sell one item at the shipping dock. Returns the money made (0 if nothing sellable is carried). */
export function sell(g: Game, carry: Item[]): number {
  const i = carry.findLastIndex(it => SELLABLE.includes(it));
  if (i < 0) return 0;
  const [it] = carry.splice(i, 1), cash = price(g, it);
  g.cash += cash; g.earned += cash;
  return cash;
}

/** Pay towards the next zone; returns true when the zone opens. */
export function payUnlock(g: Game, amount: number): boolean {
  const z = ZONES[g.zone + 1];
  if (!z) return false;
  const pay = Math.min(amount, g.cash, z.cost - g.unlockPaid);
  g.cash -= pay; g.unlockPaid += pay;
  if (g.unlockPaid < z.cost) return false;
  g.zone++; g.unlockPaid = 0;
  return true;
}

export function buyUpgrade(g: Game, u: Up): boolean {
  const c = upCost(g, u);
  if (!upAvailable(g, u) || g.up[u] >= UPGRADES[u].max || g.cash < c) return false;
  g.cash -= c; g.up[u]++;
  return true;
}

/** One-line goal for the banner. */
export function objective(g: Game): string {
  const next = ZONES[g.zone + 1];
  if (next && g.cash + g.unlockPaid >= next.cost) return `Unlock ${next.name}: stand on the magenta pad`;
  const held = g.carry[g.carry.length - 1];
  if (held) {
    const c = consumer(g, held);
    if (c && c !== 'dc' || c === 'dc' && g.dc < DC_SLOTS) return `Drop the ${ITEMS[held].name.toLowerCase()} at the ${STATIONS[c].name}`;
    return `Sell the ${ITEMS[held].name.toLowerCase()} at the shipping dock`;
  }
  const from = [...KEYS].reverse().find(k => unlocked(g, k) && STATIONS[k].makes && g.st[k].out > 0);
  if (from) return `Pick up ${ITEMS[STATIONS[from].makes!].name.toLowerCase()}s at the ${STATIONS[from].name}`;
  if (next) return `Earn $${fmt(next.cost - g.unlockPaid)} to unlock ${next.name}`;
  return 'Fill the data centre with graphics cards';
}

export const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : Math.floor(n).toLocaleString('en-US');
