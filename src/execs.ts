// Executive powers (as in CPU vs GPU): each executive can only advise, or act on their own with a budget
// (a share of the company's cash). Once a game month: the CEO rebalances a stock portfolio, the CTO reinvests in
// research and section upgrades, the CMO reinvests in brand campaigns and tunes prices.
import type { Game, Track } from './game.ts';
import { TRACKS, RESEARCH, resCost, buyResearch, resYear, KEYS, unlocked } from './game.ts';
import { SUBS, subCost, buySub, saleMult, priceLevel, activeSegs as activeSegsOf, type Role, type Seg } from './biz.ts';
import { STOCKS, stockPx, portfolio, buyStock, year, companyValue } from './finance.ts';

export type Power = 'advise' | 'act';
export const BUDGETS = [0.1, 0.25, 0.5];
const month = (g: Game) => Math.floor(g.fin.day / 30);

/** How the CEO rates a stock: long-run growth, read more accurately by a CEO with strong strategy. */
function view(g: Game, sym: string) {
  const s = STOCKS.find(x => x.sym === sym)!, ceo = g.biz.execs.ceo, skill = ceo ? ceo.sk.strat / 100 : 0;
  let h = 7; for (const c of sym + month(g) / 3) h = (h * 31 + c.charCodeAt(0)) % 1000; // stable opinion for a quarter
  return s.cagr + (h / 1000 - 0.5) * 0.4 * (1 - skill);
}
export const ceoPicks = (g: Game) => STOCKS.map(s => ({ sym: s.sym, co: s.co, v: view(g, s.sym) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 4);

/** Cheapest research the company can buy now (points, cash and the calendar all allow it). */
function nextResearch(g: Game): Track | null {
  const ok = TRACKS.filter(t => g.res[t] < RESEARCH[t].tiers.length - 1 && year(g) >= resYear(t, g.res[t] + 1));
  return ok.sort((a, b) => resCost(g, a).cash - resCost(g, b).cash)[0] ?? null;
}
function cheapestSub(g: Game) {
  let best: { k: typeof KEYS[number]; id: string; c: number } | null = null;
  for (const k of KEYS) if (unlocked(g, k)) for (const s of SUBS[k]) {
    if ((g.biz.sub[`${k}.${s.id}`] ?? 0) >= 10) continue;
    const c = subCost(g, k, s.id); if (!best || c < best.c) best = { k, id: s.id, c };
  }
  return best;
}
/** The best price step for a market (the CMO tunes this). */
function bestPrice(g: Game, s: Seg) {
  const cur = priceLevel(g, s); let best = cur, top = -1;
  for (const p of [cur - 0.05, cur, cur + 0.05]) {
    if (p < 0.5 || p > 2) continue;
    g.biz.price[s] = p; const v = saleMult(g, s); if (v > top) { top = v; best = p; }
  }
  g.biz.price[s] = cur;
  return Math.round(best * 100) / 100;
}

/** What each executive recommends right now (shown in Talent). */
export function advice(g: Game, r: Role): string {
  if (r === 'ceo') { const p = ceoPicks(g); return p.length ? `Invest in ${p.map(x => `${x.co} (${x.sym})`).join(', ')}. Company worth $${(companyValue(g) / 1e6).toFixed(1)}M.` : 'Keep the cash for now.'; }
  if (r === 'cto') { const t = nextResearch(g); return t ? `Research ${RESEARCH[t].tiers[g.res[t] + 1].name} next (${RESEARCH[t].name}).` : 'Upgrade section systems: research is waiting for its year.'; }
  const segs = activeSegsOf(g).filter(s => bestPrice(g, s) !== priceLevel(g, s));
  return segs.length ? `Change prices in ${segs.length} market${segs.length > 1 ? 's' : ''} (${segs.slice(0, 3).join(', ')}) and keep marketing on.` : 'Prices are right; spend on brand campaigns.';
}

/** Once a game month, executives with power to act spend their budget. Returns a short log line per action. */
export function execTick(g: Game): string[] {
  const m = month(g), b = g.biz, log: string[] = [];
  if (m === b.execMonth) return log;
  b.execMonth = m;
  for (const r of ['ceo', 'cto', 'cmo'] as Role[]) {
    const e = b.execs[r];
    if (!e || e.power !== 'act') continue;
    const budget = e.budget ?? 0.1;
    if (r === 'ceo') { // rebalance: target = budget share of cash + portfolio, spread over the top picks
      const target = (g.cash + portfolio(g)) * budget, picks = ceoPicks(g);
      for (const s of STOCKS) { const st = g.fin.stocks[s.sym]; if (st?.sh && !picks.some(p => p.sym === s.sym)) { g.cash += st.sh * st.px; st.sh = 0; log.push(`CEO sold ${s.sym}`); } }
      for (const p of picks) {
        const have = (g.fin.stocks[p.sym]?.sh ?? 0) * stockPx(g, p.sym), want = target / picks.length;
        if (want > have * 1.05 && !buyStock(g, p.sym, want - have)) log.push(`CEO bought ${p.sym}`);
      }
    } else if (r === 'cto') { // reinvest in research first, then the cheapest section upgrades
      let left = g.cash * budget;
      for (let i = 0; i < 20; i++) {
        const t = nextResearch(g);
        if (t && resCost(g, t).cash <= left && buyResearch(g, t)) { left -= resCost(g, t).cash; log.push(`CTO researched ${RESEARCH[t].tiers[g.res[t]].name}`); continue; }
        const s = cheapestSub(g);
        if (s && s.c <= left && buySub(g, s.k, s.id)) { left -= s.c; log.push(`CTO upgraded ${SUBS[s.k].find(x => x.id === s.id)!.name}`); continue; }
        break;
      }
    } else { // CMO: tune every price, keep marketing on, and buy a brand campaign
      for (const s of activeSegsOf(g)) b.price[s] = bestPrice(g, s);
      b.mkt = Math.max(b.mkt, budget >= 0.5 ? 4 : budget >= 0.25 ? 3 : 2);
      const spend = g.cash * budget * 0.2;
      if (spend > 1000) { g.cash -= spend; b.brand = Math.min(100, b.brand + Math.min(8, 4 * spend / Math.max(1, companyValue(g) * 0.01))); log.push('CMO ran a brand campaign'); }
    }
  }
  return log;
}
