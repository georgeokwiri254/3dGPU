// Finance and time (pure rules): the calendar, bank loans, venture capital rounds, the IPO and your share price,
// and trading real chip/cloud stocks. 1 game day passes every (1 / speed) seconds; the game starts in January 2017.
import type { Game, Item } from './game.ts';

export const START_YEAR = 2017;
export const SPEEDS = [1, 2, 5, 10]; // game days per real second
export interface Fin {
  day: number; speed: number; debt: number; stake: number; round: number;
  ipo: { shares: number; px: number } | null;
  newCos?: Co[]; news?: string; // startups that listed during this game, and the latest one to announce
  stocks: Record<string, { px: number; sh: number; mine?: boolean }>; // mine: bought by the player, so the CEO leaves it alone
  buyPct?: number; // share of a company each Buy gets
  revPS: number; lastEarned: number; qStart: number; quarter: number;
  books: Books; stmts: { q: number; b: Books }[]; opPS: number; opAcc: number; plant: number;
  divRev: Partial<Record<Div, number>>; divAcc: Partial<Record<Div, number>>; divs: Partial<Record<Div, { sold: number; px: number }>>;
}
export const newFin = (): Fin => ({ day: 0, speed: 1, debt: 0, stake: 1, round: 0, ipo: null, stocks: {}, revPS: 0, lastEarned: 0, qStart: 0, quarter: 0, books: {}, stmts: [], opPS: 0, opAcc: 0, plant: 0, divRev: {}, divAcc: {}, divs: {} });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const year = (g: Game) => START_YEAR + g.fin.day / 365;
export const dateText = (g: Game) => `${MONTHS[Math.floor((g.fin.day % 365) / 365 * 12)]} ${Math.floor(year(g))}`;
export const quarterOf = (g: Game) => Math.floor(g.fin.day / 91.25);
export const quarterName = (q: number) => `Q${(q % 4) + 1} ${START_YEAR + Math.floor(q / 4)}`;

// ---------------------------------------------------------------- valuation
/** Company value: cash minus debt plus revenue valued like a growing chip company (~6 years of sales). */
/** Net worth: what you own (cash, shares in other companies, plant) minus debt, plus the business itself valued at 6 years of revenue. */
export const companyValue = (g: Game) => Math.max(1e5, g.cash + portfolio(g) + g.fin.plant - g.fin.debt + g.fin.revPS * 365 * 6);
export const yourWorth = (g: Game) => companyValue(g) * g.fin.stake;

// ---------------------------------------------------------------- loans
// prime-like borrowing rates by year (real rates moved like this: cheap in 2020-21, dear in 2023-24)
const RATES: [number, number][] = [[2017, 0.055], [2019, 0.06], [2020, 0.04], [2021, 0.035], [2022, 0.065], [2023, 0.085], [2024, 0.08], [2025, 0.075], [2026, 0.07]];
export const loanRate = (g: Game) => {
  const base = [...RATES].reverse().find(([y]) => year(g) >= y)![1];
  return base + (g.fin.debt / companyValue(g) > 0.3 ? 0.02 : 0); // riskier when you owe a lot
};
export const debtLimit = (g: Game) => companyValue(g) * 0.6;
export const LOAN_SHARES = [0.1, 0.25, 0.5];
export const loanOffer = (g: Game, i: number) => Math.max(0, Math.min(companyValue(g) * LOAN_SHARES[i], debtLimit(g) - g.fin.debt));
export function borrow(g: Game, i: number): string {
  const a = loanOffer(g, i);
  if (a < 1000) return 'The bank will not lend more: pay some debt back or grow the company first.';
  g.fin.debt += a; g.cash += a; book(g, 'debt', a);
  return '';
}
export function repay(g: Game): string {
  const a = Math.min(g.cash, g.fin.debt);
  if (a <= 0) return g.fin.debt ? 'No cash to repay with.' : 'You have no debt.';
  g.fin.debt -= a; g.cash -= a; book(g, 'debt', -a);
  return '';
}

// ---------------------------------------------------------------- venture capital
export const ROUNDS = [
  { name: 'Seed', lead: 'Y Combinator', min: 2e5, pct: 0.15 },
  { name: 'Series A', lead: 'Sequoia Capital', min: 2e6, pct: 0.2 },
  { name: 'Series B', lead: 'Andreessen Horowitz', min: 2e7, pct: 0.18 },
  { name: 'Series C', lead: 'SoftBank Vision Fund', min: 1.5e8, pct: 0.15 },
  { name: 'Pre-IPO', lead: 'Fidelity & T. Rowe Price', min: 6e8, pct: 0.1 },
];
/** Investors buy pct of the company after the money goes in (post-money). */
export const roundCash = (g: Game, r = ROUNDS[g.fin.round]) => r ? companyValue(g) * r.pct / (1 - r.pct) : 0;
export function raise(g: Game): string {
  const r = ROUNDS[g.fin.round];
  if (!r) return 'All private rounds are done: go public next.';
  if (g.fin.ipo) return 'You are already listed on the stock market.';
  if (companyValue(g) < r.min) return `${r.lead} invests once you are worth $${(r.min / 1e6).toFixed(1)}M.`;
  book(g, 'equity', roundCash(g, r)); g.cash += roundCash(g, r); g.fin.stake *= 1 - r.pct; g.fin.round++;
  return '';
}

// ---------------------------------------------------------------- IPO and your shares
export const IPO_MIN = 1e9;
export const IPO_PCTS = [0.1, 0.15, 0.25];
/** IPO pricing: below fair value the shares usually jump on day one; above it they can fall. */
export const IPO_PRICES = [{ name: 'Below value (first-day pop)', k: 0.85 }, { name: 'Fair value', k: 1 }, { name: 'Premium (risky)', k: 1.15 }];
export const IPO_FEE = 0.07; // the banks' underwriting fee
export const ipoCash = (g: Game, pct: number, k: number) => companyValue(g) * pct / (1 - pct) * k * (1 - IPO_FEE);
export const marketCap = (g: Game) => g.fin.ipo ? g.fin.ipo.px * g.fin.ipo.shares : 0;
export function goPublic(g: Game, pct = 0.15, k = 1): string {
  if (g.fin.ipo) return 'Already listed.';
  if (companyValue(g) < IPO_MIN) return 'Banks take you public once you are worth $1B.';
  const v = companyValue(g);
  book(g, 'equity', ipoCash(g, pct, k)); g.cash += ipoCash(g, pct, k); g.fin.stake *= 1 - pct;
  g.fin.ipo = { shares: 1e9, px: v / (1 - pct) / 1e9 * k }; // then it moves towards fair value
  return '';
}

// ---------------------------------------------------------------- the books (as in CPU vs GPU: income statement, balance sheet, cash flow)
export type Line = 'sales' | 'cloud' | 'ai' | 'cogs' | 'power' | 'marketing' | 'salaries' | 'rnd' | 'interest' | 'minority' | 'capex' | 'invest' | 'debt' | 'equity' | 'oneoff'; // oneoff: contracts, decisions and milestones
export type Books = Partial<Record<Line, number>>;
export const REVENUE: Line[] = ['sales', 'cloud', 'ai'], OPEX: Line[] = ['cogs', 'power', 'marketing', 'salaries', 'rnd'];
/** Record money in this quarter's books. Revenue and costs both count as positive amounts. */
export function book(g: Game, l: Line, v: number) {
  const f = g.fin; f.books[l] = (f.books[l] ?? 0) + v;
  if (REVENUE.includes(l)) f.opAcc += v; else if (OPEX.includes(l)) f.opAcc -= v;
  if (l === 'capex') f.plant += v;
}
const sum = (b: Books, ls: Line[]) => ls.reduce((a, l) => a + (b[l] ?? 0), 0);
export const revenueOf = (b: Books) => sum(b, REVENUE);
export const opIncome = (b: Books) => revenueOf(b) - sum(b, OPEX);
export const netIncome = (b: Books) => opIncome(b) - (b.interest ?? 0) - (b.minority ?? 0) + (b.oneoff ?? 0);

// ---------------------------------------------------------------- divisions: spin off and list them on their own
export type Div = 'gpu' | 'cpu' | 'mobile' | 'pc' | 'robots' | 'cloud' | 'ai' | 'quantum' | 'xr' | 'net' | 'soft' | 'mem' | 'eda' | 'space' | 'body' | 'secbio' | 'devices' | 'energy';
export const DIVS: Record<Div, { name: string; items: Item[]; zone: number }> = {
  gpu: { name: 'GPUs & graphics cards', items: ['mask', 'pwafer', 'chip', 'card'], zone: 0 },
  cloud: { name: 'Cloud (data centre)', items: [], zone: 4 },
  cpu: { name: 'CPU division', items: ['cpu'], zone: 5 },
  mobile: { name: 'Mobile & embedded chips', items: ['soc', 'mcu'], zone: 6 },
  pc: { name: 'Gaming PC factory', items: ['mobo', 'pc'], zone: 7 },
  robots: { name: 'Robotics division', items: ['humanoid'], zone: 8 },
  ai: { name: 'Frontier AI lab', items: [], zone: 9 },
  quantum: { name: 'Quantum computing', items: ['qpu'], zone: 10 },
  xr: { name: 'Future devices (AR)', items: ['glasses'], zone: 11 },
  net: { name: 'Networking & self-driving', items: ['switch', 'carai'], zone: 12 },
  soft: { name: 'Software & streaming', items: ['app', 'gamepass'], zone: 13 },
  mem: { name: 'Memory & chip tools', items: ['dram', 'tool'], zone: 14 },
  eda: { name: 'Design software & games', items: ['edalic', 'game'], zone: 15 },
  space: { name: 'Space (rockets & satellites)', items: ['engine', 'booster', 'sat', 'satnet'], zone: 16 },
  body: { name: 'Body augmentation', items: ['implant', 'bionic'], zone: 17 },
  secbio: { name: 'Cybersecurity & biotech', items: ['cyber', 'drug'], zone: 18 },
  devices: { name: 'Devices & AI servers', items: ['phone', 'laptop', 'drone', 'rack'], zone: 19 },
  energy: { name: 'Energy & robotaxis', items: ['solar', 'battery', 'smr', 'ride'], zone: 20 },
};
export const divOf = (it: Item): Div => (Object.keys(DIVS) as Div[]).find(d => DIVS[d].items.includes(it)) ?? 'gpu';
/** Share of a division's money that belongs to outside shareholders after its IPO. */
export const outside = (g: Game, d: Div) => g.fin.divs[d]?.sold ?? 0;
export const noteRevenue = (g: Game, d: Div, cash: number) => { g.fin.divAcc[d] = (g.fin.divAcc[d] ?? 0) + cash; };
export const divValue = (g: Game, d: Div) => (g.fin.divRev[d] ?? 0) * 365 * 5;
export const DIV_PCTS = [0.1, 0.25, 0.49];
export function listDivision(g: Game, d: Div, pct: number): string {
  if (g.zone < DIVS[d].zone) return 'Unlock that division first.';
  const v = divValue(g, d), sold = outside(g, d);
  if (v < 1e6) return 'It needs more sales first (worth at least $1M).';
  if (sold + pct > 0.49 + 1e-9) return 'You always keep at least 51% of a division.';
  g.cash += v * pct * 0.9 * (1 - IPO_FEE); book(g, 'equity', v * pct * 0.9 * (1 - IPO_FEE)); // priced 10% below value, minus the banks' fee
  g.fin.divs[d] = { sold: sold + pct, px: v / 1e8 };
  return '';
}
/** Buy the outside shareholders out at a 25% premium. */
export function takePrivate(g: Game, d: Div): string {
  const sold = outside(g, d); if (!sold) return 'It is not listed.';
  const c = divValue(g, d) * sold * 1.25;
  if (g.cash < c) return `Buying everyone out costs $${Math.round(c).toLocaleString('en-US')}.`;
  g.cash -= c; book(g, 'equity', -c); delete g.fin.divs[d];
  return '';
}
/** Sell 5% more of the company to the market for cash. */
export function secondary(g: Game): string {
  if (!g.fin.ipo) return 'List on the stock market first.';
  if (g.fin.stake < 0.2) return 'Selling more would cost you control of the company.';
  book(g, 'equity', marketCap(g) * 0.05); g.cash += marketCap(g) * 0.05; g.fin.stake *= 0.95;
  return '';
}
/** Buy back 2% of the company: your stake goes up. */
export function buyback(g: Game): string {
  if (!g.fin.ipo) return 'List on the stock market first.';
  const c = marketCap(g) * 0.02;
  if (g.cash < c) return `A buyback of 2% costs $${Math.round(c).toLocaleString('en-US')}.`;
  g.cash -= c; book(g, 'equity', -c); g.fin.stake = Math.min(1, g.fin.stake / 0.98);
  return '';
}

// ---------------------------------------------------------------- stock market: real companies (2017 prices, split-adjusted)
// pe = price / earnings and cap = market value ($B), both about their January 2017 levels
export type Co = { sym: string; co: string; px: number; cagr: number; pe: number; cap: number; born?: number }; // born: game day it listed
export const STOCKS: Co[] = [
  { sym: 'NVDA', co: 'NVIDIA', px: 4, cagr: 0.6, pe: 55, cap: 57 }, { sym: 'AMD', co: 'AMD', px: 11, cagr: 0.3, pe: 120, cap: 11 }, { sym: 'INTC', co: 'Intel', px: 36, cagr: -0.05, pe: 16, cap: 170 },
  { sym: 'TSM', co: 'TSMC', px: 30, cagr: 0.25, pe: 15, cap: 150 }, { sym: 'ASML', co: 'ASML', px: 130, cagr: 0.2, pe: 28, cap: 50 }, { sym: 'AAPL', co: 'Apple', px: 29, cagr: 0.2, pe: 14, cap: 620 },
  { sym: 'MSFT', co: 'Microsoft', px: 63, cagr: 0.22, pe: 30, cap: 490 }, { sym: 'GOOGL', co: 'Google', px: 40, cagr: 0.2, pe: 29, cap: 560 }, { sym: 'AMZN', co: 'Amazon', px: 40, cagr: 0.18, pe: 170, cap: 380 },
  { sym: 'META', co: 'Meta', px: 120, cagr: 0.25, pe: 35, cap: 350 }, { sym: 'QCOM', co: 'Qualcomm', px: 65, cagr: 0.1, pe: 17, cap: 95 }, { sym: 'MU', co: 'Micron', px: 22, cagr: 0.18, pe: 25, cap: 25 },
];
const REAL = STOCKS.length;
/** Put this game's startups on the market list (after a load or a new game). */
export const syncCos = (g: Game) => { STOCKS.splice(REAL, Infinity, ...(g.fin.newCos ?? [])); };
const PRE = ['Neura', 'Quanta', 'Photon', 'Lumen', 'Vecta', 'Axion', 'Cobalt', 'Helix', 'Nimbus', 'Tensor', 'Strata', 'Vertex', 'Aether', 'Kairo', 'Synth', 'Orbit'];
const SUF = ['Labs', 'Systems', 'AI', 'Semi', 'Robotics', 'Compute', 'Networks', 'Dynamics'];
/** A new startup lists: small, cheap and unpredictable (some boom, some sink). Null when the name is taken. */
export function spawnCo(g: Game, rand: () => number): Co | null {
  const p = PRE[Math.floor(rand() * PRE.length)], sym = p.slice(0, 4).toUpperCase();
  if (STOCKS.some(s => s.sym === sym)) return null;
  const c: Co = { sym, co: `${p} ${SUF[Math.floor(rand() * SUF.length)]}`, px: Math.round(5 + rand() * 35), cagr: -0.2 + rand(), pe: Math.round(30 + rand() * 170), cap: +(0.5 + rand() * 5).toFixed(1), born: g.fin.day };
  (g.fin.newCos ??= []).push(c); STOCKS.push(c); g.fin.news = c.co;
  return c;
}
export const stockPx = (g: Game, sym: string) => g.fin.stocks[sym]?.px ?? STOCKS.find(s => s.sym === sym)!.px;
/** Market value now: the 2017 value moved with the share price. */
export const stockCap = (g: Game, sym: string) => { const s = STOCKS.find(x => x.sym === sym)!; return s.cap * 1e9 * stockPx(g, sym) / s.px; };
/** Profit growth since 2017: the stock's real rate to 2025, then 4% a year up to 2x (big companies cannot outgrow the world economy). Prices follow this trend. */
const trend = (s: Co, days: number) => { const y = (days - (s.born ?? 0)) / 365; return (1 + s.cagr) ** Math.min(y, 9) * Math.min(2, 1.04 ** Math.max(0, y - 9)); };
/** P/E now: the 2017 ratio moved by how far the price is above or below its profit trend. */
export const stockPE = (g: Game, sym: string) => { const s = STOCKS.find(x => x.sym === sym)!; return s.pe * stockPx(g, sym) / s.px / trend(s, g.fin.day); };
export const portfolio = (g: Game) => STOCKS.reduce((a, s) => a + (g.fin.stocks[s.sym]?.sh ?? 0) * stockPx(g, s.sym), 0);
/** Shares a company has: its 2017 value at the 2017 price (fixed, so your % does not move with the price). */
export const sharesOut = (sym: string) => { const s = STOCKS.find(x => x.sym === sym)!; return s.cap * 1e9 / s.px; };
export function buyStock(g: Game, sym: string, cash: number): string {
  const px = stockPx(g, sym), sh = Math.floor(Math.min(cash / px, g.cash / px, sharesOut(sym) - (g.fin.stocks[sym]?.sh ?? 0)));
  if (sh < 1) return (g.fin.stocks[sym]?.sh ?? 0) >= sharesOut(sym) - 1 ? 'You already own all of it.' : 'Not enough cash for one share.';
  const st = g.fin.stocks[sym] ??= { px, sh: 0 };
  st.sh += sh; g.cash -= sh * px; book(g, 'invest', sh * px);
  return '';
}
/** Your share of a company (0 to 1). */
export const ownPct = (g: Game, sym: string) => (g.fin.stocks[sym]?.sh ?? 0) * stockPx(g, sym) / stockCap(g, sym);
export const BUY_PCTS = [0.01, 0.05, 0.1, 0.25, 0.51, 1];
/** The player's Buy: the chosen share of the company (as far as cash goes, never past 100%). The CEO never sells or adds to it. */
export function buyPct(g: Game, sym: string): string {
  const left = 1 - ownPct(g, sym);
  if (left < 1e-6) return 'You already own all of it.';
  const e = buyStock(g, sym, Math.min(g.fin.buyPct ?? 0.01, left) * stockCap(g, sym));
  if (!e) g.fin.stocks[sym].mine = true;
  return e;
}
export function sellStock(g: Game, sym: string): string {
  const st = g.fin.stocks[sym];
  if (!st?.sh) return 'You hold no shares.';
  g.cash += st.sh * st.px; book(g, 'invest', -st.sh * st.px); st.sh = 0; st.mine = false;
  return '';
}

// ---------------------------------------------------------------- daily tick
const gauss = (rand: () => number) => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
/** Advance the calendar; charge interest; move share prices. Returns the quarter that just ended (for a report), or -1. */
export function finTick(g: Game, dt: number, rand: () => number): number {
  const f = g.fin, days = dt * SPEEDS[f.speed];
  f.day += days;
  syncCos(g);
  if (rand() < days / 180) spawnCo(g, rand); // about two new listings a year
  for (const [sym, st] of Object.entries(f.stocks)) { const over = st.sh - sharesOut(sym); if (over > 0) { g.cash += over * st.px; book(g, 'invest', -over * st.px); st.sh -= over; } } // old saves held more than the whole company: sell the excess
  // revenue rate (smoothed) for the valuation
  const rate = dt > 0 ? (g.earned - f.lastEarned) / dt : 0;
  f.lastEarned = g.earned;
  f.revPS += (rate - f.revPS) * Math.min(1, dt / 30);
  f.opPS += ((dt > 0 ? f.opAcc / dt : 0) - f.opPS) * Math.min(1, dt / 30); f.opAcc = 0;
  f.plant *= 1 - 0.1 / 365 * days; // plant and equipment depreciate about 10% a year
  for (const d of Object.keys(DIVS) as Div[]) { // revenue rate per division, for its value
    const r = dt > 0 ? (f.divAcc[d] ?? 0) / dt : 0;
    f.divRev[d] = (f.divRev[d] ?? 0) + (r - (f.divRev[d] ?? 0)) * Math.min(1, dt / 30); f.divAcc[d] = 0;
    const L = f.divs[d]; if (L) L.px = Math.max(0.01, L.px + (divValue(g, d) / 1e8 - L.px) * Math.min(1, 0.05 * days) + L.px * 0.02 * Math.sqrt(days) * gauss(rand));
  }
  // interest on debt: paid from cash, or added to the debt when cash runs out
  if (f.debt > 0) {
    const due = f.debt * loanRate(g) / 365 * days, paid = Math.min(g.cash, due);
    g.cash -= paid; f.debt += due - paid; book(g, 'interest', due);
  }
  for (const s of STOCKS) {
    const st = f.stocks[s.sym] ??= { px: s.px, sh: 0 };
    const fair = s.px * trend(s, f.day), grow = (f.day - (s.born ?? 0)) / 365 < 9 ? s.cagr : 0; // daily swings, pulled back toward the profit trend
    st.px = Math.max(0.5, st.px * Math.exp(Math.log(1 + grow) / 365 * days + Math.log(fair / st.px) * Math.min(1, days / 365) + 0.025 * Math.sqrt(days) * gauss(rand)));
    st.px = Math.min(fair * 3, Math.max(fair / 3, st.px)); // never more than 3x off its trend (also fixes runaway prices in older saves)
  }
  if (f.ipo) { // your share price follows the company's value, with daily noise
    const target = companyValue(g) / f.ipo.shares;
    f.ipo.px = Math.max(0.01, f.ipo.px + (target - f.ipo.px) * Math.min(1, 0.05 * days) + f.ipo.px * 0.02 * Math.sqrt(days) * gauss(rand));
  }
  const q = quarterOf(g);
  if (q !== f.quarter) { const ended = f.quarter; f.quarter = q; f.stmts = [{ q: ended, b: f.books }, ...f.stmts].slice(0, 4); f.books = {}; return ended; }
  return -1;
}
