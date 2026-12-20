// Online store: sell finished products straight to customers. Orders pull stock from the section that makes the item,
// at a direct-to-consumer premium (no retailer cut), minus shipping for physical goods. No hauling to the dock needed.
import { ITEMS, STATIONS, KEYS, unlocked, price, sellItem, fmt, type Game, type Item, type Key } from './game.ts';
import { book } from './finance.ts';

export interface Shop { lvl: number; ads: number; list: Partial<Record<Item, boolean>>; acc: Partial<Record<Item, number>>; sold: number; rev: number; revPS: number }
export const newShop = (): Shop => ({ lvl: 0, ads: 0, list: {}, acc: {}, sold: 0, rev: 0, revPS: 0 });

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
    const want = (s.acc[it] ?? 0) + ordersPS(s) * dt, n = Math.min(Math.floor(want), Math.floor(g.st[k].out));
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
    <p class="muted">${s.lvl ? `Each listed product gets ${r.toFixed(2)} orders/s. Online sales: <b class="up">$${fmt(s.revPS)}/s</b> · ${fmt(s.sold)} sold · $${fmt(s.rev)} total.` : 'Open a web shop to sell gaming PCs, graphics cards, CPUs and more straight to customers. Orders take stock from the section that makes it, so nothing has to be carried to the dock.'}</p>
    <div class="row-btns"><button class="buy" data-shop="site" ${s.lvl >= MAX_LVL || g.cash < siteCost(s) ? 'disabled' : ''}>${s.lvl ? `⬆ ${LEVELS[s.lvl + 1] ?? 'Max'}` : '🛒 Open the store'}${s.lvl < MAX_LVL ? `<br>$${fmt(siteCost(s))}` : ''}</button>
    ${s.lvl ? `<button class="buy" data-shop="ads" ${s.ads >= MAX_LVL || g.cash < adsCost(s) ? 'disabled' : ''}>📣 Ads Lv ${s.ads + 1}${s.ads < MAX_LVL ? `<br>$${fmt(adsCost(s))}` : ''}</button>` : ''}</div></div>`;
  const rows = ONLINE.map(it => {
    const k = maker(it), open = !!k && unlocked(g, k), stock = open ? Math.floor(g.st[k!].out) : 0;
    return `<div class="dec"><span><b>${ITEMS[it].name}</b><small class="muted">${open ? `$${fmt(onlinePrice(g, it))} online (dock $${fmt(price(g, it))}) · ${stock} in stock at ${STATIONS[k!].name}` : `Unlock ${k ? STATIONS[k].name : 'its section'} first`}</small></span>
      <button class="buy sm${s.list[it] ? '' : ' ghost'}" data-shop="list:${it}" ${open && s.lvl ? '' : 'disabled'}>${s.list[it] ? '✓ Listed' : 'List it'}</button></div>`;
  }).join('');
  return head + `<h3>Products</h3>` + rows;
}
