// Pure game rules: no DOM, no Three.js, so they run in Node tests.
import { type Fin, newFin, finTick, year, divOf, outside, noteRevenue, book } from './finance.ts';
import { execTick } from './execs.ts';
import { type Shop, newShop, shopTick } from './shop.ts';
import { type Missions, newMissions, missionTick, noteMade, fxMul } from './missions.ts';
import { type Biz, newBiz, saleMult, mktPct, worldSales, subLvl, execSpeed, execRP, execResCost, dcPower, apiIncome, modelRP, bizTick, royalty, knowSegs, addKnow, SEG_TRACKS } from './biz.ts';
// Carry-and-drop tycoon: stations make items, you (and hired workers) carry them to the next station or the dock.

export type Item = 'mask' | 'wafer' | 'pwafer' | 'chip' | 'card' | 'cpu' | 'humanoid' | 'mcu' | 'soc' | 'mobo' | 'pc' | 'qpu' | 'glasses' | 'switch' | 'carai' | 'app' | 'gamepass' | 'dram' | 'tool' | 'edalic' | 'game' | 'engine' | 'booster' | 'sat' | 'satnet' | 'implant' | 'bionic' | 'cyber' | 'drug' | 'phone' | 'laptop' | 'drone' | 'rack' | 'solar' | 'battery' | 'smr' | 'ride';
export const ITEMS: Record<Item, { name: string; price: number }> = {
  mask: { name: 'Photomask', price: 25 },          // the GPU design, written onto a quartz plate
  wafer: { name: 'Silicon wafer', price: 0 },      // raw material: not sold
  pwafer: { name: 'Patterned wafer', price: 140 },
  chip: { name: 'GPU chip', price: 90 },
  card: { name: 'Graphics card', price: 420 },
  cpu: { name: 'CPU', price: 300 },                 // chiplet CPU made from patterned wafers
  humanoid: { name: 'Humanoid robot', price: 6000 }, // GPU chip (its AI brain) + CPU (control) + body
  mcu: { name: 'Microcontroller', price: 12 },        // tiny chip on a mature node: hundreds per wafer
  soc: { name: 'Phone chip (SoC)', price: 160 },      // CPU + GPU + NPU + modem on one die
  mobo: { name: 'Motherboard', price: 260 },          // PCB with chipset, VRM and microcontrollers
  pc: { name: 'Gaming PC', price: 2600 },             // motherboard + CPU + graphics card in a case
  qpu: { name: 'Quantum computer', price: 60000 },    // superconducting qubit chip in a dilution refrigerator, run by classical control CPUs
  glasses: { name: 'AR smart glasses', price: 3500 },  // waveguide displays driven by a phone chip, sensors on microcontrollers
  switch: { name: 'AI network switch', price: 20000 },  // a 51.2 Tb/s Ethernet / InfiniBand switch that joins GPU racks
  carai: { name: 'Self-driving car computer', price: 1500 }, // the AI brain of a self-driving car: an AI chip plus a safety CPU
  app: { name: 'AI software licence', price: 400 },     // enterprise AI software (agents, copilots), sold as a yearly licence
  gamepass: { name: 'Cloud gaming subscriptions', price: 150 }, // a year of game streaming, played on your racked gaming PCs
  dram: { name: 'Memory chips (DRAM & HBM)', price: 40 },  // DRAM dies, and HBM stacks of them for AI GPUs
  tool: { name: 'Chip-making tool', price: 30000 },     // an etch, deposition or lithography tool sold to other fabs
  edalic: { name: 'Chip design software (EDA)', price: 1500 }, // synthesis, place-and-route and sign-off tools, licensed per seat
  game: { name: 'Video game', price: 60 },
  engine: { name: 'Rocket engine', price: 20000 },        // a methane rocket engine: turbopumps, combustion chamber and nozzle
  booster: { name: 'Reusable rocket booster', price: 90000 }, // a first stage that lands itself and flies again
  sat: { name: 'Satellite', price: 15000 },               // an internet satellite: phone-class chips, laser links and solar panels
  satnet: { name: 'Satellite internet subscriptions', price: 3000 }, // a year of internet from orbit, sold after each launch
  implant: { name: 'Brain-computer implant', price: 12000 }, // a coin-sized implant with threads of electrodes
  bionic: { name: 'Bionic limb / exoskeleton', price: 8000 }, // a powered arm, leg or exoskeleton controlled by muscle signals
  cyber: { name: 'Cybersecurity subscription', price: 500 }, // AI threat detection for a business, per year
  drug: { name: 'AI-designed medicine', price: 3000 },     // a course of a drug found with AI protein models
  phone: { name: 'Smartphone', price: 900 },               // phone chip + memory + microcontrollers in a glass slab
  laptop: { name: 'AI laptop', price: 1600 },              // CPU, motherboard and memory in a thin aluminium case
  drone: { name: 'Drone', price: 2000 },                   // camera, delivery and farm drones flown by a phone chip
  rack: { name: 'AI server rack', price: 300000 },         // 8 graphics cards, 2 CPUs and a network switch in a liquid-cooled rack
  solar: { name: 'Solar panel', price: 250 },              // silicon cells cut from wafers, under glass
  battery: { name: 'Battery pack', price: 6000 },          // a car or grid battery pack with its management microcontroller
  smr: { name: 'Small modular reactor', price: 1000000 },  // a factory-built nuclear reactor that powers an AI data centre
  ride: { name: 'Robotaxi ride passes', price: 1500 },     // a year of driverless rides, sold per rider
};
export const SELLABLE: Item[] = ['mask', 'pwafer', 'chip', 'card', 'cpu', 'humanoid', 'mcu', 'soc', 'mobo', 'pc', 'qpu', 'glasses', 'switch', 'carai', 'app', 'gamepass', 'dram', 'tool', 'edalic', 'game', 'engine', 'booster', 'sat', 'satnet', 'implant', 'bionic', 'cyber', 'drug', 'phone', 'laptop', 'drone', 'rack', 'solar', 'battery', 'smr', 'ride'];

export type Key = 'arch' | 'wafers' | 'litho' | 'dicer' | 'assembly' | 'dc' | 'cpufab' | 'mcufab' | 'socfab' | 'mobo' | 'pcline' | 'robots' | 'lab' | 'qfab' | 'xr' | 'net' | 'auto' | 'soft' | 'stream' | 'memfab' | 'equip' | 'eda' | 'games' | 'enginefab' | 'boosterfab' | 'satfab' | 'launch' | 'neuro' | 'bionics' | 'secops' | 'biotech' | 'warehouse' | 'phonefab' | 'laptopline' | 'dronefab' | 'serverfab' | 'solarfab' | 'batteryfab' | 'reactor' | 'robotaxi';
export interface StationDef { name: string; zone: number; needs: Partial<Record<Item, number>>; makes: Item | null; n: number; time: number }
export const STATIONS: Record<Key, StationDef> = {
  arch: { name: 'Architecture lab', zone: 0, needs: {}, makes: 'mask', n: 1, time: 2.2 },
  wafers: { name: 'Wafer supply', zone: 1, needs: {}, makes: 'wafer', n: 1, time: 1.4 },
  litho: { name: 'Lithography scanner', zone: 1, needs: { mask: 1, wafer: 1 }, makes: 'pwafer', n: 1, time: 3 },
  dicer: { name: 'Dicing & packaging', zone: 2, needs: { pwafer: 1 }, makes: 'chip', n: 4, time: 4 },
  assembly: { name: 'Card assembly', zone: 3, needs: { chip: 1 }, makes: 'card', n: 1, time: 3 },
  dc: { name: 'Data centre', zone: 4, needs: { card: 1 }, makes: null, n: 0, time: 0 },
  cpufab: { name: 'CPU fab', zone: 5, needs: { pwafer: 1 }, makes: 'cpu', n: 2, time: 3.5 },
  mcufab: { name: 'Microcontroller fab', zone: 6, needs: { pwafer: 1 }, makes: 'mcu', n: 8, time: 3 },
  socfab: { name: 'Phone chip fab', zone: 6, needs: { pwafer: 1 }, makes: 'soc', n: 3, time: 4 },
  mobo: { name: 'Motherboard SMT line', zone: 7, needs: { mcu: 2 }, makes: 'mobo', n: 1, time: 3 },
  pcline: { name: 'Gaming PC assembly', zone: 7, needs: { mobo: 1, cpu: 1, card: 1 }, makes: 'pc', n: 1, time: 5 },
  robots: { name: 'Humanoid assembly', zone: 8, needs: { chip: 1, cpu: 1 }, makes: 'humanoid', n: 1, time: 6 },
  lab: { name: 'Frontier AI lab', zone: 9, needs: { card: 1 }, makes: null, n: 0, time: 0 }, // GPUs here train models: research points
  qfab: { name: 'Quantum computer fab', zone: 10, needs: { pwafer: 2, cpu: 1 }, makes: 'qpu', n: 1, time: 9 },
  xr: { name: 'AR glasses line', zone: 11, needs: { soc: 1, mcu: 2 }, makes: 'glasses', n: 2, time: 4 },
  net: { name: 'Network switch line', zone: 12, needs: { chip: 1, mcu: 1 }, makes: 'switch', n: 1, time: 4 },
  auto: { name: 'Self-driving computer line', zone: 12, needs: { chip: 1, cpu: 1 }, makes: 'carai', n: 2, time: 4 },
  soft: { name: 'AI software studio', zone: 13, needs: {}, makes: 'app', n: 2, time: 3 },
  stream: { name: 'Cloud gaming streaming', zone: 13, needs: { pc: 1 }, makes: 'gamepass', n: 20, time: 4 },
  memfab: { name: 'Memory fab (DRAM & HBM)', zone: 14, needs: { pwafer: 1 }, makes: 'dram', n: 12, time: 3.5 },
  equip: { name: 'Chip-making equipment', zone: 14, needs: { cpu: 1, mcu: 2 }, makes: 'tool', n: 1, time: 8 },
  eda: { name: 'Chip design software (EDA)', zone: 15, needs: {}, makes: 'edalic', n: 1, time: 3 },
  games: { name: 'Game studio', zone: 15, needs: {}, makes: 'game', n: 10, time: 3 },
  enginefab: { name: 'Rocket engine factory', zone: 16, needs: { cpu: 1, mcu: 2 }, makes: 'engine', n: 1, time: 5 },
  boosterfab: { name: 'Reusable booster line', zone: 16, needs: { engine: 3 }, makes: 'booster', n: 1, time: 7 },
  satfab: { name: 'Satellite factory', zone: 16, needs: { soc: 1, switch: 1 }, makes: 'sat', n: 1, time: 5 },
  launch: { name: 'Launch pad & satellite internet', zone: 16, needs: { booster: 1, sat: 2 }, makes: 'satnet', n: 50, time: 8 },
  neuro: { name: 'Brain implant lab', zone: 17, needs: { chip: 1, mcu: 1 }, makes: 'implant', n: 1, time: 5 },
  bionics: { name: 'Bionic limbs & exoskeletons', zone: 17, needs: { cpu: 1, mcu: 2 }, makes: 'bionic', n: 1, time: 4 },
  secops: { name: 'Cybersecurity operations', zone: 18, needs: {}, makes: 'cyber', n: 3, time: 3 },
  biotech: { name: 'AI drug discovery', zone: 18, needs: {}, makes: 'drug', n: 10, time: 6 },
  phonefab: { name: 'Smartphone assembly', zone: 19, needs: { soc: 1, mcu: 2, dram: 2 }, makes: 'phone', n: 2, time: 4 },
  laptopline: { name: 'AI laptop line', zone: 19, needs: { cpu: 1, mobo: 1, dram: 4 }, makes: 'laptop', n: 1, time: 4 },
  dronefab: { name: 'Drone factory', zone: 19, needs: { soc: 1, mcu: 4 }, makes: 'drone', n: 1, time: 4 },
  serverfab: { name: 'AI server racks', zone: 19, needs: { card: 8, cpu: 2, switch: 1 }, makes: 'rack', n: 1, time: 8 },
  solarfab: { name: 'Solar panel factory', zone: 20, needs: { wafer: 2 }, makes: 'solar', n: 4, time: 3 },
  batteryfab: { name: 'Battery gigafactory', zone: 20, needs: { mcu: 1 }, makes: 'battery', n: 2, time: 4 },
  reactor: { name: 'Small modular reactors', zone: 20, needs: { cpu: 2, mcu: 4, tool: 1 }, makes: 'smr', n: 1, time: 12 },
  robotaxi: { name: 'Robotaxi fleet', zone: 20, needs: { carai: 1, battery: 1 }, makes: 'ride', n: 20, time: 5 },
  warehouse: { name: 'Warehouse', zone: 3, needs: { pc: 1, card: 1, cpu: 1, mobo: 1, glasses: 1, phone: 1, laptop: 1, drone: 1 }, makes: null, n: 0, time: 0 }, // surplus stock waiting for online orders
};
export const KEYS = Object.keys(STATIONS) as Key[];

export const ZONES = [
  { name: 'GPU Architecture', cost: 0 },
  { name: 'Chip Manufacturing', cost: 4000 },
  { name: 'Packaging', cost: 18000 },
  { name: 'Card Assembly', cost: 70000 },
  { name: 'Data Centre', cost: 300000 },
  { name: 'CPU Manufacturing', cost: 1200000 },
  { name: 'Mobile & Embedded Chips', cost: 3000000 },
  { name: 'Gaming PC Factory', cost: 7000000 },
  { name: 'Robotics Division', cost: 12000000 },
  { name: 'Frontier AI Lab', cost: 25000000 },
  { name: 'Quantum Computing', cost: 60000000 },
  { name: 'Future Devices', cost: 120000000 },
  { name: 'Networking & Self-Driving', cost: 250000000 },
  { name: 'Software & Streaming', cost: 500000000 },
  { name: 'Memory & Chip Tools', cost: 1000000000 },
  { name: 'Design Software & Games', cost: 2000000000 },
  { name: 'Space: Rockets & Satellites', cost: 4000000000 },
  { name: 'Body Augmentation', cost: 8000000000 },
  { name: 'Cybersecurity & Biotech', cost: 16000000000 },
  { name: 'Devices & AI Servers', cost: 32000000000 },
  { name: 'Energy & Robotaxis', cost: 64000000000 },
];
export const DC_INCOME = 6; // $/s rent for each GPU card rented out as cloud compute
export const DC_SLOTS = 64; // cards that light every rack; the data centre holds any number (denser racks, same floor)

export type Bw = 'bwMask' | 'bwSilicon' | 'bwResist' | 'bwSubstrate' | 'bwHbm';
/** Extra machines: `${station}N` adds another machine to that section (one more batch every cycle, bigger bins). */
export type ExtraN = `${Key}N`;
export type Up = Key | Bw | ExtraN | 'carry' | 'speed' | 'workers' | 'wspeed' | 'wcarry' | 'bots' | 'botsw';
export const UPGRADES = { // grow: cost multiplier per level (default 1.85)
  arch: { name: 'Architecture lab', base: 60, max: 30 },
  wafers: { name: 'Wafer supply', base: 150, max: 30 },
  litho: { name: 'Lithography scanner', base: 300, max: 40 },
  lithoN: { name: 'Extra lithography scanner', base: 3000, max: 12 },
  assemblyN: { name: 'Extra card assembly line', base: 40000, max: 12 },
  dicer: { name: 'Dicing & packaging', base: 1200, max: 40 },
  assembly: { name: 'Card assembly', base: 4000, max: 40 },
  dc: { name: 'Data centre cooling', base: 15000, max: 10 },
  cpufab: { name: 'CPU fab', base: 30000, max: 10 },
  mcufab: { name: 'Microcontroller fab', base: 60000, max: 10 },
  socfab: { name: 'Phone chip fab', base: 70000, max: 10 },
  mobo: { name: 'Motherboard SMT line', base: 120000, max: 10 },
  pcline: { name: 'Gaming PC assembly', base: 150000, max: 10 },
  robots: { name: 'Humanoid assembly', base: 90000, max: 10 },
  lab: { name: 'Lab training cluster', base: 250000, max: 10 },
  qfab: { name: 'Quantum computer fab', base: 600000, max: 10 },
  xr: { name: 'AR glasses line', base: 1000000, max: 10 },
  net: { name: 'Network switch line', base: 2000000, max: 10 },
  auto: { name: 'Self-driving computer line', base: 2500000, max: 10 },
  soft: { name: 'AI software studio', base: 4000000, max: 10 },
  stream: { name: 'Cloud gaming streaming', base: 5000000, max: 10 },
  memfab: { name: 'Memory fab (DRAM & HBM)', base: 8000000, max: 10 },
  equip: { name: 'Chip-making equipment', base: 10000000, max: 10 },
  eda: { name: 'Chip design software (EDA)', base: 15000000, max: 10 },
  games: { name: 'Game studio', base: 20000000, max: 10 },
  enginefab: { name: 'Rocket engine factory', base: 30000000, max: 10 },
  boosterfab: { name: 'Reusable booster line', base: 40000000, max: 10 },
  satfab: { name: 'Satellite factory', base: 50000000, max: 10 },
  launch: { name: 'Launch pad & satellite internet', base: 60000000, max: 10 },
  neuro: { name: 'Brain implant lab', base: 80000000, max: 10 },
  bionics: { name: 'Bionic limbs & exoskeletons', base: 100000000, max: 10 },
  secops: { name: 'Cybersecurity operations', base: 150000000, max: 10 },
  biotech: { name: 'AI drug discovery', base: 200000000, max: 10 },
  phonefab: { name: 'Smartphone assembly', base: 300000000, max: 10 },
  laptopline: { name: 'AI laptop line', base: 350000000, max: 10 },
  dronefab: { name: 'Drone factory', base: 400000000, max: 10 },
  serverfab: { name: 'AI server racks', base: 500000000, max: 10 },
  solarfab: { name: 'Solar panel factory', base: 600000000, max: 10 },
  batteryfab: { name: 'Battery gigafactory', base: 700000000, max: 10 },
  reactor: { name: 'Small modular reactors', base: 900000000, max: 10 },
  robotaxi: { name: 'Robotaxi fleet', base: 1000000000, max: 10 },
  warehouse: { name: 'Warehouse racking', base: 40000, max: 10 },
  bwMask: { name: 'Backward: own photomask shop', base: 50000000, max: 10 },
  bwSilicon: { name: 'Backward: own polysilicon & crystal growing', base: 80000000, max: 10 },
  bwResist: { name: 'Backward: own photoresist & EUV mask blanks', base: 120000000, max: 10 },
  bwSubstrate: { name: 'Backward: own substrates & CoWoS packaging', base: 160000000, max: 10 },
  bwHbm: { name: 'Backward: own HBM memory & board parts', base: 200000000, max: 10 },
  carry: { name: 'Carry capacity', base: 80, max: 10 },
  speed: { name: 'Walk speed', base: 100, max: 10 },
  workers: { name: 'Hire worker', base: 250, max: 6 },
  wspeed: { name: 'Worker speed', base: 400, max: 10 },
  wcarry: { name: 'Worker carry capacity', base: 350, max: 10 },
  bots: { name: 'IoT factory robots', base: 1500, max: 5 * KEYS.length, grow: 1.1 }, // BOTS_PER per open section
  botsw: { name: 'Robot fleet control', base: 2500, max: 40, grow: 1.4 },
} as Record<Up, { name: string; base: number; max: number; grow?: number }>;
// every other production section gets its own extra-machine upgrade, priced at 10x the section's own
for (const k of KEYS) if (STATIONS[k].makes && !UPGRADES[`${k}N`]) UPGRADES[`${k}N`] = { name: `Extra ${STATIONS[k].name} line`, base: UPGRADES[k].base * 10, max: 12 };
/** The section an extra-machine upgrade belongs to, or null. */
export const extraOf = (u: Up): Key | null => u.endsWith('N') && u.slice(0, -1) in STATIONS ? u.slice(0, -1) as Key : null;
/** Data centre robots: they only carry graphics cards from card assembly to the data centre. */
export const dcBots = (g: Game) => unlocked(g, 'dc') ? Math.min(g.up.bots, g.dcBots ?? Math.round(g.up.bots * 0.2)) : 0;
/** Backward integration: making your own inputs for a GPU-chain section. Opens once the section reaches its old top level (10, or 20 for the scanner, dicing and cards); each level adds 1x output per run there and cuts its running cost 10%. */
export const BACKWARD: Record<Bw, Key> = { bwMask: 'arch', bwSilicon: 'wafers', bwResist: 'litho', bwSubstrate: 'dicer', bwHbm: 'assembly' };
export const BW_KEYS = Object.keys(BACKWARD) as Bw[];
export const BW_AT: Record<Bw, number> = { bwMask: 10, bwSilicon: 10, bwResist: 20, bwSubstrate: 20, bwHbm: 20 };
/** The GPU supply chain, in order. */
export const GPU_CHAIN: Key[] = ['arch', 'wafers', 'litho', 'dicer', 'assembly'];
const bwLvl = (g: Game, k: Key) => BW_KEYS.reduce((a, b) => a + (BACKWARD[b] === k ? g.up[b] : 0), 0);
/** Floor robots each open section can have. */
export const BOTS_PER = 5;
export const UP_KEYS = Object.keys(UPGRADES) as Up[];

export interface Station { inbox: Partial<Record<Item, number>>; out: number; t: number }
export interface Game {
  cash: number; zone: number; unlockPaid: number;
  st: Record<Key, Station>; carry: Item[];
  up: Record<Up, number>;
  dc: number; earned: number;
  biz: Biz; // market, executives, AI models, section sub-systems
  shop: Shop; // online store
  miss: Missions; // contracts, decisions, milestones
  fin: Fin; // calendar, loans, investors, shares
  lab: number; rp: number; res: Record<Track, number>; // GPUs training in the lab, research points, research tier per track
  dcBots?: number; // robots that only carry graphics cards from card assembly to the data centre; unset = a fifth of the fleet
  savedAt?: number; // ms clock of the last save: the gap to the next visit pays offline earnings
}

/** Away from the game the factory keeps running at half speed (no one hauls by hand), for up to 8 hours. */
export const OFFLINE_CAP = 8 * 3600, OFFLINE_RATE = 0.5;
export function offlineEarn(g: Game, secs: number): number {
  const e = Math.max(0, g.fin.opPS) * Math.min(Math.max(0, secs), OFFLINE_CAP) * OFFLINE_RATE;
  g.cash += e; // shortcut: cash only, not booked in the statements; book it if the statements must balance to the cent
  return e;
}

/** Executives act on their own by default; executives in older saves are switched over once. */
function actOnOwn(b: Biz): Biz {
  if (!b.actAll) { for (const e of Object.values(b.execs)) if (e) e.power = 'act'; b.proposals = []; b.actAll = true; }
  return b;
}

export function newGame(): Game {
  return {
    cash: 0, zone: 0, unlockPaid: 0, carry: [], dc: 0, earned: 0, lab: 0, rp: 0, biz: newBiz(), fin: newFin(), shop: newShop(), miss: newMissions(),
    res: Object.fromEntries(TRACKS.map(t => [t, 0])) as Record<Track, number>,
    st: Object.fromEntries(KEYS.map(k => [k, { inbox: {}, out: 0, t: 0 }])) as Record<Key, Station>,
    up: Object.fromEntries(UP_KEYS.map(k => [k, 0])) as Record<Up, number>,
  };
}
/** Fill in anything a save from an older version lacks. */
export const loadGame = (saved: Partial<Game>): Game => {
  const g = newGame(), up = { ...g.up, ...saved.up };
  if (up.workers) { up.bots = Math.min(UPGRADES.bots.max, up.bots + 2 * up.workers); up.workers = 0; } // human haulers retired: each becomes two robots
  return { ...g, ...saved, up, st: { ...g.st, ...saved.st }, res: { ...g.res, ...saved.res }, biz: actOnOwn({ ...g.biz, ...saved.biz }), shop: { ...g.shop, ...saved.shop }, miss: { ...g.miss, ...saved.miss }, fin: { ...g.fin, ...saved.fin, lastEarned: saved.earned ?? 0 } };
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


export const unlocked = (g: Game, k: Key) => STATIONS[k].zone <= g.zone;
export const cycleTime = (g: Game, k: Key) => STATIONS[k].time * 0.85 ** g.up[k] * 0.92 ** g.res.fab * 0.94 ** subLvl(g, k, 'speed') * execSpeed(g) / fxMul(g, 'speed');
/** Electricity, chemicals and gases for one batch (5% of what it sells for); the section's cost sub-system lowers it. */
export const runCost = (g: Game, k: Key) => STATIONS[k].makes ? 0.05 * ITEMS[STATIONS[k].makes!].price * STATIONS[k].n * 0.88 ** subLvl(g, k, 'cost') * 0.9 ** bwLvl(g, k) : 0;
/** Machines working side by side at a station: each extra scanner exposes another wafer every cycle. */
export const machines = (g: Game, k: Key) => 1 + (g.up[`${k}N`] ?? 0);
/** Items per batch multiplier: in the GPU line every level adds 1x (a mask exposes more wafers, a wafer yields more dies, more cards per run): 11x at level 10, 21x at 20. */
/** Every production section makes 1 more batch's worth per run at each level (as the GPU lines always did): the same inputs give more products. */
export const outMul = (g: Game, k: Key) => STATIONS[k].makes ? 1 + g.up[k] + bwLvl(g, k) : 1;
export const outCap = (g: Game, k: Key) => (12 + g.up[k] * 4) * machines(g, k) * outMul(g, k);
/** Input bins grow with the output multiplier, so a section that makes x27 per run can stock enough inputs to keep running. */
export const inCap = (g: Game, k: Key) => (8 + g.up[k] * 2) * machines(g, k) * outMul(g, k);
export const carryCap = (g: Game) => 4 + g.up.carry * 2;
export const walkSpeed = (g: Game) => 3.2 * (1 + g.up.speed * 0.08);
export const workerSpeed = (g: Game) => 2.2 * (1 + g.up.wspeed * 0.1);
export const workerCap = (g: Game) => 3 + Math.floor(g.up.wspeed / 2) + g.up.wcarry * 2;
/** Rent before power: GPUs × rental price × research, network and storage, throttled if the power supply is too small. */
export const dcGross = (g: Game) => g.dc * DC_INCOME * (1 + g.up.dc * 0.15) * saleMult(g, 'compute') * resMult(g, 'gpu') * resMult(g, 'hbm') * resMult(g, 'model') * resMult(g, 'sw') * resMult(g, 'quantum') * resMult(g, 'future') * resMult(g, 'net') * resMult(g, 'cloud') * resMult(g, 'data') * resMult(g, 'servers')
  * (1 + 0.06 * subLvl(g, 'dc', 'net') + 0.03 * subLvl(g, 'dc', 'store')) * dcPower(g).throttle;
/** Data centre profit a second: rent minus the electricity bill. */
export const dcIncome = (g: Game) => dcGross(g) - dcPower(g).cost;
/** Research points a second from GPUs training models in the lab. */
export const labRP = (g: Game) => g.lab * (1 + g.up.lab * 0.2) * (1 + g.res.model * 0.5) * (1 + 0.1 * subLvl(g, 'lab', 'team'));
export const DC_RP = 0.1; // research points a second per rented-out data centre GPU (customers' workloads teach you what to build next)
/** Research points a second from the R&D team in every production section: grows with the square of its level, and later zones do more advanced research. */
export const secRP = (g: Game) => KEYS.reduce((a, k) => a + (STATIONS[k].makes && unlocked(g, k) ? 0.2 * (1 + g.up[k]) ** 2 * (1 + STATIONS[k].zone / 2) : 0), 0);
export const rpRate = (g: Game) => (labRP(g) + g.dc * DC_RP + secRP(g)) * execRP(g) * modelRP(g) * resMult(g, 'quantum') * (1 + 0.3 * synergy(g, 'eda')) * fxMul(g, 'rp');
/** Subsidiary synergy (as in CPU vs GPU): 0 while a section is locked, then 0.5 rising to 1 at upgrade level 10. */
export const synergy = (g: Game, k: Key) => unlocked(g, k) ? 0.5 + g.up[k] / 20 : 0;
// UPGRADE_SCALE: upgrades cost 3x their table price and climb 1.85x a level, so they take real saving
const UPGRADE_SCALE = 3;
export const upCost = (g: Game, u: Up) => Math.round(UPGRADE_SCALE * UPGRADES[u].base * (UPGRADES[u].grow ?? 1.85) ** g.up[u]);
/** Lithography machine generations; the scanner upgrade level moves through them. Finer nodes make every chip worth more. */
export const LITHO_TIERS = [
  { name: 'DUV dry scanner', spec: 'ArF 193 nm · 38 nm lines', from: 0 },
  { name: 'DUV immersion scanner', spec: 'ArF-i 193 nm in water · 7 nm with multi-patterning', from: 3 },
  { name: 'EUV scanner', spec: '13.5 nm light from tin plasma · 5 nm and 3 nm', from: 6 },
  { name: 'High-NA EUV scanner', spec: '0.55 NA optics · 2 nm and beyond', from: 9 },
];
export const lithoTier = (g: Game) => LITHO_TIERS.findLastIndex(t => g.up.litho >= t.from);
export const NODE_BONUS = 0.25; // +25% on wafers, chips and cards per lithography tier
const nodeMult = (g: Game, it: Item) => it === 'pwafer' || it === 'chip' || it === 'card' || it === 'cpu' || it === 'soc' ? 1 + lithoTier(g) * NODE_BONUS : 1;
/** Research tracks that raise each product's price (every sellable product has at least one). */
export const PRICE_TRACKS: Partial<Record<Item, Track[]>> = {
  mask: ['eda'], pwafer: ['equip'], chip: ['gpu', 'pack'], card: ['gpu', 'sw', 'future', 'pack'], cpu: ['cpu', 'pack'], mobo: ['mem', 'systems', 'iot'], pc: ['cpu', 'os', 'systems', 'laptops'],
  humanoid: ['robot', 'systems'], mcu: ['mobile', 'iot'], soc: ['mobile', 'asic'], qpu: ['quantum'], glasses: ['future', 'mobile', 'os', 'xr'], switch: ['future', 'net', 'asic'], carai: ['robot', 'auto', 'asic'],
  app: ['sw', 'os', 'apps', 'data', 'devtools', 'agents'], gamepass: ['gpu', 'games', 'apps', 'streaming'], game: ['gpu', 'games', 'devtools'], dram: ['hbm', 'mem'], tool: ['equip'], edalic: ['sw', 'eda', 'devtools'],
  engine: ['future', 'space'], booster: ['future', 'space'], sat: ['future', 'space'], satnet: ['future', 'space'],
  implant: ['future', 'bio'], bionic: ['robot', 'bio'], cyber: ['sw', 'security', 'agents'], drug: ['model', 'bio'],
  phone: ['mobile', 'os', 'phones'], laptop: ['cpu', 'systems', 'os', 'laptops'], drone: ['auto', 'mobile', 'drones'], rack: ['gpu', 'systems', 'net', 'servers'],
  solar: ['energy', 'fab'], battery: ['energy', 'batteries'], smr: ['energy', 'future', 'nuclear'], ride: ['auto', 'model', 'robotaxi', 'batteries'],
};
const resPrice = (g: Game, it: Item) => (PRICE_TRACKS[it] ?? []).reduce((m, t) => m * resMult(g, t), 1);
/** Base price × node × research × what the market pays you against real rivals (your price, quality, brand). */
export const basePrice = (g: Game, it: Item) => ITEMS[it].price * nodeMult(g, it) * resPrice(g, it);
export const price = (g: Game, it: Item) => Math.round(basePrice(g, it) * saleMult(g, it));
export const botSpeed = (g: Game) => 3.4 * (1 + g.up.botsw * 0.1);
/** Items a robot carries: 20, plus 10 a fleet-control level (420 at the top). */
export const botCap = (g: Game) => 20 + g.up.botsw * 10;
/** Upgrades for stations in locked zones are hidden; hiring is capped by how many stations there are to staff. */
export const upAvailable = (g: Game, u: Up): boolean => u in BACKWARD ? g.up[BACKWARD[u as Bw]] >= BW_AT[u as Bw] : u in STATIONS ? unlocked(g, u as Key) : extraOf(u) ? unlocked(g, extraOf(u)!) : u === 'workers' || u === 'wspeed' || u === 'wcarry' ? false // only robots on the floor now
  : u === 'bots' ? g.up.bots < Math.min(UPGRADES.bots.max, BOTS_PER * KEYS.filter(k => unlocked(g, k)).length) : u === 'botsw' ? g.up.bots > 0 : true;

/** The unlocked station that uses this item (the next step in the chain), if any. */
export const consumer = (g: Game, it: Item): Key | null => KEYS.find(k => unlocked(g, k) && STATIONS[k].needs[it]) ?? null;
/** Every unlocked station that uses this item: carriers take turns between them (cards go to the data centre, the AI lab and the PC line). */
export const consumers = (g: Game, it: Item): Key[] => KEYS.filter(k => k !== 'warehouse' && unlocked(g, k) && STATIONS[k].needs[it]);
/** Warehouse: holds surplus finished products until online orders take them. */
export const whCap = (g: Game) => 250 + 200 * g.up.warehouse;
export const whStock = (g: Game) => Object.values(g.st.warehouse.inbox).reduce((a, n) => a + (n ?? 0), 0);
/** How short a station is of an item: 1 = empty inbox, 0 = full. The data centre and lab always want cards: whichever has fewer is shorter. */
export const shortage = (g: Game, k: Key, it: Item) => k === 'warehouse' ? 1 - Math.min(1, whStock(g) / whCap(g)) : !STATIONS[k].makes ? 0.25 + 0.8 * (1 - (k === 'lab' ? g.lab : g.dc) / (g.dc + g.lab + 1)) : 1 - Math.min(1, (g.st[k].inbox[it] ?? 0) / inCap(g, k));
/** The station that needs to be emptied most (its output is piling up and the next step is short). busy = robots already going there. */
export function bestJob(g: Game, busy: Partial<Record<Key, number>> = {}): Key | null {
  let best: Key | null = null, top = 0;
  for (const k of KEYS) {
    const it = STATIONS[k].makes, out = g.st[k].out;
    if (!it || !unlocked(g, k) || out < 1) continue;
    if (g.shop.lvl && g.shop.list[it] && out < outCap(g, k) * 0.9 && !neediest(g, it)) continue; // nowhere to take it but the dock: leave it for online orders
    const cs = consumers(g, it), need = cs.length ? Math.max(...cs.map(c => shortage(g, c, it))) : 0.3;
    const score = (out / outCap(g, k) + 0.2) * (0.3 + need) / (1 + (busy[k] ?? 0));
    if (score > top) { top = score; best = k; }
  }
  return best;
}
/** Research the CTO could buy now (a track whose next tier has arrived). */
export const researchOpen = (g: Game) => TRACKS.some(t => g.res[t] < RESEARCH[t].tiers.length - 1 && year(g) >= resYear(t, g.res[t] + 1));
/** Share of GPUs that belong in the AI lab: the CEO sets it from how many research points are banked; without a CEO, half while there is research to do, a fifth after. */
export const labTarget = (g: Game) => g.biz.labShare ?? (researchOpen(g) ? 0.5 : 0.2);
/** Data centre or AI lab for a load of spare cards, keeping the lab at its share of all GPUs. */
export const cardSink = (g: Game): Key => g.lab < labTarget(g) * (g.lab + g.dc) ? 'lab' : 'dc';
/** Research points the next two years of research will cost (every tier that arrives by then). */
export function rpNeed(g: Game): number {
  const y = year(g) + 2; let need = 0;
  for (const t of TRACKS) for (let i = g.res[t] + 1; i < RESEARCH[t].tiers.length && resYear(t, i) <= y; i++) need += resCost(g, t).rp * 1.6 ** (i - g.res[t] - 1); // shortcut: later tiers estimated at 1.6x each
  return need;
}
/** Lab GPUs kept for training the biggest AI model (twice its GPU count). */
export const LAB_KEEP = 1024;
/** Where to deliver this item: consumers with room take turns (turn = a running count), shortest first, so the data centre, lab and PC line all get cards. null = all full: sell it. */
export function neediest(g: Game, it: Item, turn = 0): Key | null {
  const open = consumers(g, it).filter(c => shortage(g, c, it) > 0.15).sort((a, b) => shortage(g, b, it) - shortage(g, a, it));
  // production lines short of it come first (they need only a small stock); the data centre and lab take the rest
  const lines = open.filter(c => STATIONS[c].makes);
  const empty = lines.filter(c => shortage(g, c, it) >= 0.99), pool = empty.length ? empty : lines; // a stopped line comes before one that is only low
  if (pool.length) return pool[turn % pool.length];
  const sinks = open.filter(c => !STATIONS[c].makes);
  if (sinks.length) return sinks.length > 1 ? cardSink(g) : sinks[0];
  // nothing of ours is short of it: surplus that sells online goes to the warehouse rather than the dock
  return unlocked(g, 'warehouse') && g.shop.lvl && g.shop.list[it] && STATIONS.warehouse.needs[it] && whStock(g) < whCap(g) && (g.st.warehouse.inbox[it] ?? 0) < whCap(g) / Object.keys(STATIONS.warehouse.needs).length ? 'warehouse' : null; // each product gets a fair share of the warehouse
}

export function tick(g: Game, dt: number, rand: () => number = Math.random) {
  for (const k of KEYS) {
    const def = STATIONS[k], s = g.st[k], n = def.n * outMul(g, k);
    if (!def.makes || !unlocked(g, k)) continue;
    const ready = Object.entries(def.needs).every(([it, n]) => (s.inbox[it as Item] ?? 0) >= n!);
    if (!ready || s.out + n > outCap(g, k)) { s.t = 0; continue; }
    s.t += dt;
    if (s.t >= cycleTime(g, k)) {
      s.t = 0;
      // every machine with a full set of inputs and room for its output finishes one batch
      const batches = Math.min(machines(g, k), Math.floor((outCap(g, k) - s.out) / n),
        ...Object.entries(def.needs).map(([it, n]) => Math.floor((s.inbox[it as Item] ?? 0) / n!)));
      for (const [it, n] of Object.entries(def.needs)) s.inbox[it as Item]! -= n! * batches;
      const extra = (g.biz.frac[k] ?? 0) + n * batches * 0.05 * subLvl(g, k, 'yield'); // better yield: some batches give an extra item
      s.out += n * batches + Math.floor(extra);
      g.biz.frac[k] = extra % 1;
      noteMade(g, def.makes, n * batches + Math.floor(extra));
      const rc = Math.min(g.cash, runCost(g, k) * batches); g.cash -= rc; book(g, 'cogs', rc);
    }
  }
  for (const it of SELLABLE) { // the world market buys your share of its demand, as far as your sections can supply it
    const v = worldSales(g, it) * dt; if (!v) continue;
    const d = divOf(it), gross = v * (1 - mktPct(g)), cash = gross * (1 - outside(g, d));
    noteRevenue(g, d, gross); book(g, 'sales', v); book(g, 'marketing', v - gross); book(g, 'minority', gross - cash);
    g.cash += cash; g.earned += cash;
  }
  const roy = knowSegs().reduce((a, s) => a + royalty(g, s), 0) * dt; // rivals license your IP while you lead
  g.cash += roy; g.earned += roy; book(g, 'sales', roy);
  const dcI = dcIncome(g) * dt, apiI = apiIncome(g) * dt;
  noteRevenue(g, 'cloud', Math.max(0, dcI)); noteRevenue(g, 'ai', apiI);
  book(g, 'cloud', dcGross(g) * dt); book(g, 'power', dcGross(g) * dt - dcI); book(g, 'ai', apiI);
  book(g, 'minority', Math.max(0, dcI) * outside(g, 'cloud') + apiI * outside(g, 'ai'));
  const income = dcI * (1 - outside(g, 'cloud')) + apiI * (1 - outside(g, 'ai'));
  g.cash += income; g.earned += income;
  g.rp += rpRate(g) * dt;
  shopTick(g, dt); // online orders
  bizTick(g, dt, rand, Math.max(0, income)); // marketing budget, executive pay, rival prices, model training
  missionTick(g, dt, rand); // contracts, decisions
  finTick(g, dt, rand); // calendar, loan interest, share prices
  const acts = execTick(g); // executives with power to act spend their budget once a month
  if (acts.length) g.biz.execLog = [...acts, ...g.biz.execLog].slice(0, 12);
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
  const s = g.st[k], i = carry.findLastIndex(it => STATIONS[k].needs[it] && (k === 'warehouse' ? whStock(g) < whCap(g) : !STATIONS[k].makes || (s.inbox[it] ?? 0) < inCap(g, k)));
  if (i < 0) return null;
  const [it] = carry.splice(i, 1);
  if (k === 'dc') g.dc++; else if (k === 'lab') g.lab++; else s.inbox[it] = (s.inbox[it] ?? 0) + 1;
  return it;
}

/** Sell one item at the shipping dock. Returns the money made (0 if nothing sellable is carried). */
export function sell(g: Game, carry: Item[]): number {
  const i = carry.findLastIndex(it => SELLABLE.includes(it));
  if (i < 0) return 0;
  return sellItem(g, carry.splice(i, 1)[0]);
}
/** Book one sale at the price times `mult` (the online store sells above the dock price). Returns the cash kept. */
export function sellItem(g: Game, it: Item, mult = 1): number {
  const p = price(g, it) * mult, d = divOf(it), gross = p * (1 - mktPct(g)); // the marketing budget is a share of sales
  noteRevenue(g, d, gross);
  const cash = gross * (1 - outside(g, d)); // a listed division shares its sales with outside shareholders
  book(g, 'sales', p); book(g, 'marketing', p - gross); book(g, 'minority', gross - cash);
  g.cash += cash; g.earned += cash;
  return cash;
}

/** Pay towards the next zone; returns true when the zone opens. */
/** Research points that come with each addition: new sectors and section upgrades bring their R&D teams' know-how (1 point per $1,000 spent). */
export const RP_PER_USD = 0.001;
export const unlockRP = (z: number) => Math.round((ZONES[z]?.cost ?? 0) * RP_PER_USD);
export function payUnlock(g: Game, amount: number): boolean {
  const z = ZONES[g.zone + 1];
  if (!z) return false;
  const pay = Math.min(amount, g.cash, z.cost - g.unlockPaid);
  g.cash -= pay; g.unlockPaid += pay; book(g, 'capex', pay);
  if (g.unlockPaid < z.cost) return false;
  g.zone++; g.unlockPaid = 0; g.rp += unlockRP(g.zone);
  return true;
}

export function buyUpgrade(g: Game, u: Up): boolean {
  const c = upCost(g, u);
  if (!upAvailable(g, u) || g.up[u] >= UPGRADES[u].max || g.cash < c) return false;
  g.cash -= c; g.up[u]++; book(g, 'capex', c);
  if ((u as Key) in STATIONS) g.rp += Math.round(c * RP_PER_USD); // a bigger section brings more R&D
  return true;
}

/** One-line goal for the banner. */
export function objective(g: Game): string {
  const next = ZONES[g.zone + 1];
  if (next && g.cash + g.unlockPaid >= next.cost) return `Unlock ${next.name}: stand on the magenta pad`;
  const held = g.carry[g.carry.length - 1];
  if (held) {
    const c = consumer(g, held);
    if (c) return `Drop the ${ITEMS[held].name.toLowerCase()} at the ${STATIONS[c].name}`;
    return `Sell the ${ITEMS[held].name.toLowerCase()} at the shipping dock`;
  }
  const from = [...KEYS].reverse().find(k => unlocked(g, k) && STATIONS[k].makes && g.st[k].out > 0);
  if (from) return `Pick up ${ITEMS[STATIONS[from].makes!].name.toLowerCase()}s at the ${STATIONS[from].name}`;
  if (next) return `Earn $${fmt(next.cost - g.unlockPaid)} to unlock ${next.name}`;
  return 'Rent out GPUs in the data centre, train models in the lab, and research the next generation';
}

export const fmt = (n: number) => n >= 1e12 ? `${(n / 1e12).toFixed(2)}T` : n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(1)}K` : Math.floor(n).toLocaleString('en-US');

/**
 * Game roadmap: the real chip-making chain, marked by what this game already has.
 * 'in' = a station or system in this game, 'part' = shown only as a step or inside another station, 'todo' = not in this game yet.
 * se = Silicon Empire (the CPU vs GPU game) already models it, so its design can be reused.
 */
export type RoadStatus = 'in' | 'part' | 'todo';
export const ROADMAP: { stage: string; steps: { name: string; s: RoadStatus; se?: boolean; note: string }[] }[] = [
  { stage: 'Research & design', steps: [
    { name: 'GPU architecture & performance modelling', s: 'in', se: true, note: 'Architecture lab' },
    { name: 'RTL design, verification & emulation', s: 'part', se: true, note: 'Plan phases only: no labs to staff' },
    { name: 'Physical design & timing sign-off', s: 'part', se: true, note: 'Plan phase only' },
    { name: 'EDA tool licences & IP blocks (PCIe, HBM PHY)', s: 'todo', se: true, note: 'Buy or build interface IP' },
    { name: 'Process node R&D (PDK from the foundry)', s: 'part', note: 'Lithography tiers stand in for this' },
    { name: 'Tape-out & photomasks', s: 'in', se: true, note: 'Photomask item' },
  ] },
  { stage: 'Wafer fab (front end)', steps: [
    { name: 'Silicon ingot growth, slicing & polishing', s: 'part', note: 'Wafer supply hands out ready wafers' },
    { name: 'Lithography: DUV → EUV → High-NA EUV', s: 'in', se: true, note: 'Scanner upgrade tiers' },
    { name: 'Deposition (CVD, ALD) & etch', s: 'todo', se: true, note: 'Repeats ~80 times with lithography' },
    { name: 'Ion implant & anneal', s: 'todo', se: true, note: '' },
    { name: 'CMP polishing & copper interconnect (BEOL)', s: 'todo', se: true, note: '' },
    { name: 'Metrology, inspection & yield learning', s: 'todo', se: true, note: 'Yield would set how many chips a wafer gives' },
  ] },
  { stage: 'Test & binning', steps: [
    { name: 'Wafer probe (sort)', s: 'todo', se: true, note: 'Find bad dies before packaging' },
    { name: 'Binning into SKUs', s: 'todo', se: true, note: 'Dies with faulty SMs become cheaper cut-down GPUs' },
    { name: 'Final test & burn-in', s: 'todo', se: true, note: '' },
  ] },
  { stage: 'Memory', steps: [
    { name: 'DRAM fab', s: 'todo', se: true, note: 'Memory dies for HBM and GDDR' },
    { name: 'HBM stacking with TSVs (8-16 high)', s: 'part', se: true, note: 'Only in the GPU model: no station makes it' },
    { name: 'HBM research: HBM2e → HBM3 → HBM3e → HBM4 → HBM4e', s: 'in', se: true, note: 'Research → HBM memory' },
    { name: 'GDDR6 / GDDR7 for gaming cards', s: 'todo', se: true, note: '' },
    { name: 'LPDDR5X for laptops & edge', s: 'todo', se: true, note: '' },
  ] },
  { stage: 'Advanced packaging', steps: [
    { name: 'Dicing', s: 'in', se: true, note: 'Dicing & packaging station' },
    { name: 'Silicon interposer & CoWoS (2.5D)', s: 'part', se: true, note: 'Folded into the dicing station' },
    { name: 'Chiplets & 3D stacking (past the reticle limit)', s: 'todo', se: true, note: '' },
    { name: 'Package substrate & underfill', s: 'todo', se: true, note: '' },
  ] },
  { stage: 'Boards & systems', steps: [
    { name: 'Graphics card assembly', s: 'in', se: true, note: 'Card assembly station' },
    { name: 'Power delivery (VRM) & cooling (air, liquid)', s: 'part', se: true, note: 'Shown on the card: no upgrade or research' },
    { name: 'Servers, racks & NVLink switches', s: 'todo', se: true, note: '' },
    { name: 'Data centre', s: 'in', se: true, note: 'Earns from installed cards' },
    { name: 'Drivers & a CUDA-style software stack', s: 'in', se: true, note: 'Software that makes the hardware sell' },
  ] },
  { stage: 'Products for each market', steps: [
    { name: 'Data-centre AI GPU (HBM): Volta → Ampere → Hopper → Blackwell → Rubin', s: 'in', se: true, note: 'Research → GPU generation, with real specs' },
    { name: 'Gaming GPU (GDDR7)', s: 'todo', se: true, note: '' },
    { name: 'Workstation GPU (pro drivers, ECC memory)', s: 'todo', se: true, note: '' },
    { name: 'Laptop GPU (low power, LPDDR / GDDR)', s: 'todo', se: true, note: '' },
    { name: 'Edge & automotive chips', s: 'todo', se: true, note: '' },
    { name: 'Export-compliant cut-down data-centre GPU', s: 'todo', se: true, note: 'Lower spec for restricted markets' },
    { name: 'Phone chip (SoC)', s: 'in', se: true, note: 'Phone chip fab' },
    { name: 'Microcontrollers', s: 'in', se: true, note: 'Microcontroller fab: hundreds per wafer' },
    { name: 'Motherboards & gaming PCs', s: 'in', se: true, note: 'Motherboard SMT line + Gaming PC assembly' },
    { name: 'CPU line (x86 / ARM)', s: 'in', se: true, note: 'The CPU side of CPU vs GPU' },
  ] },
  { stage: 'Research (future tech)', steps: [
    { name: 'Transistors: FinFET → gate-all-around → stacked CFET', s: 'in', se: true, note: 'Each step packs more transistors per mm²' },
    { name: 'Backside power delivery', s: 'in', note: 'Power wires under the transistors, signals on top' },
    { name: 'New materials: 2D channels, high-k gates, cobalt & ruthenium wires', s: 'todo', note: '' },
    { name: 'Silicon photonics & co-packaged optics', s: 'todo', se: true, note: 'Light instead of copper between chips' },
    { name: 'Memory research: HBM4e, CXL memory pools, processing-in-memory', s: 'todo', se: true, note: '' },
    { name: 'Quantum & neuromorphic chips', s: 'todo', se: true, note: '' },
  ] },
  { stage: 'CPU manufacturing', steps: [
    { name: 'CPU core design: x86, ARM, RISC-V', s: 'in', se: true, note: 'CPU fab + Research → CPU generation' },
    { name: 'Out-of-order pipeline, branch prediction, SIMD units', s: 'todo', se: true, note: 'What makes one thread fast' },
    { name: 'Cache hierarchy: L1 / L2 per core, shared L3', s: 'part', note: 'Shown on the CPU die' },
    { name: 'Chiplets: core dies + I/O die on one package', s: 'part', se: true, note: 'Shown in View GPU → CPU chip' },
    { name: 'Same fab steps as the GPU (litho, etch, deposition)', s: 'in', note: 'CPU fab takes patterned wafers' },
    { name: 'Clock-speed binning & heat spreader lid', s: 'todo', se: true, note: 'Fast dies sold as top models' },
    { name: 'Desktop, laptop & server CPU lines', s: 'part', se: true, note: '' },
  ] },
  { stage: 'AI inference architecture', steps: [
    { name: 'Inference chips: low-precision tensor cores (FP8, FP4, INT8)', s: 'todo', se: true, note: '' },
    { name: 'Model serving: batching, KV cache, speculative decoding', s: 'todo', se: true, note: 'More answers per GPU per second' },
    { name: 'Quantisation & distillation', s: 'todo', se: true, note: 'Smaller models for cheaper chips' },
    { name: 'Edge inference: phones, laptops, cars (NPUs)', s: 'todo', se: true, note: '' },
  ] },
  { stage: 'Data centre architecture', steps: [
    { name: 'GPU servers: 8 GPUs, CPUs, NICs per node', s: 'todo', se: true, note: '' },
    { name: 'Rack-scale systems: 72 GPUs on one NVLink domain', s: 'todo', se: true, note: '' },
    { name: 'Networks: scale-up NVLink, scale-out InfiniBand / Ethernet', s: 'todo', se: true, note: '' },
    { name: 'Power: substations, 100+ kW per rack', s: 'todo', se: true, note: '' },
    { name: 'Liquid cooling: direct-to-chip, cooling towers', s: 'todo', se: true, note: 'Data centre cooling upgrade only adds income' },
    { name: 'Storage & data pipelines', s: 'todo', note: '' },
  ] },
  { stage: 'Frontier model labs', steps: [
    { name: 'Training clusters of 100,000+ GPUs', s: 'part', se: true, note: '' },
    { name: 'Model architectures: transformer, mixture-of-experts, multimodal', s: 'in', se: true, note: '' },
    { name: 'Data collection, cleaning & tokenising', s: 'todo', se: true, note: '' },
    { name: 'Pre-training, fine-tuning & reinforcement learning', s: 'todo', se: true, note: '' },
    { name: 'Evaluations & safety testing', s: 'todo', note: 'Before release' },
    { name: 'API & products that sell the model', s: 'part', se: true, note: '' },
  ] },
  { stage: 'Robotics', steps: [
    { name: 'IoT factory robots', s: 'in', note: 'Robots upgrade: carry items between stations' },
    { name: 'Robot computer: edge SoC (CPU + GPU + NPU)', s: 'part', se: true, note: '' },
    { name: 'Sensors: cameras, lidar, force & touch', s: 'todo', note: '' },
    { name: 'Robot AI: perception, planning, vision-language-action models', s: 'in', se: true, note: '' },
    { name: 'Simulation & sim-to-real training', s: 'todo', note: 'Train in a virtual factory first' },
    { name: 'Actuators, motors & humanoids', s: 'in', note: 'Robotics division builds humanoids' },
  ] },
];

/**
 * Research: data centre GPUs (slowly) and the Frontier AI lab's GPUs (fast) earn research points (RP); spend RP and cash to move a track to its next tier.
 * Tier 0 of each track is what you start with. Specs are the real chips each tier stands for (est. = announced, not shipped).
 */
export type Track = 'gpu' | 'hbm' | 'sw' | 'cpu' | 'robot' | 'fab' | 'model' | 'quantum' | 'future' | 'mobile' | 'net' | 'auto' | 'space' | 'bio' | 'logistics' | 'pack' | 'mem' | 'equip' | 'eda' | 'cloud' | 'games' | 'security' | 'os' | 'apps' | 'data' | 'asic' | 'devtools' | 'systems' | 'energy' | 'phones' | 'laptops' | 'drones' | 'servers' | 'batteries' | 'nuclear' | 'robotaxi' | 'xr' | 'iot' | 'agents' | 'streaming';
export const TRACKS: Track[] = ['gpu', 'hbm', 'sw', 'cpu', 'robot', 'fab', 'model', 'quantum', 'future', 'mobile', 'net', 'auto', 'space', 'bio', 'logistics', 'pack', 'mem', 'equip', 'eda', 'cloud', 'games', 'security', 'os', 'apps', 'data', 'asic', 'devtools', 'systems', 'energy', 'phones', 'laptops', 'drones', 'servers', 'batteries', 'nuclear', 'robotaxi', 'xr', 'iot', 'agents', 'streaming'];
export interface Tier { name: string; spec: string; year?: number }
export const RESEARCH: Record<Track, { name: string; effect: string; bonus: number; tiers: Tier[] }> = {
  gpu: { name: 'Data-centre GPU generation', effect: 'card price and GPU rent', bonus: 0.35, tiers: [
    { name: 'Volta (V100, 2017)', spec: '12 nm · 32 GB HBM2 · 0.9 TB/s · 125 TFLOPS FP16 tensor · 300 W' },
    { name: 'Ampere (A100, 2020)', spec: '7 nm · 80 GB HBM2e · 2.0 TB/s · 312 TFLOPS FP16 · 400 W' },
    { name: 'Hopper (H100, 2022)', spec: '4 nm · 80 GB HBM3 · 3.35 TB/s · 990 TFLOPS FP16, 1,979 FP8 · 700 W' },
    { name: 'Hopper (H200, 2024)', spec: '4 nm · 141 GB HBM3e · 4.8 TB/s · same compute as H100, more memory · 700 W' },
    { name: 'Blackwell (B200, 2024)', spec: '2 dies joined at 10 TB/s · 208 B transistors · 192 GB HBM3e · 8 TB/s · 9 PFLOPS FP4 · 1,000 W' },
    { name: 'Blackwell Ultra (B300, 2025)', spec: '288 GB HBM3e · 8 TB/s · 15 PFLOPS FP4 · ~1,400 W · NVL72 racks' },
    { name: 'Rubin (2026, est.)', spec: '3 nm · 288 GB HBM4 · ~22 TB/s · ~50 PFLOPS FP4 inference · Vera CPU partner' },
    { name: 'FUTURE: Rubin Ultra (2027)', spec: '4 dies · 1 TB HBM4e · NVL576 Kyber racks at 600 kW (announced)', year: 2027.5 },
    { name: 'FUTURE: Feynman (2028)', spec: 'next architecture after Rubin; custom HBM and co-packaged optics (announced name)', year: 2028.5 },
    { name: 'FUTURE: 1.4 nm angstrom-era GPU (2030, est.)', spec: 'High-NA EUV, backside power, 3D-stacked SRAM on logic', year: 2030 },
  ] },
  hbm: { name: 'HBM memory', effect: 'GPU rent (bandwidth feeds the tensor cores)', bonus: 0.15, tiers: [
    { name: 'HBM2', spec: '8-high stack · 256 GB/s per stack' },
    { name: 'HBM2e', spec: '8-high · 460 GB/s per stack' },
    { name: 'HBM3', spec: '12-high · 819 GB/s per stack · 1,024-bit bus' },
    { name: 'HBM3e', spec: '12-high · 1.2 TB/s per stack · 36 GB' },
    { name: 'HBM4', spec: '16-high · 2,048-bit bus · ~2 TB/s per stack · logic base die' },
    { name: 'HBM4e (est.)', spec: 'custom base die with compute logic · ~3 TB/s per stack' },
  ] },
  sw: { name: 'CUDA software stack', effect: 'card price and GPU rent (developers buy the platform, not just the chip)', bonus: 0.25, tiers: [
    { name: 'Drivers only', spec: 'the GPU draws graphics; general code cannot use it' },
    { name: 'CUDA 1.0 (2007)', spec: 'C/C++ kernels run on thousands of GPU threads: grids → blocks → warps of 32 threads' },
    { name: 'CUDA libraries: cuBLAS, cuFFT', spec: 'tuned matrix maths and signal processing anyone can call' },
    { name: 'cuDNN (2014)', spec: 'neural-network layers for TensorFlow and PyTorch: deep learning moves to GPUs' },
    { name: 'NCCL + NVLink', spec: 'all-reduce across thousands of GPUs: one model trains on a whole cluster' },
    { name: 'TensorRT & Triton', spec: 'compile trained models for fast, low-precision inference serving' },
    { name: 'Dynamo & AI Enterprise', spec: 'splits prefill and decode across racks; one stack from laptop to AI factory' },
  ] },
  cpu: { name: 'CPU generation', effect: 'CPU price', bonus: 0.3, tiers: [
    { name: '16-core chiplet desktop CPU', spec: '7 nm core dies + 12 nm I/O die · DDR4' },
    { name: '64-core server CPU', spec: '5 nm · 8 core dies · DDR5 · PCIe 5.0' },
    { name: '96-core server CPU with 3D V-Cache', spec: 'extra L3 SRAM stacked on each core die' },
    { name: '128-core ARM AI host CPU', spec: 'LPDDR5X · NVLink-C2C to the GPU at 900 GB/s' },
    { name: '192-core 2 nm CPU', spec: 'gate-all-around transistors · backside power' },
  ] },
  robot: { name: 'Humanoid robot generation', effect: 'humanoid price', bonus: 0.4, tiers: [
    { name: 'Gen 1: teleoperated', spec: 'a person drives it remotely; records training data' },
    { name: 'Gen 2: walking & grasping', spec: 'learned balance from millions of simulated falls' },
    { name: 'Gen 3: vision-language-action model', spec: 'follows spoken instructions; one model sees, plans and moves' },
    { name: 'Gen 4: dexterous hands', spec: '22-joint hands with touch sensors' },
    { name: 'Gen 5: general-purpose worker', spec: 'learns a new factory task from a few demonstrations' },
  ] },
  fab: { name: 'Future transistor tech', effect: '8% faster every station', bonus: 0, tiers: [
    { name: 'FinFET', spec: 'gate wraps three sides of a fin (2011-2022)' },
    { name: 'Gate-all-around nanosheets', spec: 'gate on all four sides: less leakage (2 nm)' },
    { name: 'Backside power delivery', spec: 'power wires under the transistors free the top for signals' },
    { name: 'Stacked CFET', spec: 'n- and p-transistors stacked on each other: twice the density' },
    { name: '2D-material channels', spec: 'atom-thin MoS₂ channels for sub-1 nm nodes' },
  ] },
  model: { name: 'Frontier models', effect: 'GPU rent (sell model API) and +50% research speed', bonus: 0.2, tiers: [
    { name: 'Dense transformer, 7 B parameters', spec: 'trained on 1 trillion tokens' },
    { name: '70 B model', spec: '15 trillion tokens · FP8 training on Hopper' },
    { name: 'Mixture-of-experts, 600 B', spec: 'only ~5% of the weights run per token: cheaper inference' },
    { name: 'Reasoning model', spec: 'reinforcement learning teaches it to think before answering' },
    { name: 'Agents & world models', spec: 'plan multi-step work and drive your humanoids' },
  ] },
  // as in CPU vs GPU: the real quantum roadmap, then speculative FUTURE generations every two years
  quantum: { name: 'Quantum computing', effect: 'research speed and cloud rent (quantum cloud, GPU-run error correction)', bonus: 0.08, tiers: [
    { name: 'Quantum algorithms (Shor & Grover)', spec: 'theory: factoring and search far faster than any classical computer', year: 2017 },
    { name: 'Quantum cloud service', spec: 'superconducting transmon qubits rented over the internet (IBM Q, 2016)', year: 2017 },
    { name: 'Quantum advantage: 53-qubit chip', spec: 'a task in 200 s that a supercomputer needs years for (Google Sycamore, 2019)', year: 2019 },
    { name: '100+ qubit chips & cryo-CMOS control', spec: 'IBM Eagle 127 qubits; control electronics inside the fridge (2021)', year: 2021 },
    { name: 'Post-quantum cryptography in your chips', spec: 'NIST ML-KEM / ML-DSA standards that quantum computers cannot break (2024)', year: 2024 },
    { name: 'Error correction below threshold', spec: 'bigger codes make fewer errors at last (Google Willow, 105 qubits, Dec 2024)', year: 2024.9 },
    { name: 'Quantum-GPU link (NVQLink)', spec: 'GPUs decode quantum errors in real time next to the QPU (2025)', year: 2025.8 },
    { name: 'FUTURE: 200 logical qubits', spec: 'first fault-tolerant module (IBM Starling target, 2029)', year: 2029 },
    { name: 'FUTURE: 2,000 logical qubits', spec: 'useful chemistry and materials simulation (IBM Blue Jay target, 2033)', year: 2033 },
    { name: 'FUTURE: Quantum-AI hybrid supercomputers', spec: 'QPUs as accelerators beside GPU racks in one AI factory', year: 2035 },
    { name: 'FUTURE: Cryptographically relevant quantum computer', spec: '"Q-Day": RSA-2048 can be broken; post-quantum chips sell at a premium', year: 2037 },
    { name: 'FUTURE: Quantum internet', spec: 'entangled links between quantum computers across cities', year: 2040 },
    ...['Modular QPU interconnects', 'Better qubit materials', 'Faster error decoders', 'Denser cryo-CMOS control', 'Photonic qubit links',
      'Higher-rate error-correcting codes', 'Larger dilution refrigerators', 'AI-designed quantum circuits', 'Room-temperature control electronics', 'Quantum memory banks',
      'Million-qubit machines', 'Quantum-native AI models', 'Planet-scale quantum network', 'Topological qubits at scale', 'Quantum-accelerated materials discovery']
      .map((theme, i) => ({ name: `FUTURE: quantum generation ${i + 1}`, spec: `${theme} (est.): about twice the logical qubits of the last generation`, year: 2042 + 2 * i })),
  ] },
  future: { name: 'Future computing tech', effect: 'graphics card price and GPU rent', bonus: 0.12, tiers: [
    { name: 'Today: electrical copper links', spec: 'pluggable optical transceivers between racks', year: 2017 },
    { name: 'Co-packaged optics', spec: 'lasers inside the switch package: 3.5× less power per link (2025-26)', year: 2026 },
    { name: 'FUTURE: Glass substrates', spec: 'flatter, stiffer packages for bigger chiplet GPUs (Intel, ~2028)', year: 2028 },
    { name: 'FUTURE: 3D-stacked logic and memory', spec: 'compute dies bonded straight onto DRAM: memory wall falls', year: 2029 },
    { name: 'FUTURE: Optical I/O on every GPU', spec: 'light instead of copper chip-to-chip: whole data centre acts as one GPU', year: 2030 },
    { name: 'FUTURE: Neuromorphic accelerators', spec: 'spiking, brain-like chips run always-on AI at milliwatts', year: 2031 },
    { name: 'FUTURE: Photonic computing', spec: 'matrix maths done with light: AI inference at a fraction of the energy', year: 2033 },
    { name: 'FUTURE: Orbital data centres', spec: 'solar-powered GPU racks in space, cooled by radiation (est.)', year: 2035 },
    { name: 'FUTURE: Fusion-powered AI factories', spec: 'gigawatt sites with near-free power (est.)', year: 2040 },
    { name: 'FUTURE: Brain-computer interfaces', spec: 'models you think to, not type to (est.)', year: 2042 },
    { name: 'FUTURE: Molecular and DNA computing', spec: 'chemistry stores and processes data at atomic density (est.)', year: 2045 },
    { name: 'FUTURE: Room-temperature superconductors', spec: 'zero-loss wires and chips: power bills collapse (speculative)', year: 2050 },
    { name: 'FUTURE: Artificial superintelligence infrastructure', spec: 'self-designing chips and self-improving models (speculative)', year: 2055 },
  ] },
  mobile: { name: 'Mobile & edge chips', effect: 'phone chip, microcontroller and AR glasses price', bonus: 0.3, tiers: [
    { name: '10 nm phone chips (2017)', spec: '8 CPU cores · the first on-chip neural engines', year: 2017 },
    { name: '7 nm chip + NPU (2018)', spec: '5 TOPS neural engine · 5G modems follow in 2019', year: 2018.7 },
    { name: '5 nm phone chips (2020)', spec: '15 billion transistors · 11 TOPS NPU', year: 2020.8 },
    { name: '3 nm phone chips (2023)', spec: 'ray-traced mobile graphics · 35 TOPS', year: 2023 },
    { name: 'On-device AI models (2024)', spec: '7B-parameter language models run on the phone · 45+ TOPS', year: 2024.8 },
    { name: 'FUTURE: 2 nm gate-all-around', spec: 'nanosheet transistors: 30% less power at the same speed', year: 2026.5 },
    { name: 'FUTURE: 1.4 nm + backside power', spec: 'an always-on AI assistant under 1 watt', year: 2028.5 },
  ] },
  net: { name: 'Networking & photonics', effect: 'network switch price and GPU rent (big jobs need fast links)', bonus: 0.12, tiers: [
    { name: '100G Ethernet / InfiniBand (2017)', spec: '100 Gb/s per port', year: 2017 },
    { name: '200G InfiniBand (2019)', spec: '200 Gb/s per port, in-network reductions', year: 2019 },
    { name: '400G + NVLink switches (2022)', spec: '256 GPUs share memory over one switch fabric', year: 2022 },
    { name: '800G + Ultra Ethernet (2024)', spec: 'Ethernet built for AI clusters of 100,000 GPUs', year: 2024.5 },
    { name: '1.6T ports + co-packaged optics (2026)', spec: 'lasers inside the switch: 3.5x less power per link', year: 2026 },
    { name: 'FUTURE: 3.2T optical fabric', spec: 'a million GPUs in one cluster', year: 2028 },
    { name: 'FUTURE: all-optical data centre', spec: 'light from chip to chip: no electrical switching at all', year: 2030 },
  ] },
  auto: { name: 'Autonomous driving', effect: 'self-driving computer price', bonus: 0.3, tiers: [
    { name: 'Level 2 driver assist (2017)', spec: 'lane keeping + adaptive cruise · 30 TOPS', year: 2017 },
    { name: 'Hands-free highways (2019)', spec: 'Level 2+ · 250 TOPS car computer', year: 2019.5 },
    { name: 'Level 3: eyes off in traffic jams (2021)', spec: 'the car is liable while it drives', year: 2021.5 },
    { name: 'Driverless robotaxis (2023)', spec: 'Level 4 in whole cities · 1,000 TOPS', year: 2023 },
    { name: 'End-to-end neural driving (2025)', spec: 'one network from cameras to steering', year: 2025 },
    { name: 'FUTURE: Level 4 everywhere', spec: 'robotaxis on every highway and in rain and snow', year: 2027.5 },
    { name: 'FUTURE: Level 5, no steering wheel', spec: 'cars built with no driver controls at all', year: 2030 },
  ] },
  space: { name: 'Space technology', effect: 'rocket engine, booster, satellite and satellite internet price', bonus: 0.3, tiers: [
    { name: 'Expendable rockets (2017)', spec: 'every booster is thrown away after one flight', year: 2017 },
    { name: 'Booster landing and reuse (2018)', spec: 'first stages land and fly 10+ times', year: 2018 },
    { name: 'Mass-produced satellites (2020)', spec: 'a satellite a day off the production line', year: 2020 },
    { name: 'Laser links between satellites (2022)', spec: 'data hops across orbit at 100 Gb/s', year: 2022 },
    { name: 'Full-flow methane engines (2024)', spec: '230+ tonnes of thrust per engine', year: 2024 },
    { name: 'FUTURE: fully reusable heavy lift', spec: '100 t to orbit: cost per kg falls 10x', year: 2026.5 },
    { name: 'FUTURE: orbital data centres', spec: 'solar-powered GPU racks in orbit', year: 2029 },
  ] },
  bio: { name: 'Biotech & neurotech', effect: 'medicine, brain implant and bionic limb price', bonus: 0.3, tiers: [
    { name: 'High-throughput screening (2017)', spec: 'robots test a million compounds a week', year: 2017 },
    { name: 'AI protein structure prediction (2020)', spec: 'protein shapes in hours instead of years', year: 2020 },
    { name: 'mRNA platforms (2021)', spec: 'a new vaccine designed in days', year: 2021 },
    { name: 'AI-designed drugs in trials (2022)', spec: 'molecules invented by models reach patients', year: 2022 },
    { name: 'Thought-to-text implants (2024)', spec: '1,000+ electrodes: typing by thought', year: 2024 },
    { name: 'FUTURE: AI-designed drugs approved', spec: 'discovery to approval in half the time', year: 2026.5 },
    { name: 'FUTURE: high-bandwidth brain links', spec: 'restore movement, speech and sight', year: 2029 },
  ] },
  logistics: { name: 'E-commerce & logistics', effect: 'online orders (+15% each tier) and 10% cheaper shipping each tier', bonus: 0.15, tiers: [
    { name: 'Manual pick and pack (2017)', spec: 'people walk the aisles with a list', year: 2017 },
    { name: 'Shelf-moving robots (2018)', spec: 'shelves come to the packer', year: 2018 },
    { name: 'Same-day delivery (2020)', spec: 'warehouses next to every big city', year: 2020 },
    { name: 'AI demand forecasting (2022)', spec: 'stock waits in the right place before you order', year: 2022 },
    { name: 'Drone delivery (2024)', spec: 'small parcels flown to the door in 30 minutes', year: 2024 },
    { name: 'FUTURE: robot pickers and packers', spec: 'humanoids run the warehouse day and night', year: 2026.5 },
    { name: 'FUTURE: autonomous delivery fleets', spec: 'driverless vans and sidewalk robots', year: 2028.5 },
  ] },
  pack: { name: 'Advanced packaging', effect: 'GPU chip, graphics card and CPU price', bonus: 0.15, tiers: [
    { name: 'Flip-chip packages (2017)', spec: 'solder bumps across the whole die instead of edge wires', year: 2017 },
    { name: '2.5D silicon interposer (2018)', spec: 'GPU and HBM side by side on one silicon slab (CoWoS-S)', year: 2018 },
    { name: 'Chiplets (2019)', spec: 'several small dies in one package: better yield than one huge die', year: 2019.5 },
    { name: 'Large interposers (2022)', spec: '3x the reticle size: room for 8 HBM stacks', year: 2022 },
    { name: 'Two-die GPUs (2024)', spec: 'two reticle-size dies joined at 10 TB/s act as one GPU', year: 2024.2 },
    { name: 'FUTURE: hybrid bonding', spec: 'copper-to-copper die stacking, 10x the connection density', year: 2026.5 },
    { name: 'FUTURE: panel-level packaging', spec: 'square glass panels instead of round wafers: bigger, cheaper packages', year: 2028.5 },
  ] },
  mem: { name: 'DRAM memory', effect: 'memory chip and motherboard price', bonus: 0.2, tiers: [
    { name: 'DDR4 (2017)', spec: '3.2 GT/s per pin · 16 Gb chips', year: 2017 },
    { name: 'LPDDR5 (2020)', spec: '6.4 GT/s for phones and laptops', year: 2020 },
    { name: 'DDR5 (2021)', spec: '6.4 GT/s, on-die error correction, 2 channels per stick', year: 2021.8 },
    { name: 'LPDDR5X + 1-beta nm (2023)', spec: '8.5 GT/s · EUV used on DRAM', year: 2023 },
    { name: 'CAMM2 modules + MRDIMM (2024)', spec: 'thin modules and 8.8 GT/s server memory', year: 2024.5 },
    { name: 'FUTURE: DDR6', spec: '12+ GT/s per pin', year: 2027 },
    { name: 'FUTURE: 3D DRAM', spec: 'memory cells stacked vertically like flash', year: 2029.5 },
  ] },
  equip: { name: 'Chipmaking equipment', effect: 'chip tool and patterned wafer price', bonus: 0.2, tiers: [
    { name: 'DUV immersion multi-patterning (2017)', spec: 'the same layer exposed 2-4 times to print 7 nm', year: 2017 },
    { name: 'EUV in production (2019)', spec: '13.5 nm light: one exposure where DUV needed four', year: 2019 },
    { name: 'EUV pellicles and higher power (2021)', spec: 'dust shields and 250 W sources: more wafers an hour', year: 2021 },
    { name: 'Atomic layer etch (2022)', spec: 'remove material one atom layer at a time', year: 2022.5 },
    { name: 'High-NA EUV (2024)', spec: '8 nm resolution: fewer exposures at 2 nm and below', year: 2024 },
    { name: 'FUTURE: High-NA in volume', spec: 'every leading fab runs it: 1.4 nm and below', year: 2027 },
    { name: 'FUTURE: Hyper-NA EUV', spec: 'a third generation of EUV optics for 2030s nodes', year: 2030 },
  ] },
  eda: { name: 'Chip design software (EDA)', effect: 'design licence and photomask price', bonus: 0.2, tiers: [
    { name: 'Synthesis + place and route (2017)', spec: 'engineers steer the tools by hand', year: 2017 },
    { name: 'Cloud-scale verification (2019)', spec: 'thousands of servers simulate one chip overnight', year: 2019 },
    { name: 'AI place and route (2020)', spec: 'reinforcement learning finds better floorplans', year: 2020.5 },
    { name: 'Multi-die design tools (2022)', spec: 'design chiplets and packages together', year: 2022 },
    { name: 'AI assistants for chip design (2024)', spec: 'models write and check hardware code', year: 2024 },
    { name: 'FUTURE: AI agents design blocks', spec: 'a spec goes in, a verified block comes out', year: 2026.5 },
    { name: 'FUTURE: whole chips designed by AI', spec: 'months of engineering in days', year: 2029 },
  ] },
  cloud: { name: 'Cloud platform', effect: 'GPU rent (customers pay for the platform around the GPUs)', bonus: 0.1, tiers: [
    { name: 'Virtual machines (2017)', spec: 'rent a whole server by the hour', year: 2017 },
    { name: 'Containers and Kubernetes (2018)', spec: 'pack many jobs onto each server', year: 2018 },
    { name: 'Serverless functions (2019)', spec: 'pay per request, not per server', year: 2019.5 },
    { name: 'GPU cloud instances (2021)', spec: '8-GPU servers rented by the hour', year: 2021 },
    { name: 'AI inference platforms (2023)', spec: 'customers call a model, the cloud runs the GPUs', year: 2023 },
    { name: 'FUTURE: sovereign AI clouds', spec: 'every country builds its own AI cloud', year: 2026 },
    { name: 'FUTURE: edge-to-cloud AI fabric', spec: 'models run wherever is cheapest and closest', year: 2028.5 },
  ] },
  games: { name: 'Graphics & games tech', effect: 'video game and cloud gaming price', bonus: 0.25, tiers: [
    { name: 'Rasterised graphics (2017)', spec: 'lighting faked with tricks and baked maps', year: 2017 },
    { name: 'Real-time ray tracing (2018)', spec: 'RT cores trace light rays every frame', year: 2018.7 },
    { name: 'AI upscaling (2020)', spec: 'render small, let a network fill in the pixels', year: 2020 },
    { name: 'Path tracing (2023)', spec: 'every light bounce simulated in real time', year: 2023 },
    { name: 'AI frame generation (2025)', spec: 'networks draw 3 of every 4 frames', year: 2025 },
    { name: 'FUTURE: neural rendering', spec: 'networks draw textures, faces and materials', year: 2027 },
    { name: 'FUTURE: AI-generated worlds', spec: 'whole playable worlds generated on demand', year: 2029.5 },
  ] },
  security: { name: 'Cybersecurity', effect: 'cybersecurity subscription price', bonus: 0.3, tiers: [
    { name: 'Firewalls and antivirus (2017)', spec: 'guard the network edge', year: 2017 },
    { name: 'Endpoint detection (2018)', spec: 'watch every laptop and server for attacks', year: 2018 },
    { name: 'Zero trust (2020)', spec: 'never trust, always verify every request', year: 2020 },
    { name: 'AI threat detection (2022)', spec: 'models spot attacks people would miss', year: 2022 },
    { name: 'Post-quantum cryptography (2024)', spec: 'new standards that quantum computers cannot break', year: 2024.6 },
    { name: 'FUTURE: autonomous defence', spec: 'AI agents find and patch holes before attackers', year: 2026.5 },
    { name: 'FUTURE: confidential computing everywhere', spec: 'data stays encrypted even while being used', year: 2028.5 },
  ] },
  os: { name: 'Operating systems', effect: 'AI software, gaming PC and AR glasses price', bonus: 0.12, tiers: [
    { name: 'Desktop and server OS (2017)', spec: 'one OS per machine, updated twice a year', year: 2017 },
    { name: 'Linux runs the cloud (2018)', spec: 'nearly every cloud server runs open-source Linux', year: 2018 },
    { name: 'ARM laptops (2020)', spec: 'phone-class chips run full desktop systems', year: 2020.9 },
    { name: 'Spatial OS (2023)', spec: 'apps float in 3D space around you', year: 2023.5 },
    { name: 'AI built into the OS (2024)', spec: 'an assistant that sees the screen and acts', year: 2024.5 },
    { name: 'FUTURE: agent OS', spec: 'AI agents use your apps for you', year: 2026.5 },
    { name: 'FUTURE: one OS on every device', spec: 'phone, PC, glasses and car share one system', year: 2029 },
  ] },
  apps: { name: 'Apps & productivity software', effect: 'AI software licence and cloud gaming price', bonus: 0.15, tiers: [
    { name: 'Mobile app stores (2017)', spec: 'millions of apps, one tap to install', year: 2017 },
    { name: 'Web apps replace desktop software (2018)', spec: 'office suites run in the browser', year: 2018 },
    { name: 'Remote work tools (2020)', spec: 'video meetings and shared documents for everyone', year: 2020.2 },
    { name: 'AI chat assistants (2022)', spec: 'ask in plain words, get an answer', year: 2022.9 },
    { name: 'AI copilots in every app (2024)', spec: 'writing, coding and spreadsheets with AI help', year: 2024 },
    { name: 'FUTURE: AI agents do the work', spec: 'book, buy and file on your behalf', year: 2026 },
    { name: 'FUTURE: software that builds itself', spec: 'describe an app and it is made', year: 2028.5 },
  ] },
  data: { name: 'Databases & data platforms', effect: 'AI software price and GPU rent (data keeps GPUs busy)', bonus: 0.08, tiers: [
    { name: 'SQL databases (2017)', spec: 'tables queried on one server', year: 2017 },
    { name: 'Cloud data warehouses (2018)', spec: 'query petabytes without owning servers', year: 2018 },
    { name: 'Data lakehouses (2020)', spec: 'one store for files, tables and machine learning', year: 2020 },
    { name: 'Vector databases (2022)', spec: 'search by meaning for AI applications', year: 2022.5 },
    { name: 'GPU-accelerated analytics (2024)', spec: 'queries run 10x faster on GPUs', year: 2024 },
    { name: 'FUTURE: AI data agents', spec: 'ask your company data anything in plain words', year: 2026.5 },
    { name: 'FUTURE: self-tuning data platforms', spec: 'storage and indexes organise themselves', year: 2029 },
  ] },
  asic: { name: 'Custom chips (ASIC)', effect: 'network switch, self-driving computer and phone chip price', bonus: 0.15, tiers: [
    { name: 'FPGA prototypes (2017)', spec: 'custom logic without a full chip design', year: 2017 },
    { name: 'First AI accelerators (2018)', spec: 'chips built only for neural networks', year: 2018 },
    { name: 'Custom chips at every cloud (2021)', spec: 'cloud giants design their own CPUs and AI chips', year: 2021 },
    { name: 'Custom chiplets (2023)', spec: 'mix your own die with standard ones in one package', year: 2023 },
    { name: 'Inference ASICs at scale (2025)', spec: 'custom chips serve AI models cheaply', year: 2025 },
    { name: 'FUTURE: a chip per model', spec: 'hardware shaped around one AI model', year: 2027.5 },
    { name: 'FUTURE: reconfigurable AI silicon', spec: 'chips that rewire themselves for each job', year: 2030 },
  ] },
  devtools: { name: 'Developer tools', effect: 'design licence, video game and AI software price', bonus: 0.12, tiers: [
    { name: 'Compilers and IDEs (2017)', spec: 'code, compile and debug by hand', year: 2017 },
    { name: 'Cloud build and test (2018)', spec: 'every change built and tested automatically', year: 2018 },
    { name: 'GPU programming libraries (2020)', spec: 'ready-made maths for every GPU job', year: 2020 },
    { name: 'AI code completion (2021)', spec: 'the editor suggests whole lines', year: 2021.5 },
    { name: 'AI coding agents (2024)', spec: 'agents fix bugs and write features', year: 2024.5 },
    { name: 'FUTURE: autonomous software teams', spec: 'agents plan, build and test whole products', year: 2027 },
    { name: 'FUTURE: programming in plain words', spec: 'programs written by describing them', year: 2029.5 },
  ] },
  systems: { name: 'Systems & servers', effect: 'gaming PC, motherboard and humanoid robot price', bonus: 0.15, tiers: [
    { name: 'Standard servers and PCs (2017)', spec: 'one CPU board in a metal box', year: 2017 },
    { name: '8-GPU servers (2018)', spec: 'boards built around accelerators', year: 2018 },
    { name: 'Liquid-cooled racks (2021)', spec: 'cold plates on every chip: denser racks', year: 2021 },
    { name: 'Rack-scale systems (2024)', spec: '72 GPUs act as one machine', year: 2024 },
    { name: 'AI PCs (2024)', spec: 'every laptop gets a neural engine', year: 2024.5 },
    { name: 'FUTURE: megawatt racks', spec: 'power and cooling for a whole room in one rack', year: 2027 },
    { name: 'FUTURE: robots built from standard modules', spec: 'the same compute modules in servers and robots', year: 2029 },
  ] },
  energy: { name: 'Energy & power tech', effect: 'solar panel, battery pack and reactor price', bonus: 0.2, tiers: [
    { name: 'PERC solar cells + NMC batteries (2017)', spec: '21% efficient cells; nickel-rich car batteries', year: 2017 },
    { name: 'TOPCon solar cells (2019)', spec: '24% efficient cells from the same lines', year: 2019 },
    { name: 'Cell-to-pack LFP batteries (2020)', spec: 'cheaper, safer iron-phosphate cells packed without modules', year: 2020.5 },
    { name: 'Grid batteries at scale (2022)', spec: 'gigawatt-hour battery farms smooth solar power', year: 2022 },
    { name: 'Perovskite tandem cells (2024)', spec: 'a perovskite layer on silicon: 30%+ efficiency', year: 2024 },
    { name: 'FUTURE: solid-state batteries', spec: 'twice the energy, no fire risk', year: 2027 },
    { name: 'FUTURE: fusion pilot plants', spec: 'the first fusion power on the grid', year: 2030 },
  ] },
  phones: { name: 'Smartphones', effect: 'smartphone price', bonus: 0.25, tiers: [
    { name: 'Bezel-less OLED phones (2017)', spec: 'edge-to-edge screens and face unlock', year: 2017 },
    { name: 'Multi-camera phones (2019)', spec: 'wide, ultra-wide and zoom cameras with night mode', year: 2019 },
    { name: '5G phones (2020)', spec: 'gigabit mobile data', year: 2020 },
    { name: 'Foldable phones (2021)', spec: 'a tablet screen that folds into your pocket', year: 2021.5 },
    { name: 'On-device AI phones (2024)', spec: 'assistants and photo editing run on the phone chip', year: 2024 },
    { name: 'FUTURE: AI agent phones', spec: 'the phone acts for you across every app', year: 2026.5 },
    { name: 'FUTURE: phones with satellite 5G', spec: 'signal anywhere on Earth, straight from orbit', year: 2029 },
  ] },
  laptops: { name: 'Laptops & PCs', effect: 'AI laptop and gaming PC price', bonus: 0.2, tiers: [
    { name: 'Thin-and-light laptops (2017)', spec: 'all-day battery in under 1.3 kg', year: 2017 },
    { name: 'Gaming laptops with desktop GPUs (2018)', spec: 'full graphics chips in a laptop', year: 2018.5 },
    { name: 'ARM laptops (2020)', spec: 'phone-style chips: twice the battery life', year: 2020.9 },
    { name: 'High-refresh OLED laptops (2022)', spec: 'bright, fast screens', year: 2022 },
    { name: 'AI PCs with neural engines (2024)', spec: '40+ TOPS for local AI', year: 2024.5 },
    { name: 'FUTURE: laptops that run big models', spec: 'a 100-billion-parameter model offline', year: 2027 },
    { name: 'FUTURE: rollable-screen laptops', spec: 'the screen unrolls to twice the size', year: 2029.5 },
  ] },
  drones: { name: 'Drones', effect: 'drone price', bonus: 0.3, tiers: [
    { name: 'Folding camera drones (2017)', spec: 'pocket drones with stabilised 4K cameras', year: 2017 },
    { name: 'Obstacle avoidance (2018)', spec: 'sensors all round: drones dodge trees', year: 2018 },
    { name: 'Crop-spraying drones (2019)', spec: 'farms spray fields from the air', year: 2019.5 },
    { name: 'Delivery drones (2021)', spec: 'medicine and parcels by air', year: 2021 },
    { name: 'Autonomous docks (2023)', spec: 'drones launch, fly and recharge alone', year: 2023 },
    { name: 'FUTURE: drone swarms', spec: 'hundreds fly together as one', year: 2026 },
    { name: 'FUTURE: air taxis', spec: 'electric aircraft carry passengers across cities', year: 2028.5 },
  ] },
  servers: { name: 'AI servers & racks', effect: 'AI server rack price and GPU rent', bonus: 0.15, tiers: [
    { name: '8-GPU servers (2017)', spec: 'eight cards linked inside one box', year: 2017 },
    { name: 'NVLink switch systems (2018)', spec: '16 GPUs act as one', year: 2018 },
    { name: 'Liquid-cooled GPU servers (2021)', spec: 'cold plates replace fans', year: 2021 },
    { name: 'Rack-scale GPUs (2024)', spec: '72 GPUs in one rack share memory', year: 2024.2 },
    { name: '800 V DC power racks (2026)', spec: 'less copper, less loss', year: 2026 },
    { name: 'FUTURE: 600 kW racks', spec: '500+ GPUs per rack', year: 2027.5 },
    { name: 'FUTURE: optical rack fabrics', spec: 'light joins every chip in the data hall', year: 2029.5 },
  ] },
  batteries: { name: 'Batteries', effect: 'battery pack price and robotaxi rides', bonus: 0.25, tiers: [
    { name: 'NMC 622 cells (2017)', spec: 'less cobalt, more range', year: 2017 },
    { name: 'Large-format cylindrical cells (2020)', spec: 'bigger cells, simpler packs', year: 2020.5 },
    { name: 'Sodium-ion cells (2023)', spec: 'no lithium needed for cheap packs', year: 2023 },
    { name: 'Silicon anodes (2024)', spec: '20% more energy per cell', year: 2024 },
    { name: 'Megawatt-hour grid blocks (2025)', spec: 'battery farms the size of power stations', year: 2025 },
    { name: 'FUTURE: solid-state cells', spec: 'twice the energy, no fire risk', year: 2027.5 },
    { name: 'FUTURE: 10-minute charging', spec: 'a full car battery in a coffee break', year: 2029 },
  ] },
  nuclear: { name: 'Nuclear power', effect: 'reactor price', bonus: 0.25, tiers: [
    { name: 'Large light-water reactors (2017)', spec: 'gigawatt plants that take ten years', year: 2017 },
    { name: 'First approved small reactor design (2020)', spec: 'regulators approve a 50 MW module', year: 2020.6 },
    { name: 'Advanced fuel (TRISO) (2022)', spec: 'fuel pellets that cannot melt down', year: 2022 },
    { name: 'Tech companies sign nuclear deals (2024)', spec: 'AI data centres buy reactor power', year: 2024.8 },
    { name: 'First small reactors built (2026)', spec: 'factory modules arrive by truck', year: 2026 },
    { name: 'FUTURE: reactors beside data centres', spec: 'each AI campus gets its own plant', year: 2028.5 },
    { name: 'FUTURE: fusion on the grid', spec: 'the first commercial fusion power', year: 2031 },
  ] },
  robotaxi: { name: 'Robotaxis', effect: 'robotaxi ride price', bonus: 0.3, tiers: [
    { name: 'Safety drivers on board (2017)', spec: 'a person watches every driverless test', year: 2017 },
    { name: 'First paid driverless rides (2018)', spec: 'a small area of one city', year: 2018.9 },
    { name: 'Fully driverless service (2020)', spec: 'no one behind the wheel', year: 2020.8 },
    { name: 'Multi-city fleets (2023)', spec: 'robotaxis in several big cities', year: 2023 },
    { name: 'Highway robotaxis (2025)', spec: 'driverless rides to the airport', year: 2025 },
    { name: 'FUTURE: purpose-built robotaxis', spec: 'no steering wheel, sofa seating', year: 2026.5 },
    { name: 'FUTURE: robotaxis in every big city', spec: 'cheaper than owning a car', year: 2029 },
  ] },
  xr: { name: 'AR & VR', effect: 'AR glasses price', bonus: 0.25, tiers: [
    { name: 'Smartphone AR (2017)', spec: 'AR apps through the phone camera', year: 2017 },
    { name: 'Standalone VR headsets (2019)', spec: 'no PC or cables needed', year: 2019.4 },
    { name: 'Mixed-reality passthrough (2023)', spec: 'colour cameras blend the real and virtual', year: 2023 },
    { name: 'Spatial computers (2024)', spec: 'apps float around you, controlled by eyes and hands', year: 2024.1 },
    { name: 'AI display glasses (2025)', spec: 'a small screen in normal-looking glasses', year: 2025.7 },
    { name: 'FUTURE: all-day AR glasses', spec: 'full holographic AR in light glasses', year: 2027.5 },
    { name: 'FUTURE: AR contact lenses', spec: 'a display on your eye', year: 2030 },
  ] },
  iot: { name: 'Microcontrollers & IoT', effect: 'microcontroller and motherboard price', bonus: 0.25, tiers: [
    { name: 'Wi-Fi microcontrollers (2017)', spec: 'one-dollar chips put devices online', year: 2017 },
    { name: 'TinyML (2019)', spec: 'small neural networks run on microcontrollers', year: 2019.5 },
    { name: 'Matter smart-home standard (2022)', spec: 'every brand works together', year: 2022.8 },
    { name: 'RISC-V microcontrollers (2023)', spec: 'an open instruction set, no licence fees', year: 2023 },
    { name: 'NPU microcontrollers (2025)', spec: 'AI accelerators in tiny chips', year: 2025 },
    { name: 'FUTURE: battery-free sensors', spec: 'powered by light, heat or radio waves', year: 2027.5 },
    { name: 'FUTURE: a trillion connected devices', spec: 'sensors in everything', year: 2030 },
  ] },
  agents: { name: 'AI agents & copilots', effect: 'AI software and cybersecurity price', bonus: 0.2, tiers: [
    { name: 'Chatbots with scripts (2017)', spec: 'decision trees answer common questions', year: 2017 },
    { name: 'Code completion (2021)', spec: 'AI suggests the next lines of code', year: 2021.5 },
    { name: 'Chat assistants (2022)', spec: 'ask anything in plain words', year: 2022.9 },
    { name: 'Copilots in office apps (2023)', spec: 'AI drafts emails, slides and spreadsheets', year: 2023.8 },
    { name: 'Computer-use agents (2025)', spec: 'AI clicks and types in apps like a person', year: 2025 },
    { name: 'FUTURE: agent teams', spec: 'many agents split up a big job', year: 2026.8 },
    { name: 'FUTURE: AI employees', spec: 'agents that hold a whole job', year: 2029 },
  ] },
  streaming: { name: 'Cloud gaming & streaming', effect: 'cloud gaming price', bonus: 0.3, tiers: [
    { name: '1080p cloud gaming (2017)', spec: 'games played on a server, streamed as video', year: 2017 },
    { name: '4K cloud gaming (2019)', spec: 'console quality in a browser', year: 2019.9 },
    { name: 'Cloud gaming on phones (2020)', spec: 'big games on a small screen', year: 2020.8 },
    { name: 'RTX-class cloud servers (2022)', spec: 'ray tracing in the cloud', year: 2022.8 },
    { name: 'AI-upscaled streams (2024)', spec: 'sharper pictures from less bandwidth', year: 2024 },
    { name: 'FUTURE: edge servers in every city', spec: 'under 10 ms lag', year: 2026.5 },
    { name: 'FUTURE: AI-generated games streamed live', spec: 'new worlds made for each player', year: 2029.5 },
  ] },
};
export function resMult(g: Game, t: Track) { return 1 + g.res[t] * RESEARCH[t].bonus; }
/** Cost of a track's next tier: research points and cash, both tripling each tier. */
const growth = (n: number) => 3 ** Math.min(n, 8) * 1.6 ** Math.max(0, n - 8); // long future tracks grow more slowly after tier 8
export const resCost = (g: Game, t: Track) => ({ rp: Math.round(200 * growth(g.res[t])), cash: Math.round(50000 * growth(g.res[t]) * execResCost(g)) });
/** The year a research tier becomes possible (real launch years for GPUs; the others every 18 months). */
const GPU_YEARS = [2017, 2020.4, 2022.7, 2024, 2024.9, 2025.6, 2026.7];
export const resYear = (t: Track, tier: number) => RESEARCH[t].tiers[tier]?.year ?? (t === 'gpu' ? GPU_YEARS[tier] ?? 2027 : START + tier * 1.5);
const START = 2017;
export function buyResearch(g: Game, t: Track): boolean {
  const c = resCost(g, t);
  if (g.res[t] >= RESEARCH[t].tiers.length - 1 || year(g) < resYear(t, g.res[t] + 1) || g.rp < c.rp || g.cash < c.cash) return false;
  g.rp -= c.rp; g.cash -= c.cash; g.res[t]++; book(g, 'rnd', c.cash);
  for (const s of knowSegs()) if (SEG_TRACKS[s]?.includes(t)) addKnow(g, s, 10); // research builds your IP in the markets it feeds
  return true;
}
