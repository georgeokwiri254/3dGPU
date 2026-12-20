// Online store: sell finished products straight to customers. Orders pull stock from the section that makes the item,
// at a direct-to-consumer premium (no retailer cut), minus shipping for physical goods. No hauling to the dock needed.
import { ITEMS, STATIONS, KEYS, UPGRADES, unlocked, price, sellItem, fmt, consumers, inCap, outCap, upCost, buyUpgrade, type Game, type Item, type Key } from './game.ts';
import { book } from './finance.ts';

type Per = Partial<Record<Item, number>>;
/** reserve: stock the store leaves for your own production (set by the CEO); asked/lost: orders this month and those that found no stock. */
export interface Shop { lvl: number; ads: number; list: Partial<Record<Item, boolean>>; acc: Per; sold: number; rev: number; revPS: number; reserve: Per; asked: Per; lost: Per }
export const newShop = (): Shop => ({ lvl: 0, ads: 0, list: {}, acc: {}, sold: 0, rev: 0, revPS: 0, reserve: {}, asked: {}, lost: {} });

export const ONLINE: Item[] = ['pc', 'card', 'cpu', 'mobo', 'glasses', 'game', 'gamepass', 'app'];
const DIGITAL: Item[] = ['game', 'gamepass', 'app'];
export const MARKUP = 1.25, SHIPPING = 0.1, MAX_LVL = 8;
const LEVELS = ['Closed', 'Basic web shop', 'Own domain + checkout', 'Mobile app', 'Same-day delivery', 'Regional warehouses', 'Global marketplace', 'Subscription & bundles', 'Superstore'];
export const siteCost = (s: Shop) => Math.round(150_000 * 3 ** s.lvl);
export const adsCost = (s: Shop) => Math.round(200_000 * 2.5 ** s.ads);
/** Orders a second for one listed product. */
export const ordersPS = (s: Shop) => s.lvl ? 0.2 * s.lvl ** 1.3 * (1 + 0.5 * s.ads) : 0;
export const maker = (it: Item): Key | undefined => KEYS.find(k => STATIONS[k].makes === it);
/** What one online sale brings in before marketing and minority shares. */
export const onlinePrice = (g: Game, it: Item) => price(g, it) * (MARKUP - (DIGITAL.includes(it) ? 0 : SHIPPING));

export function shopTick(g: Game, dt: number) {
  const s = g.shop;
  let cash = 0;
  if (s.lvl) for (const it of ONLINE) {
    const k = maker(it);
    if (!s.list[it] || !k || !unlocked(g, k)) continue;
    const want = (s.acc[it] ?? 0) + ordersPS(s) * dt, n = Math.min(Math.floor(want), Math.max(0, Math.floor(g.st[k].out - (s.reserve[it] ?? 0))));
    s.asked[it] = (s.asked[it] ?? 0) + Math.floor(want); s.lost[it] = (s.lost[it] ?? 0) + Math.floor(want) - n;
    s.acc[it] = n < Math.floor(want) ? want % 1 : want - n; // orders that find no stock go elsewhere
    g.st[k].out -= n;
    for (let i = 0; i < n; i++) {
      const ship = DIGITAL.includes(it) ? 0 : price(g, it) * SHIPPING;
      const c = sellItem(g, it, MARKUP) - ship;
      g.cash -= ship; g.earned -= ship; book(g, 'cogs', ship);
      cash += c; s.sold++; s.rev += c;
    }
  }
  s.revPS += (cash / Math.max(dt, 1e-6) - s.revPS) * Math.min(1, dt / 5); // ~5 s average
}

export type StoreAct = ['list', Item, boolean, number] | ['up', Key] | ['site'] | ['ads'];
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
    const cap = outCap(g, k), name = ITEMS[it].name, users = consumers(g, it);
    // makers downstream need their input bins filled; the data centre and AI lab take a steady flow of cards
    const need = users.reduce((a, c) => a + (STATIONS[c].makes ? Math.max(0, inCap(g, c) - (g.st[c].inbox[it] ?? 0)) : cap * 0.3), 0);
    const reserve = Math.min(Math.round(need), Math.round(cap * 0.9)), list = reserve < cap * 0.8;
    if (list !== !!s.list[it] || (list && Math.abs(reserve - (s.reserve[it] ?? 0)) >= 2)) out.push({
      text: !list ? `Stop selling ${name} online` : s.list[it] ? `Keep ${reserve} ${name} for production, sell the rest online` : `Sell ${name} online${reserve ? `, keeping ${reserve} for production` : ''}`,
      why: !list ? `${users.map(c => STATIONS[c].name).join(' and ')} need${users.length > 1 ? '' : 's'} all of it to keep producing.` : reserve ? `${users.map(c => STATIONS[c].name).join(' and ')} come${users.length > 1 ? '' : 's'} first; only the surplus goes online.` : 'Nothing of ours uses it: every unit can be sold.',
      act: ['list', it, list, reserve] });
    const asked = s.asked[it] ?? 0, lost = s.lost[it] ?? 0;
    if (s.list[it] && asked >= 5 && lost / asked > 0.25 && g.up[k] < UPGRADES[k].max && upCost(g, k) <= left) {
      left -= upCost(g, k);
      out.push({ text: `Upgrade ${STATIONS[k].name} to Lv ${g.up[k] + 2}`, why: `${Math.round(lost / asked * 100)}% of online ${name} orders found no stock: more output gives a surplus to sell. Costs $${fmt(upCost(g, k))}.`, act: ['up', k] });
    }
    if (s.list[it] && g.st[k].out >= cap * 0.9 && !lost) piling ||= name;
  }
  if (piling && s.lvl < MAX_LVL && siteCost(s) <= left) out.push({ text: `Upgrade the online store to ${LEVELS[s.lvl + 1]}`, why: `${piling} is piling up unsold: a bigger store takes more orders. Costs $${fmt(siteCost(s))}.`, act: ['site'] });
  else if (piling && s.ads < MAX_LVL && adsCost(s) <= left) out.push({ text: `Run online ads (level ${s.ads + 1})`, why: `${piling} is piling up unsold: ads bring more orders. Costs $${fmt(adsCost(s))}.`, act: ['ads'] });
  return out;
}
export function applyStore(g: Game, a: StoreAct): boolean {
  const s = g.shop;
  if (a[0] === 'list') { s.list[a[1]] = a[2]; s.reserve[a[1]] = a[3]; return true; }
  if (a[0] === 'up') return buyUpgrade(g, a[1]);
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
  const s = g.shop, r = ordersPS(s);
  const head = `<div class="seg-card"><h3>🛒 ${LEVELS[s.lvl]}${s.lvl ? ` · Lv ${s.lvl}` : ''}</h3>
    <p class="muted">${s.lvl ? `Each listed product gets ${r.toFixed(2)} orders/s. Online sales: <b class="up">$${fmt(s.revPS)}/s</b> · ${fmt(s.sold)} sold · $${fmt(s.rev)} total.<br>${g.biz.execs.ceo ? '👔 Your CEO runs the store each month: keeps what production needs, sells the surplus, stops online sales where production needs it all, and upgrades sections whose online orders go unfilled.' : '👔 Hire a CEO in HQ to run the store for you: they keep what production needs and sell only the surplus.'}` : 'Open a web shop to sell gaming PCs, graphics cards, CPUs and more straight to customers. Orders take stock from the section that makes it, so nothing has to be carried to the dock.'}</p>
    <div class="row-btns"><button class="buy" data-shop="site" ${s.lvl >= MAX_LVL || g.cash < siteCost(s) ? 'disabled' : ''}>${s.lvl ? `⬆ ${LEVELS[s.lvl + 1] ?? 'Max'}` : '🛒 Open the store'}${s.lvl < MAX_LVL ? `<br>$${fmt(siteCost(s))}` : ''}</button>
    ${s.lvl ? `<button class="buy" data-shop="ads" ${s.ads >= MAX_LVL || g.cash < adsCost(s) ? 'disabled' : ''}>📣 Ads Lv ${s.ads + 1}${s.ads < MAX_LVL ? `<br>$${fmt(adsCost(s))}` : ''}</button>` : ''}</div></div>`;
  const rows = ONLINE.map(it => {
    const k = maker(it), open = !!k && unlocked(g, k), stock = open ? Math.floor(g.st[k!].out) : 0;
    return `<div class="dec"><span><b>${ITEMS[it].name}</b><small class="muted">${open ? `$${fmt(onlinePrice(g, it))} online (dock $${fmt(price(g, it))}) · ${stock} in stock at ${STATIONS[k!].name}${s.reserve[it] ? ` · ${s.reserve[it]} kept for production` : ''}${s.lost[it] ? ` · <b class="down">${s.lost[it]} orders missed this month</b>` : ''}` : `Unlock ${k ? STATIONS[k].name : 'its section'} first`}</small></span>
      <button class="buy sm${s.list[it] ? '' : ' ghost'}" data-shop="list:${it}" ${open && s.lvl ? '' : 'disabled'}>${s.list[it] ? '✓ Listed' : 'List it'}</button></div>`;
  }).join('');
  return head + `<h3>Products</h3>` + rows;
}
