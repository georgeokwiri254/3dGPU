// Executive decisions (as in CPU vs GPU): once a game month each executive drafts concrete decisions within their
// budget. Executives act on their own by default; one set to advise only sends them to HQ for you to approve or reject.
// CEO: stock portfolio. CTO: research, section upgrades and AI model training. CMO: prices, marketing level and brand campaigns.
import type { Game, Track, Key, Item, Up, Bw } from './game.ts';
import { TRACKS, RESEARCH, resCost, buyResearch, resYear, KEYS, unlocked, SELLABLE, buyUpgrade } from './game.ts';
import { SUBS, subMax, SUB_EFFECT, subCost, buySub, autoPlan, nextOpen, train, buyLicence, knowGap, licenceCost, bestRival, knowSegs, segSection, MODEL_SIZES, type ModelSize, saleMult, priceLevel, activeSegs, shares, MKT_LEVELS, SEG_NAME, type Role, type Seg } from './biz.ts';
import { ITEMS, STATIONS, rpNeed, LAB_KEEP, fmt, GPU_CHAIN, BW_KEYS, BACKWARD, UPGRADES, upAvailable, upCost } from './game.ts';
import { STOCKS, stockPx, portfolio, buyStock, sellStock, year, companyValue } from './finance.ts';
import { storePlan, applyStore, type StoreAct } from './shop.ts';

export type Power = 'advise' | 'act';
export const BUDGETS = [0.1, 0.25, 0.5];
export const CEO_BUDGETS = [0.1, 0.25, 0.45]; // the CEO can put up to 45% of cash + shares into stocks
export type Act = ['buy', string, number] | ['sell', string] | ['research', Track] | ['sub', Key, string] | ['price', Seg, number] | ['mkt', number] | ['brand', number] | ['train', ModelSize, boolean] | ['ip', Seg] | ['store', StoreAct] | ['labShare', number] | ['toDc', number] | ['upgrade', Up];
export interface Decision { role: Role; text: string; why: string; act: Act }
const month = (g: Game) => Math.floor(g.fin.day / 30);
const $ = (n: number) => `$${n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : Math.round(n)}`;
const segName = (s: Seg) => s === 'compute' || s === 'ai' ? SEG_NAME[s] : ITEMS[s].name;

/** How the CEO rates a stock: long-run growth, read more accurately by a CEO with strong strategy. */
function view(g: Game, sym: string) {
  const s = STOCKS.find(x => x.sym === sym)!, ceo = g.biz.execs.ceo, skill = ceo ? ceo.sk.strat / 100 : 0;
  let h = 7; for (const c of sym + Math.floor(month(g) / 3)) h = (h * 31 + c.charCodeAt(0)) % 1000; // the opinion holds for a quarter
  return s.cagr + (h / 1000 - 0.5) * 0.4 * (1 - skill);
}
export const ceoPicks = (g: Game) => STOCKS.map(s => ({ sym: s.sym, co: s.co, v: view(g, s.sym) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 4);
function bestPrice(g: Game, s: Seg) {
  const cur = priceLevel(g, s); let best = cur, top = -1;
  for (const p of [cur - 0.05, cur, cur + 0.05]) {
    if (p < 0.5 || p > 2) continue;
    g.biz.price[s] = p; const v = saleMult(g, s); if (v > top) { top = v; best = p; }
  }
  g.biz.price[s] = cur;
  return Math.round(best * 100) / 100;
}

/**
 * The CEO's price strategy for a market: revenue there is your share × your price, so try every price from ×0.50 to ×2.00
 * and take the most profitable one that keeps you the market leader. If no price makes you #1, take the most profitable one.
 */
export function ceoPrice(g: Game, s: Seg): { p: number; top: boolean; share: number } {
  const cur = priceLevel(g, s); let best = { p: cur, top: false, share: 0, v: -1 };
  for (let i = 0; i <= 30; i++) {
    const p = Math.round((0.5 + i * 0.05) * 100) / 100; g.biz.price[s] = p;
    const sh = shares(g, s), me = sh[0].share, top = sh.every((x, j) => !j || x.share < me), v = me * p;
    if ((top && !best.top) || (top === best.top && v > best.v)) best = { p, top, share: me, v };
  }
  g.biz.price[s] = cur;
  return best;
}

/** The decisions an executive wants this month, within their budget (a share of cash). */
export function plan(g: Game, r: Role): Decision[] {
  const e = g.biz.execs[r]; if (!e) return [];
  const budget = e.budget ?? 0.1, out: Decision[] = [];
  if (r === 'ceo') {
    const target = (g.cash + portfolio(g)) * Math.min(budget, 0.45), picks = ceoPicks(g);
    for (const s of STOCKS) { const st = g.fin.stocks[s.sym]; if (st?.sh && !st.mine && !picks.some(p => p.sym === s.sym)) out.push({ role: r, text: `Sell all ${s.co} (${s.sym}) shares, ${$(st.sh * st.px)}`, why: 'No longer among the best growth prospects.', act: ['sell', s.sym] }); }
    for (const p of picks) {
      if (g.fin.stocks[p.sym]?.mine) continue; // you bought it yourself: the CEO keeps out
      const have = (g.fin.stocks[p.sym]?.sh ?? 0) * stockPx(g, p.sym), want = target / picks.length;
      if (want > have * 1.05 && want - have > 100) out.push({ role: r, text: `Buy ${$(want - have)} of ${p.co} (${p.sym})`, why: `Expected growth about ${(p.v * 100).toFixed(0)}% a year.`, act: ['buy', p.sym, want - have] });
    }
    // online store: sell only the surplus, protect production, upgrade where demand outruns supply
    for (const d of storePlan(g, g.cash * budget)) out.push({ role: r, text: d.text, why: d.why, act: ['store', d.act] });
    // GPUs: the lab only needs enough to pay for upcoming research; everything else earns data centre rent
    if (g.dc + g.lab > 0) {
      const need = rpNeed(g), enough = g.rp >= need, share = enough ? 0.05 : 0.5;
      if (Math.abs((g.biz.labShare ?? -1) - share) > 0.001) out.push({ role: r, text: enough ? 'Send new GPUs to the data centre: the lab keeps only 5%' : 'Send half of new GPUs to the AI lab', why: enough ? `${fmt(g.rp)} research points banked covers the ${fmt(need)} the next two years of research cost.` : `Research needs ${fmt(need)} points over the next two years; only ${fmt(g.rp)} banked.`, act: ['labShare', share] });
      const move = enough ? Math.floor(g.lab - Math.max(LAB_KEEP, 0.05 * (g.dc + g.lab))) : 0;
      if (move > 0) out.push({ role: r, text: `Move ${fmt(move)} GPUs from the AI lab to the data centre`, why: `Research points are plenty (${fmt(g.rp)} banked, ${fmt(need)} needed): rented out they earn money. The lab keeps ${fmt(g.lab - move)} for training models.`, act: ['toDc', move] });
    }
    // pricing strategy: stay #1 in every market at the highest price that still keeps the lead
    for (const s of activeSegs(g)) {
      const c = ceoPrice(g, s), cur = priceLevel(g, s);
      if (Math.abs(c.p - cur) > 0.001) out.push({ role: r, text: `${c.p > cur ? 'Raise' : 'Cut'} the ${segName(s)} price to ×${c.p.toFixed(2)}`, why: c.top ? `Keeps us #1 with ${(c.share * 100).toFixed(0)}% of buyers at the most profitable price.` : `We cannot lead this market yet, so price for profit (${(c.share * 100).toFixed(0)}% of buyers): improve quality to take the lead.`, act: ['price', s, c.p] });
    }
  } else if (r === 'cto') {
    let left = g.cash * budget;
    // first keep every product the best on the market: license the leader's IP where we are behind, cheapest first
    const ips = knowSegs().filter(it => unlocked(g, segSection(it)) && knowGap(g, it) > 0).map(it => ({ it, c: licenceCost(g, it) })).sort((a, b) => a.c - b.c);
    for (const x of ips) if (x.c <= left) { left -= x.c; out.push({ role: r, text: `License ${bestRival(g, x.it)?.co}'s ${segName(x.it)} IP`, why: `Makes our ${segName(x.it)} the best on the market. Costs ${$(x.c)}.`, act: ['ip', x.it] }); }
    const res = TRACKS.filter(t => g.res[t] < RESEARCH[t].tiers.length - 1 && year(g) >= resYear(t, g.res[t] + 1)).sort((a, b) => resCost(g, a).cash - resCost(g, b).cash);
    for (const t of res) { const c = resCost(g, t); if (c.cash <= left && g.rp >= c.rp) { left -= c.cash; out.push({ role: r, text: `Research ${RESEARCH[t].tiers[g.res[t] + 1].name}`, why: `${RESEARCH[t].name}: boosts ${RESEARCH[t].effect}. Costs ${$(c.cash)} + ${Math.round(c.rp)} pts.`, act: ['research', t] }); } }
    // section systems: keep buying the cheapest next level anywhere until the budget runs out (several levels a month)
    const lv: Record<string, number> = {}, at = (k: Key, id: string) => lv[`${k}.${id}`] ?? g.biz.sub[`${k}.${id}`] ?? 0;
    const cost = (k: Key, id: string) => subCost(g, k, id) * 1.85 ** (at(k, id) - (g.biz.sub[`${k}.${id}`] ?? 0));
    const opts = KEYS.filter(k => unlocked(g, k)).flatMap(k => SUBS[k].map(s => ({ k, s })));
    for (let n = 0; n < 1500; n++) { // every section system level fits (41 sections x 3 systems x 10 levels)
      const x = opts.filter(o => at(o.k, o.s.id) < subMax(o.k, o.s.id)).map(o => ({ ...o, c: cost(o.k, o.s.id) })).sort((a, b) => a.c - b.c)[0];
      if (!x || x.c > left) break;
      left -= x.c; lv[`${x.k}.${x.s.id}`] = at(x.k, x.s.id) + 1;
      out.push({ role: r, text: `Upgrade ${STATIONS[x.k].name}: ${x.s.name} to Lv ${at(x.k, x.s.id)}`, why: `${SUB_EFFECT[x.s.kind]}. Costs ${$(x.c)}.`, act: ['sub', x.k, x.s.id] });
    }
    // grow the GPU supply chain (sections and extra scanners) and bring its inputs in-house (backward integration), cheapest level first
    const chain = ([...GPU_CHAIN, 'lithoN', 'assemblyN', ...BW_KEYS] as Up[]).filter(u => upAvailable(g, u) && g.up[u] < UPGRADES[u].max).sort((a, b) => upCost(g, a) - upCost(g, b));
    for (const u of chain) {
      const c = upCost(g, u); if (c > left) break;
      left -= c;
      const bw = u in BACKWARD, name = bw ? UPGRADES[u].name.replace('Backward: ', 'Bring in-house: ') : u === 'lithoN' ? 'Add a lithography scanner' : u === 'assemblyN' ? 'Add a card assembly line' : `Upgrade ${STATIONS[u as Key].name}`;
      out.push({ role: r, text: `${name} (Lv ${g.up[u] + 2})`, why: `${bw ? `+1× output at ${STATIONS[BACKWARD[u as Bw]].name}, −10% running cost` : 'Grows the GPU supply chain'}. Costs ${$(c)}.`, act: ['upgrade', u] });
    }
    const m = g.biz.training || g.biz.autoTrain === false ? '' : autoPlan(g), open = nextOpen(g);
    if (m in MODEL_SIZES) out.push({ role: r, text: `Train and release a ${MODEL_SIZES[m as ModelSize].name} (${open ? 'open weights' : 'closed API'})`, why: `Costs ${$(MODEL_SIZES[m as ModelSize].cost)}. ${open ? 'Open weights grow chip demand, brand and research.' : 'A closed API model earns money every second.'}`, act: ['train', m as ModelSize, open] });
  } else {
    if (!g.biz.execs.ceo) for (const s of activeSegs(g)) { const p = bestPrice(g, s), cur = priceLevel(g, s); if (p !== cur) out.push({ role: r, text: `${p > cur ? 'Raise' : 'Cut'} the ${segName(s)} price to ×${p.toFixed(2)}`, why: p > cur ? 'Buyers will still come: each sale earns more.' : 'Win more buyers from the rivals.', act: ['price', s, p] }); }
    const lvl = budget >= 0.5 ? 4 : budget >= 0.25 ? 3 : 2;
    if (g.biz.mkt < lvl) out.push({ role: r, text: `Set marketing to ${MKT_LEVELS[lvl].name} (${MKT_LEVELS[lvl].pct * 100}% of sales)`, why: 'A stronger brand wins buyers at the same price.', act: ['mkt', lvl] });
    const spend = g.cash * budget * 0.2;
    if (spend > 1000 && g.biz.brand < 95) out.push({ role: r, text: `Run a ${$(spend)} brand campaign`, why: `Brand ${g.biz.brand.toFixed(0)}/100 now.`, act: ['brand', spend] });
  }
  return out;
}

/** Carry out one decision. Returns false if it can no longer be done. */
export function apply(g: Game, d: Decision): boolean {
  const a = d.act;
  switch (a[0]) {
    case 'buy': return !buyStock(g, a[1], a[2]);
    case 'sell': return !sellStock(g, a[1]);
    case 'research': return buyResearch(g, a[1]);
    case 'sub': return buySub(g, a[1], a[2]);
    case 'price': g.biz.price[a[1]] = a[2]; return true;
    case 'mkt': g.biz.mkt = a[1]; return true;
    case 'train': return !train(g, a[1], a[2]);
    case 'ip': return !buyLicence(g, a[1]);
    case 'store': return applyStore(g, a[1]);
    case 'labShare': g.biz.labShare = a[1]; return true;
    case 'upgrade': return buyUpgrade(g, a[1]);
    case 'toDc': { const n = Math.min(a[1], g.lab); if (n <= 0) return false; g.lab -= n; g.dc += n; return true; }
    case 'brand': {
      if (g.cash < a[1]) return false;
      g.cash -= a[1]; g.biz.brand = Math.min(100, g.biz.brand + Math.min(8, 4 * a[1] / Math.max(1, companyValue(g) * 0.01)));
      return true;
    }
  }
}

/** Short advice line for Talent. */
export function advice(g: Game, r: Role): string {
  const p = plan(g, r);
  return p.length ? p.slice(0, 2).map(d => d.text).join('; ') + (p.length > 2 ? ` (+${p.length - 2} more in HQ)` : '') : 'Nothing to change this month.';
}

/** Once a game month: executives who may act carry out their plan; the others send it to HQ for approval. */
/** Give an executive power to act, or take it back. Acting now also carries out the decisions they were waiting on. */
export function setPower(g: Game, r: Role, p: 'advise' | 'act'): string[] {
  const e = g.biz.execs[r]; if (!e) return [];
  e.power = p; e.budget ??= 0.1;
  if (p !== 'act') return [];
  const mine = g.biz.proposals.filter(d => d.role === r);
  g.biz.proposals = g.biz.proposals.filter(d => d.role !== r);
  return mine.filter(d => apply(g, d)).map(d => `${r.toUpperCase()}: ${d.text}`);
}

export function execTick(g: Game): string[] {
  const m = month(g), b = g.biz, log: string[] = [];
  if (m === b.execMonth) return log;
  b.execMonth = m;
  b.proposals = [];
  for (const r of ['ceo', 'cto', 'cmo'] as Role[]) {
    const e = b.execs[r]; if (!e) continue;
    const ds = plan(g, r);
    if (e.power !== 'advise') {
      let subs = 0; const c0 = g.cash, secs = new Map<Key, Map<string, number>>(); // many system upgrades a month: one summary line instead of hundreds
      for (const d of ds) if (apply(g, d)) {
        const a = d.act; if (a[0] !== 'sub') { log.push(`${r.toUpperCase()}: ${d.text}`); continue; }
        subs++; const s = SUBS[a[1]].find(x => x.id === a[2])!; (secs.get(a[1]) ?? secs.set(a[1], new Map()).get(a[1])!).set(s.name, b.sub[`${a[1]}.${a[2]}`] ?? 0);
      }
      if (r === 'cto' && subs) b.ctoUps = { spent: c0 - g.cash, n: subs, secs: [...secs].map(([k, m]) => [STATIONS[k].name, [...m]]) };
      if (subs) log.push(`${r.toUpperCase()}: Upgraded ${subs} section system level${subs > 1 ? 's' : ''}`);
    }
    else b.proposals.push(...ds);
  }
  g.shop.asked = {}; g.shop.lost = {}; // the CEO reads the store's orders month by month
  return log;
}
