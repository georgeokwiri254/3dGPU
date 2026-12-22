// Online store: sell finished products straight to customers. Orders pull stock from the section that makes the item,
// at a direct-to-consumer premium (no retailer cut), minus shipping for physical goods. No hauling to the dock needed.
import { ITEMS, STATIONS, KEYS, UPGRADES, unlocked, price, sellItem, fmt, consumers, inCap, outCap, upCost, buyUpgrade, whCap, whStock, resMult, type Game, type Item, type Key } from './game.ts';
import { book } from './finance.ts';
import { SUBS, SUB_MAX, subCost, buySub, subLvl, shares, evMul, marketGrowth, MARKET } from './biz.ts';
import { fxMul } from './missions.ts';

type Per = Partial<Record<Item, number>>;
/** reserve: stock the store leaves for your own production (set by the CEO); asked/lost: orders this month and those that found no stock. */
export interface Shop { lvl: number; ads: number; list: Partial<Record<Item, boolean>>; acc: Per; sold: number; rev: number; revPS: number; reserve: Per; asked: Per; lost: Per; mark: Per }
export const newShop = (): Shop => ({ lvl: 0, ads: 0, list: {}, acc: {}, sold: 0, rev: 0, revPS: 0, reserve: {}, asked: {}, lost: {}, mark: {} });

export const ONLINE: Item[] = ['pc', 'card', 'cpu', 'mobo', 'glasses', 'phone', 'laptop', 'drone', 'game', 'gamepass', 'app'];
const DIGITAL: Item[] = ['game', 'gamepass', 'app'];
export const MARKUP = 1.25, SHIPPING = 0.1, MAX_LVL = 8;
const LEVELS = ['Closed', 'Basic web shop', 'Own domain + checkout', 'Mobile app', 'Same-day delivery', 'Regional warehouses', 'Global marketplace', 'Subscription & bundles', 'Superstore'];
export const siteCost = (s: Shop) => Math.round(150_000 * 3 ** s.lvl);
export const adsCost = (s: Shop) => Math.round(200_000 * 2.5 ** s.ads);
/** Orders a second for one listed product from the shop's own regulars, whatever the market: keeps a small store busy. */
export const ordersPS = (s: Shop) => s.lvl ? 0.2 * s.lvl ** 1.3 * (1 + 0.5 * s.ads) : 0;
/** Online price over the dock price for one product (the CEO raises it when demand outruns supply), and its orders a second: dearer means fewer buyers. */
export const markOf = (s: Shop, it: Item) => s.mark[it] ?? MARKUP;
export const itemRate = (g: Game, it: Item) => Math.max(ordersPS(g.shop), onlineDemand(g, it) / Math.max(1, price(g, it))) * (MARKUP / markOf(g.shop, it)) ** 3
  * resMult(g, 'logistics') * (1 + 0.05 * (subLvl(g, 'warehouse', 'speed') + subLvl(g, 'warehouse', 'yield'))); // warehouse robots and software speed up orders
/** Part of each world market the store can reach: a quarter of all sales happen online, and a small store with no ads sees almost none of it. */
export const storeReach = (s: Shop) => 0.25 * (s.lvl / MAX_LVL) ** 3 * (1 + s.ads) / (1 + MAX_LVL);
/** Money a second that online shoppers want to spend on your product: the real market x the store's reach x your share (quality, brand, price, marketing). */
export const onlineDemand = (g: Game, it: Item) => MARKET[it]!.b * 1e9 * marketGrowth(g, it) / 365 * storeReach(g.shop) * shares(g, it)[0].share * evMul(g, it) * fxMul(g, 'sales');
/** Stock left for your own production: the CEO sets it; without one, half the bin of anything your other sections use. */
const reserveOf = (g: Game, it: Item, k: Key) => g.shop.reserve[it] ?? (consumers(g, it).length ? Math.round(outCap(g, k) / 2) : 0);
export const maker = (it: Item): Key | undefined => KEYS.find(k => STATIONS[k].makes === it);
/** What one online sale brings in before marketing and minority shares. */
export const onlinePrice = (g: Game, it: Item) => price(g, it) * (markOf(g.shop, it) - (DIGITAL.includes(it) ? 0 : SHIPPING));

export function shopTick(g: Game, dt: number) {
  const s = g.shop;
  let cash = 0;
  if (s.lvl) for (const it of ONLINE) {
    const k = maker(it);
    if (!s.list[it] || !k || !unlocked(g, k)) continue;
    // stock above the production reserve comes first, then the warehouse
    const spare = Math.max(0, Math.floor(g.st[k].out - reserveOf(g, it, k))), wh = g.st.warehouse.inbox[it] ?? 0;
    const want = (s.acc[it] ?? 0) + itemRate(g, it) * dt, n = Math.min(Math.floor(want), spare + wh);
    s.asked[it] = (s.asked[it] ?? 0) + Math.floor(want); s.lost[it] = (s.lost[it] ?? 0) + Math.floor(want) - n;
    s.acc[it] = n < Math.floor(want) ? want % 1 : want - n; // orders that find no stock go elsewhere
    g.st[k].out -= Math.min(n, spare);
    if (n > spare) g.st.warehouse.inbox[it] = wh - (n - spare);
    if (n) {
      const ship = DIGITAL.includes(it) ? 0 : n * price(g, it) * SHIPPING * 0.88 ** subLvl(g, 'warehouse', 'cost') * 0.9 ** g.res.logistics; // automated packing ships cheaper
      const c = sellItem(g, it, markOf(s, it) * n) - ship;
      g.cash -= ship; g.earned -= ship; book(g, 'cogs', ship);
      cash += c; s.sold += n; s.rev += c;
    }
  }
  s.revPS += (cash / Math.max(dt, 1e-6) - s.revPS) * Math.min(1, dt / 5); // ~5 s average
}

export type StoreAct = ['list', Item, boolean, number] | ['up', Key] | ['sub', Key, string] | ['price', Item, number] | ['site'] | ['ads'];
/** The section really holding a product back: if it sits idle for lack of an input that is itself scarce, look upstream. */
function bottleneck(g: Game, k: Key, depth = 0): Key {
  for (const [inp, n] of Object.entries(STATIONS[k].needs)) {
    const m = maker(inp as Item);
    if ((g.st[k].inbox[inp as Item] ?? 0) < n! && m && m !== k && unlocked(g, m) && depth < 4 && g.st[m].out < n! * 2) return bottleneck(g, m, depth + 1);
  }
  return k;
}
/** The cheapest way to make a section produce more: its level, or once that is maxed, its speed and yield sub-upgrades. */
function moreOutput(g: Game, k: Key, left: number): { act: StoreAct; cost: number; name: string } | null {
  if (g.up[k] < UPGRADES[k].max) return upCost(g, k) <= left ? { act: ['up', k], cost: upCost(g, k), name: `${STATIONS[k].name} to Lv ${g.up[k] + 2}` } : null;
  const sub = SUBS[k].filter(x => (x.kind === 'speed' || x.kind === 'yield') && (g.biz.sub[`${k}.${x.id}`] ?? 0) < SUB_MAX).sort((a, b) => subCost(g, k, a.id) - subCost(g, k, b.id))[0];
  return sub && subCost(g, k, sub.id) <= left ? { act: ['sub', k, sub.id], cost: subCost(g, k, sub.id), name: `${sub.name} at ${STATIONS[k].name}` } : null;
}
/**
 * The CEO's store plan for the month: keep enough of each product for your own production lines (the reserve), sell only
 * the surplus online, stop online sales where production needs it all, upgrade the making section when online orders
 * go unfilled (so it makes a surplus), and grow the store when stock piles up unsold. `left` is the cash they may spend.
 */
export function storePlan(g: Game, left: number): { text: string; why: string; act: StoreAct }[] {
  const s = g.shop, out: { text: string; why: string; act: StoreAct }[] = [];
  if (!s.lvl) return out;
  let piling = '';
  for (const it of ONLINE) {
    const k = maker(it);
    if (!k || !unlocked(g, k)) continue;
    const cap = outCap(g, k), name = ITEMS[it].name, users = consumers(g, it).filter(c => c !== 'warehouse'); // the warehouse is store stock, not production
    // makers downstream need their input bins filled; the data centre and AI lab take a steady flow of cards
    const need = users.reduce((a, c) => a + (STATIONS[c].makes ? Math.max(0, inCap(g, c) - (g.st[c].inbox[it] ?? 0)) : cap * 0.3), 0);
    const reserve = Math.min(Math.round(need), Math.round(cap * 0.9)), list = reserve < cap * 0.8;
    if (list !== !!s.list[it] || (list && Math.abs(reserve - (s.reserve[it] ?? 0)) >= 2)) out.push({
      text: !list ? `Stop selling ${name} online` : s.list[it] ? `Keep ${reserve} ${name} for production, sell the rest online` : `Sell ${name} online${reserve ? `, keeping ${reserve} for production` : ''}`,
      why: !list ? `${users.map(c => STATIONS[c].name).join(' and ')} need${users.length > 1 ? '' : 's'} all of it to keep producing.` : reserve ? `${users.map(c => STATIONS[c].name).join(' and ')} come${users.length > 1 ? '' : 's'} first; only the surplus goes online.` : 'Nothing of ours uses it: every unit can be sold.',
      act: ['list', it, list, reserve] });
    const asked = s.asked[it] ?? 0, lost = s.lost[it] ?? 0;
    const m = markOf(s, it);
    if (s.list[it] && asked >= 5 && lost / asked > 0.25) { // demand outruns supply: make more, or else charge more
      const b = bottleneck(g, k), fix = moreOutput(g, b, left), pct = Math.round(lost / asked * 100);
      if (fix) { left -= fix.cost; out.push({ text: `Upgrade ${fix.name}`, why: `${pct}% of online ${name} orders found no stock${b !== k ? `: ${STATIONS[k].name} waits on ${STATIONS[b].name}` : ''}. More output gives a surplus to sell. Costs $${fmt(fix.cost)}.`, act: fix.act }); }
      else if (m < 1.8) out.push({ text: `Raise the online ${name} price to ×${Math.min(1.8, m + 0.1).toFixed(2)}`, why: `${pct}% of orders found no stock and ${STATIONS[b].name} cannot be upgraded further right now: a higher price earns more from what we make.`, act: ['price', it, Math.round(Math.min(1.8, m + 0.1) * 100) / 100] });
    }
    else if (s.list[it] && (g.st[k].out >= cap * 0.9 || (g.st.warehouse.inbox[it] ?? 0) >= 10) && !lost) { // piling up at the line or in the warehouse
      if (m > MARKUP + 0.001) out.push({ text: `Cut the online ${name} price to ×${Math.max(MARKUP, m - 0.1).toFixed(2)}`, why: 'Stock is piling up: a lower price brings back buyers.', act: ['price', it, Math.round(Math.max(MARKUP, m - 0.1) * 100) / 100] });
      else piling ||= name;
    }
  }
  if (unlocked(g, 'warehouse') && whStock(g) >= whCap(g) * 0.9 && g.up.warehouse < UPGRADES.warehouse.max && upCost(g, 'warehouse') <= left) {
    left -= upCost(g, 'warehouse');
    out.push({ text: `Add warehouse racking (${whCap(g) + 200} slots)`, why: `The warehouse is ${Math.round(whStock(g) / whCap(g) * 100)}% full: surplus would go to the dock at a lower price. Costs $${fmt(upCost(g, 'warehouse'))}.`, act: ['up', 'warehouse'] });
  }
  if (piling && s.lvl < MAX_LVL && siteCost(s) <= left) out.push({ text: `Upgrade the online store to ${LEVELS[s.lvl + 1]}`, why: `${piling} is piling up unsold: a bigger store takes more orders. Costs $${fmt(siteCost(s))}.`, act: ['site'] });
  else if (piling && s.ads < MAX_LVL && adsCost(s) <= left) out.push({ text: `Run online ads (level ${s.ads + 1})`, why: `${piling} is piling up unsold: ads bring more orders. Costs $${fmt(adsCost(s))}.`, act: ['ads'] });
  return out;
}
export function applyStore(g: Game, a: StoreAct): boolean {
  const s = g.shop;
  if (a[0] === 'list') { s.list[a[1]] = a[2]; s.reserve[a[1]] = a[3]; return true; }
  if (a[0] === 'up') return buyUpgrade(g, a[1]);
  if (a[0] === 'sub') return buySub(g, a[1], a[2]);
  if (a[0] === 'price') { s.mark[a[1]] = a[2]; return true; }
  const before = s.lvl + s.ads; shopAct(g, a[0]); return s.lvl + s.ads > before;
}

export function shopAct(g: Game, a: string): string {
  const s = g.shop;
  if (a === 'site') { const c = siteCost(s); if (s.lvl >= MAX_LVL) return 'Already the top level'; if (g.cash < c) return `Needs $${fmt(c)}`; g.cash -= c; s.lvl++; book(g, 'marketing', c); return s.lvl === 1 ? 'Your online store is open: list products to start taking orders' : `Store upgraded: ${LEVELS[s.lvl]}`; }
  if (a === 'ads') { const c = adsCost(s); if (s.ads >= MAX_LVL) return 'Ads are maxed'; if (g.cash < c) return `Needs $${fmt(c)}`; g.cash -= c; s.ads++; book(g, 'marketing', c); return `Ad campaign level ${s.ads}: more orders`; }
  if (a.startsWith('list:')) { const it = a.slice(5) as Item; s.list[it] = !s.list[it]; return ''; }
  return '';
}

export function shopHtml(g: Game): string {
  const s = g.shop;
  const head = `<div class="seg-card"><h3>🛒 ${LEVELS[s.lvl]}${s.lvl ? ` · Lv ${s.lvl}` : ''}</h3>
    <p class="muted">${s.lvl ? `The store reaches <b>${(storeReach(s) * 100).toFixed(storeReach(s) < 0.01 ? 3 : 1)}%</b> of each product's world market (25% at the top level with full ads). Your quality, brand and price decide how many of those shoppers buy yours. Online sales: <b class="up">$${fmt(s.revPS)}/s</b> · ${fmt(s.sold)} sold · $${fmt(s.rev)} total.<br>${g.biz.execs.ceo ? '👔 Your CEO runs the store each month: keeps what production needs, sells the surplus, stops online sales where production needs it all, upgrades the section holding back products whose orders go unfilled (or its speed and yield once maxed), and raises the online price when nothing more can be made.' : '👔 Hire a CEO in HQ to run the store for you: they keep what production needs and sell only the surplus.'}` : 'Open a web shop to sell gaming PCs, graphics cards, CPUs and more straight to customers. Orders take stock from the section that makes it, so nothing has to be carried to the dock.'}</p>
    <div class="row-btns"><button class="buy" data-shop="site" ${s.lvl >= MAX_LVL || g.cash < siteCost(s) ? 'disabled' : ''}>${s.lvl ? `⬆ ${LEVELS[s.lvl + 1] ?? 'Max'}` : '🛒 Open the store'}${s.lvl < MAX_LVL ? `<br>$${fmt(siteCost(s))}` : ''}</button>
    ${s.lvl ? `<button class="buy" data-shop="ads" ${s.ads >= MAX_LVL || g.cash < adsCost(s) ? 'disabled' : ''}>📣 ${s.ads < MAX_LVL ? `Ads Lv ${s.ads + 1}` : 'Ads max'}${s.ads < MAX_LVL ? `<br>$${fmt(adsCost(s))}` : ''}</button>` : ''}</div></div>`;
  const rows = ONLINE.map(it => {
    const k = maker(it), open = !!k && unlocked(g, k), stock = open ? Math.floor(g.st[k!].out) : 0;
    return `<div class="dec"><span><b>${ITEMS[it].name}</b><small class="muted">${open ? `$${fmt(onlinePrice(g, it))} online (dock $${fmt(price(g, it))}) · ${fmt(itemRate(g, it) * 60)} orders/min, worth <b class="up">$${fmt(itemRate(g, it) * onlinePrice(g, it))}/s</b> if stock keeps up · you win ${(shares(g, it)[0].share * 100).toFixed(0)}% of buyers · ${fmt(stock)} in stock at ${STATIONS[k!].name}${g.st.warehouse.inbox[it] ? ` · ${g.st.warehouse.inbox[it]} in the warehouse` : ''}${reserveOf(g, it, k!) ? ` · ${fmt(reserveOf(g, it, k!))} kept for production` : ''}${s.lost[it] ? ` · <b class="down">${fmt(s.lost[it]!)} orders missed this month: make more</b>` : ''}` : `Unlock ${k ? STATIONS[k].name : 'its section'} first`}</small></span>
      <button class="buy sm${s.list[it] ? '' : ' ghost'}" data-shop="list:${it}" ${open && s.lvl ? '' : 'disabled'}>${s.list[it] ? '✓ Listed' : 'List it'}</button></div>`;
  }).join('');
  return head + `<h3>Products</h3>` + rows;
}
