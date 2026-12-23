// Missions (pure rules + HTML): customer contracts with a deadline, boardroom decisions with real consequences, and milestones.
// Times are seconds of play, not game days, so the calendar speed never makes a deadline impossible.
import { ITEMS, SELLABLE, TRACKS, RESEARCH, ZONES, UPGRADES, lithoTier, price, rpRate, unlocked, fmt, type Game, type Item, type Key } from './game.ts';
import { activeSegs, leads, maker, shares } from './biz.ts';
import { book, companyValue, ownPct, STOCKS } from './finance.ts';

export interface Deal { who: string; it: Item; n: number; got: number; pay: number; left: number; hard: boolean }
export type FxKind = 'sales' | 'speed' | 'rp';
export interface Fx { kind: FxKind; m: number; left: number; t: string }
export interface Missions {
  offers: Deal[]; deals: Deal[]; offerT: number; streak: number; done: number; // streak: contracts finished on time in a row
  made: Partial<Record<Item, number>>; rate: Partial<Record<Item, number>>; rateT: number; // units made this window, and a second
  ask: { i: number; left: number } | null; askT: number; seen: number[]; fx: Fx[]; log: string[];
  claimed: string[]; news?: string;
}
export const newMissions = (): Missions => ({ offers: [], deals: [], offerT: 0, streak: 0, done: 0, made: {}, rate: {}, rateT: 0, ask: null, askT: 60, seen: [], fx: [], log: [], claimed: [] });

/** A minute of revenue: every one-off reward and cost is priced in these, so it matters at any company size. */
const minute = (g: Game) => Math.max(500, g.fin.revPS * 60);
/** One-off money: kept out of revenue, so it does not inflate the company's value or offline pay. Never takes cash below zero. */
function oneOff(g: Game, v: number) { const x = Math.max(-Math.max(0, g.cash), v); g.cash += x; book(g, 'oneoff', x); }
const brand = (g: Game, v: number) => { g.biz.brand = Math.min(100, Math.max(0, g.biz.brand + v)); };
const note = (g: Game, t: string) => { g.miss.news = t; g.miss.log = [t, ...g.miss.log].slice(0, 6); };
/** Every temporary effect of one kind, multiplied together. */
export const fxMul = (g: Game, kind: FxKind) => g.miss.fx.reduce((a, f) => f.kind === kind ? a * f.m : a, 1);

// ---------------------------------------------------------------- customer contracts
const BUYERS = ['Northwind Cloud', 'Helios Motors', 'Savanna Retail', 'Baraka Telecom', 'Polar University', 'Ministry of Digital Affairs', 'Orbital Nine', 'Kilimo Farms', 'Summit Health', 'Blue Harbour Bank'];
export const MAX_OFFERS = 8, OFFER_EVERY = 30;
/** Every robot bought: the factory can haul for twice as many contracts, and the CEO dares to sign tight ones. */
export const fullFleet = (g: Game) => g.up.bots >= UPGRADES.bots.max;
export const maxDeals = (g: Game) => fullFleet(g) ? 8 : 4;
const RATE_WINDOW = 30;
/** Each contract finished on time in a row adds 10% to the next one, up to +50%. */
export const streakMul = (g: Game) => 1 + 0.1 * Math.min(5, g.miss.streak);

/** An offer for something the factory makes now. Half of production goes to a contract, so its size is a share of what that half can deliver. */
export function makeOffer(g: Game, rand: () => number): Deal | null {
  const m = g.miss, secs = 150 + Math.round(rand() * 5) * 30, taken = new Set([...m.offers, ...m.deals].map(d => d.it));
  const can = SELLABLE.filter(it => !taken.has(it) && unlocked(g, maker(it)) && (m.rate[it] ?? 0) * secs >= 4);
  if (!can.length) return null;
  const it = can[Math.floor(rand() * can.length)], frac = 0.4 + rand() * 0.45;
  const n = Math.max(1, Math.round(m.rate[it]! * secs * 0.5 * frac + g.st[maker(it)].out * 0.5));
  const pay = Math.round(Math.max(n * price(g, it) * 1.5, g.fin.revPS * secs * 0.08) * (0.9 + frac)); // tighter deadlines pay more
  return { who: BUYERS[Math.floor(rand() * BUYERS.length)], it, n, got: 0, pay, left: secs, hard: frac > 0.65 };
}
function give(g: Game, d: Deal, n: number) {
  d.got += n;
  if (d.got < d.n) return;
  const m = g.miss, pay = Math.round(d.pay * streakMul(g));
  m.deals.splice(m.deals.indexOf(d), 1); m.streak++; m.done++;
  oneOff(g, pay); brand(g, 3);
  note(g, `🤝 ${d.who} contract done: +$${fmt(pay)}`);
}
/** A section just finished n items: half go to the contract for them, if there is one. */
export function noteMade(g: Game, it: Item, n: number) {
  const m = g.miss; m.made[it] = (m.made[it] ?? 0) + n;
  const d = m.deals.find(x => x.it === it);
  if (!d) return;
  const total = m.made[it]!, k = Math.min(d.n - d.got, Math.floor(total / 2) - Math.floor((total - n) / 2), g.st[maker(it)].out);
  if (k > 0) { g.st[maker(it)].out -= k; give(g, d, k); }
}
/** Units on hand for a contract: at the section and in the warehouse. */
const onHand = (g: Game, it: Item) => g.st[maker(it)].out + (g.st.warehouse.inbox[it] ?? 0);

/** A CEO allowed to act signs the best-paid offers (tight ones only with a full robot fleet, or when the stock already covers them) and ships stock when a deadline is close. */
const ceoSigns = (g: Game) => !!g.biz.execs.ceo && g.biz.execs.ceo.power !== 'advise';
function ceoContracts(g: Game) {
  const m = g.miss;
  for (const d of [...m.deals]) if (d.left < 45 && onHand(g, d.it) >= 1) missionAct(g, `ship:${d.it}`);
  for (const d of m.offers.filter(d => !d.hard || fullFleet(g) || onHand(g, d.it) >= d.n).sort((a, b) => b.pay - a.pay)) {
    if (m.deals.length >= maxDeals(g)) break;
    missionAct(g, `take:${d.it}`);
    note(g, `👔 CEO signed ${fmt(d.n)} × ${ITEMS[d.it].name} for ${d.who}`);
  }
}

// ---------------------------------------------------------------- boardroom decisions
/** cash is in minutes of revenue, rp in minutes of research; sales / speed / rpx are [multiplier, seconds]. */
interface Effect { t: string; cash?: number; brand?: number; rp?: number; sales?: [number, number]; speed?: [number, number]; rpx?: [number, number] }
interface Option { t: string; hint: string; cost?: number; odds?: number; win: Effect; lose?: Effect }
/** The last option is what happens if nobody decides in time. */
export const DECISIONS: { t: string; opts: Option[] }[] = [
  { t: '🧑‍💻 A rival offers your chief chip designer double pay.', opts: [
    { t: 'Match the offer', hint: 'research +30% for 4 min', cost: 1, win: { t: 'Your designer stays and the team is fired up', rpx: [1.3, 240] } },
    { t: 'Let them go', hint: 'research −20% for 3 min', win: { t: 'Your chief designer left', rpx: [0.8, 180] } }] },
  { t: '🔥 A reviewer says your cards overheat.', opts: [
    { t: 'Recall and fix', hint: 'brand +8', cost: 1.5, win: { t: 'Buyers praise the recall', brand: 8 } },
    { t: 'Deny it', hint: '60%: it blows over · 40%: brand −15, sales −20%', odds: 0.6, win: { t: 'The story blew over' }, lose: { t: 'Tests prove the reviewer right', brand: -15, sales: [0.8, 180] } }] },
  { t: '🏛️ The government offers a chip factory grant, with export limits attached.', opts: [
    { t: 'Take the grant', hint: '+3 min of revenue, sales −10% for 4 min', win: { t: 'Grant received; exports are limited', cash: 3, sales: [0.9, 240] } },
    { t: 'Stay independent', hint: 'brand +3', win: { t: 'You stay free to sell anywhere', brand: 3 } }] },
  { t: '🧪 Engineers want to try an unproven process on the whole factory.', opts: [
    { t: 'Go for it', hint: '55%: factory +40% speed · 45%: −20%', odds: 0.55, win: { t: 'The new process works', speed: [1.4, 240] }, lose: { t: 'The new process ruins batches', speed: [0.8, 150] } },
    { t: 'Keep what works', hint: 'nothing changes', win: { t: 'You kept the proven process' } }] },
  { t: '🔓 Ransomware locks your factory computers.', opts: [
    { t: 'Pay the ransom', hint: 'brand −3', cost: 2, win: { t: 'The computers are unlocked', brand: -3 } },
    { t: 'Restore from backups', hint: '60%: brand +4 · 40%: factory −30% for 2.5 min', odds: 0.6, win: { t: 'Backups worked perfectly', brand: 4 }, lose: { t: 'Backups were out of date', speed: [0.7, 150] } }] },
  { t: '💧 Drought: the city limits water, and wafer fabs need a lot of it.', opts: [
    { t: 'Build water recycling', hint: 'factory +15% for 5 min', cost: 1.5, win: { t: 'Recycled water keeps the fab running', speed: [1.15, 300] } },
    { t: 'Slow the factory', hint: 'factory −15% for 3 min', win: { t: 'The factory runs slower in the drought', speed: [0.85, 180] } }] },
  { t: '📹 A famous streamer wants to show your products.', opts: [
    { t: 'Sponsor the show', hint: '70%: sales +30% for 4 min · 30%: brand −4', cost: 1, odds: 0.7, win: { t: 'The video went viral', sales: [1.3, 240] }, lose: { t: 'The demo crashed live on stream', brand: -4 } },
    { t: 'Pass', hint: 'nothing changes', win: { t: 'You passed on the stream' } }] },
  { t: '🎓 A university asks you to fund a research lab.', opts: [
    { t: 'Fund the lab', hint: 'research +60% for 5 min', cost: 1.5, win: { t: 'The new lab is full of ideas', rpx: [1.6, 300] } },
    { t: 'Not now', hint: 'nothing changes', win: { t: 'The university asked someone else' } }] },
  { t: '🗓️ Staff ask for a four-day week.', opts: [
    { t: 'Agree', hint: 'brand +6, research +20%, factory −7% for 4 min', win: { t: 'Rested teams have better ideas', brand: 6, rpx: [1.2, 240], speed: [0.93, 240] } },
    { t: 'Refuse', hint: '50%: nothing · 50%: strike, factory −25%', odds: 0.5, win: { t: 'Staff accepted the answer' }, lose: { t: 'Staff went on strike', speed: [0.75, 120] } }] },
  { t: '⚖️ A rival says you copied its patent.', opts: [
    { t: 'Fight in court', hint: '55%: win 4 min of revenue · 45%: lose 3 min', odds: 0.55, win: { t: 'You won the patent case', cash: 4, brand: 4 }, lose: { t: 'You lost the patent case', cash: -3 } },
    { t: 'Settle', hint: 'pay 1 min of revenue', win: { t: 'You settled the patent case', cash: -1 } }] },
  { t: '🐧 Developers ask you to open-source your drivers.', opts: [
    { t: 'Open them', hint: 'brand +8, sales −8% for 3 min', win: { t: 'Developers love your open drivers', brand: 8, sales: [0.92, 180] } },
    { t: 'Keep them closed', hint: '+2 min of research', win: { t: 'Your team kept its secrets', rp: 2 } }] },
  { t: '🚚 A supplier went bust and is selling its stock for almost nothing.', opts: [
    { t: 'Buy everything', hint: '65%: factory +25% for 4 min · 35%: it is junk', cost: 1, odds: 0.65, win: { t: 'Cheap parts keep every line fed', speed: [1.25, 240] }, lose: { t: 'The parts were junk' } },
    { t: 'Leave it', hint: 'nothing changes', win: { t: 'You left the bargain alone' } }] },
];
const ASK_TIME = 180;
const optCost = (g: Game, o: Option) => Math.round((o.cost ?? 0) * minute(g));
export function decide(g: Game, i: number, rand: () => number = Math.random): string {
  const m = g.miss, o = m.ask && DECISIONS[m.ask.i]?.opts[i];
  if (!o) return 'That decision has passed';
  const c = optCost(g, o);
  if (c > g.cash) return `Needs $${fmt(c)}`;
  if (c) oneOff(g, -c);
  const e = o.lose && rand() >= (o.odds ?? 1) ? o.lose : o.win;
  if (e.cash) oneOff(g, e.cash * minute(g));
  if (e.brand) brand(g, e.brand);
  if (e.rp) g.rp += e.rp * 60 * rpRate(g);
  for (const [kind, x] of [['sales', e.sales], ['speed', e.speed], ['rp', e.rpx]] as const) if (x) m.fx.push({ kind, m: x[0], left: x[1], t: e.t });
  m.ask = null; m.askT = 150 + rand() * 120;
  note(g, `${e === o.lose ? '😬' : '✅'} ${e.t}`);
  return '';
}

// ---------------------------------------------------------------- milestones
const goal = (id: string, t: string, now: (g: Game) => number, need: number, money = false) => ({ id, t, now, need, money });
const top = (g: Game) => activeSegs(g).map(s => { const x = shares(g, s); return x.length > 1 && x.every(r => r.me || r.share < x[0].share) ? x[0].share : 0; });
export const MILESTONES = [
  goal('v6', 'Company worth $1M', companyValue, 1e6, true), goal('v9', 'Company worth $1B', companyValue, 1e9, true),
  goal('v12', 'Company worth $1T', companyValue, 1e12, true), goal('v14', 'Company worth $100T', companyValue, 1e14, true),
  goal('z4', 'Open the data centre', g => g.zone, 4), goal('z10', 'Open quantum computing', g => g.zone, 10), goal('z20', 'Open every area', g => g.zone, 20),
  goal('g100', 'Rack 100 data centre GPUs', g => g.dc, 100), goal('g10k', 'Rack 10,000 data centre GPUs', g => g.dc, 1e4), goal('g1m', 'Rack 1 million data centre GPUs', g => g.dc, 1e6),
  goal('b50', 'Run 50 factory robots', g => g.up.bots, 50), goal('b200', 'Run 200 factory robots', g => g.up.bots, 200), goal('b500', 'Run all 500 factory robots', g => g.up.bots, 500), goal('euv', 'Reach High-NA EUV lithography', g => lithoTier(g) + 1, 4),
  goal('top1', 'Lead a market', g => top(g).filter(Boolean).length, 1), goal('top10', 'Lead 10 markets at once', g => top(g).filter(Boolean).length, 10),
  goal('mono', 'Win half of one market (%)', g => Math.floor(Math.max(0, ...top(g)) * 100), 50),
  goal('ai', 'Train the best AI model in the world', g => +(leads(g, false) || leads(g, true)), 1),
  goal('res', 'Finish a whole research track', g => TRACKS.filter(t => g.res[t] >= RESEARCH[t].tiers.length - 1).length, 1),
  goal('ipo', 'List on the stock market', g => +!!g.fin.ipo, 1), goal('own', 'Own most of another company (%)', g => Math.floor(Math.max(...STOCKS.map(s => ownPct(g, s.sym))) * 100), 51),
  goal('c1', 'Finish a contract', g => g.miss.done, 1), goal('c10', 'Finish 10 contracts', g => g.miss.done, 10), goal('c50', 'Finish 50 contracts', g => g.miss.done, 50), goal('c200', 'Finish 200 contracts', g => g.miss.done, 200), goal('c500', 'Finish 500 contracts', g => g.miss.done, 500),
  goal('s5', 'Finish 5 contracts in a row on time', g => g.miss.streak, 5), goal('s20', 'Finish 20 contracts in a row on time', g => g.miss.streak, 20),
];
const ready = (g: Game) => MILESTONES.filter(x => !g.miss.claimed.includes(x.id) && x.now(g) >= x.need);
/** Something is waiting for the player: a decision or a reward. */
export const attention = (g: Game) => !!g.miss.ask || ready(g).length > 0;
const rewardCash = (g: Game) => Math.round(2 * minute(g)), rewardRP = (g: Game) => Math.round(20 + 120 * rpRate(g));

// ---------------------------------------------------------------- tick, buttons, screen
export function missionTick(g: Game, dt: number, rand: () => number) {
  const m = g.miss;
  if ((m.rateT += dt) >= RATE_WINDOW) {
    for (const it of SELLABLE) { const r = (m.made[it] ?? 0) / m.rateT; m.rate[it] = m.rate[it] ? (m.rate[it]! + r) / 2 : r; m.made[it] = 0; }
    m.rateT = 0;
  }
  for (const f of m.fx) f.left -= dt;
  m.fx = m.fx.filter(f => f.left > 0);
  for (const d of [...m.deals]) if ((d.left -= dt) <= 0) {
    m.deals.splice(m.deals.indexOf(d), 1); m.streak = 0;
    oneOff(g, -d.pay * 0.1); brand(g, -4);
    note(g, `⌛ ${d.who} contract missed: penalty $${fmt(d.pay * 0.1)}`);
  }
  if (g.zone < 1) return; // the first minutes are for learning to carry
  if ((m.offerT -= dt) <= 0) { // a fresh offer every half minute; the oldest one goes when the board is full
    m.offerT = OFFER_EVERY;
    const o = makeOffer(g, rand);
    if (o) m.offers = [...m.offers, o].slice(-MAX_OFFERS);
  }
  if (ceoSigns(g)) ceoContracts(g);
  if (m.ask) { if ((m.ask.left -= dt) <= 0) decide(g, DECISIONS[m.ask.i].opts.length - 1, rand); }
  else if ((m.askT -= dt) <= 0) {
    if (m.seen.length >= DECISIONS.length) m.seen = [];
    const left = DECISIONS.map((_, i) => i).filter(i => !m.seen.includes(i)), i = left[Math.floor(rand() * left.length)];
    m.seen.push(i); m.ask = { i, left: ASK_TIME }; m.news = '❗ The board needs a decision: open Missions';
  }
}

export function missionAct(g: Game, a: string): string {
  const m = g.miss, [act, x] = a.split(':');
  if (act === 'pick') return decide(g, +x);
  if (act === 'take') {
    if (m.deals.length >= maxDeals(g)) return `Only ${maxDeals(g)} contracts at a time`;
    const i = m.offers.findIndex(d => d.it === x); if (i < 0) return 'That offer is gone';
    m.deals.push(m.offers.splice(i, 1)[0]);
    return 'Contract signed: half of production goes to it';
  }
  if (act === 'ship') {
    const d = m.deals.find(d => d.it === x); if (!d) return 'That contract is over';
    const s = g.st[maker(d.it)], w = g.st.warehouse.inbox, n = Math.min(d.n - d.got, onHand(g, d.it)), here = Math.min(n, s.out);
    if (n < 1) return 'Nothing in stock to ship';
    s.out -= here; if (n > here) w[d.it] = w[d.it]! - (n - here);
    give(g, d, n);
    return m.deals.includes(d) ? `Shipped ${fmt(n)}` : '';
  }
  const r = act === 'claim' && ready(g).find(q => q.id === x);
  if (!r) return '';
  const c = rewardCash(g), p = rewardRP(g);
  m.claimed.push(r.id); oneOff(g, c); g.rp += p;
  return `🏆 ${r.t}: +$${fmt(c)}, +${fmt(p)} research points`;
}

/** Time left in steps of 5 seconds, so the screen is not redrawn under a finger every half second. */
const clock = (s: number) => { const t = Math.ceil(s / 5) * 5; return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const FX_NAME: Record<FxKind, string> = { sales: 'sales', speed: 'factory speed', rp: 'research' };
export function missionsHtml(g: Game, pic: (section: Key) => string | undefined = () => undefined): string {
  const m = g.miss, q = m.ask && DECISIONS[m.ask.i], ok = ready(g);
  const ask = q ? `<div class="seg-card ask"><h3>❗ Decision · ${clock(m.ask!.left)}</h3><p>${q.t}</p>${q.opts.map((o, i) => {
    const c = optCost(g, o); return `<div class="dec"><span><b>${o.t}</b><small class="muted">${o.hint}</small></span><button class="buy sm" data-miss="pick:${i}" ${c > g.cash ? 'disabled' : ''}>${c ? `$${fmt(c)}` : 'Choose'}</button></div>`; }).join('')}
    <small class="muted">If the time runs out: ${q.opts[q.opts.length - 1].t.toLowerCase()}.</small></div>` : '';
  const fx = m.fx.map(f => `<div class="mk-row"><b>${f.t}</b><span class="${f.m >= 1 ? 'up' : 'down'}">${FX_NAME[f.kind]} ${f.m >= 1 ? '+' : '−'}${Math.round(Math.abs(f.m - 1) * 100)}%</span><span>${clock(f.left)}</span></div>`).join('');
  const deal = (d: Deal, on: boolean) => `<div class="dec deal${on ? ' on' : ''}">${(src => src ? `<img src="${src}" alt="">` : '')(pic(maker(d.it)))}<span><b>${fmt(d.n)} × ${ITEMS[d.it].name}</b><small>${d.who} · pays <b class="up">$${fmt(d.pay * streakMul(g))}</b> · ${on ? `${clock(d.left)} left` : `${clock(d.left)} to deliver${d.hard ? ' · <b class="down">tight</b>' : ''}`}</small>${on
    ? `<span class="track miss"><i style="width:${d.got / d.n * 100}%"></i></span><small class="muted">${fmt(d.got)} delivered · ${fmt(onHand(g, d.it))} in stock</small>` : ''}</span>
    <button class="buy sm" data-miss="${on ? 'ship' : 'take'}:${d.it}" ${(on ? onHand(g, d.it) >= 1 : m.deals.length < maxDeals(g)) ? '' : 'disabled'}>${on ? 'Ship stock' : 'Sign'}</button></div>`;
  const goals = MILESTONES.filter(x => !m.claimed.includes(x.id) && !ok.includes(x));
  const val = (x: typeof MILESTONES[number], v: number) => x.money ? `$${fmt(v)}` : fmt(v);
  return ask + (fx ? `<h3>In effect now</h3>${fx}` : '')
    + `<div class="seg-card"><h3>🤝 Contracts · ${m.deals.length}/${maxDeals(g)}</h3><p class="muted">Half of what the section makes goes to the contract until it is full; Ship stock sends what is already made. Finish on time for brand +3 and 10% more on the next one (streak ${m.streak}: +${Math.round((streakMul(g) - 1) * 100)}%). Miss it and you pay a 10% penalty.</p><p class="muted">${ceoSigns(g) ? '👔 Your CEO signs the best-paid offers and ships stock before the deadline. ' + (fullFleet(g) ? 'With every robot at work they take tight ones too, up to 8 at a time.' : 'Tight ones are left for you, unless the stock already covers them. Buy all 500 robots and they sign those too, up to 8 at a time instead of 4.') : `👔 ${g.biz.execs.ceo ? 'Let your CEO act on their own in HQ' : 'Hire a CEO in HQ'} to have contracts signed for you.`}</p>
    ${m.deals.map(d => deal(d, true)).join('')}${m.offers.map(d => deal(d, false)).join('') || (m.deals.length ? '' : `<p class="muted">${g.zone < 1 ? `Open ${ZONES[1].name} to get customers.` : 'No offers yet: customers look at what your factory makes, so keep it running.'}</p>`)}</div>`
    + `<div class="seg-card"><h3>🏆 Milestones · ${m.claimed.length}/${MILESTONES.length}</h3><p class="muted">Each pays $${fmt(rewardCash(g))} and ${fmt(rewardRP(g))} research points at your size today.</p>
    ${ok.map(x => `<div class="dec won"><span><b>🏆 ${x.t}</b><small class="up">Done</small></span><button class="buy sm" data-miss="claim:${x.id}">Claim</button></div>`).join('')}
    <div class="goals">${goals.map(x => { const v = x.now(g), p = Math.floor(Math.min(1, v / x.need) * 100); return `<div class="goal"><i class="ring" style="--p:${p}"><em>${p}%</em></i><span><b>${x.t}</b><small class="muted">${val(x, v)} / ${val(x, x.need)}</small></span></div>`; }).join('')}</div></div>`
    + (m.log.length ? `<h3>Latest</h3>${m.log.map(t => `<small class="muted">${t}</small>`).join('')}` : '');
}
