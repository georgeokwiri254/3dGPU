import assert from 'node:assert/strict';
import { newGame, loadGame, tick, take, drop, sell, payUnlock, buyUpgrade, objective, consumer, consumers, ZONES, cycleTime, archPhase, giveMillion, lithoTier, price, type Item, type Game } from './game.ts';

const g = newGame();
// the architecture lab makes photomasks on its own
tick(g, 2.3);
assert.equal(g.st.arch.out, 1);
// locked stations do nothing and refuse items
assert.equal(take(g, 'wafers', g.carry, 4), null);
assert.equal(take(g, 'arch', g.carry, 4), 'mask');
assert.equal(g.st.arch.out, 0);
assert.match(objective(g), /Sell the photomask/);
// selling pays the market price
const before = g.cash;
assert.ok(sell(g, g.carry) > 0 && g.cash > before && g.carry.length === 0);
assert.equal(sell(g, g.carry), 0);

// carry capacity is respected
g.st.arch.out = 10;
const hand: Item[] = [];
while (take(g, 'arch', hand, 4));
assert.equal(hand.length, 4);

// unlocking takes money in instalments and opens the next zone
g.cash = 1000;
assert.equal(payUnlock(g, 100), false);
assert.equal(g.unlockPaid, 100);
assert.equal(payUnlock(g, 1e9), true);
assert.equal(g.zone, 1);
assert.equal(g.cash, 1000 - ZONES[1].cost);
assert.equal(consumer(g, 'mask'), 'litho');
{ const h = newGame(); h.zone = 9; assert.ok(consumers(h, 'card').includes('dc') && consumers(h, 'card').includes('lab'), 'cards go to the data centre and the AI lab'); }

// lithography needs both a mask and a wafer
assert.equal(drop(g, 'litho', hand), 'mask');
tick(g, 10);
assert.equal(g.st.litho.out, 0);
g.st.wafers.out = 0;
tick(g, 1.5);
assert.equal(take(g, 'wafers', hand, 8), 'wafer');
assert.equal(drop(g, 'litho', hand), 'wafer');
tick(g, cycleTime(g, 'litho') + 0.01);
assert.equal(g.st.litho.out, 1);
// a station only takes items it needs
assert.equal(drop(g, 'arch', hand), null);

// dicing makes four chips from one wafer
g.zone = 3;
g.st.dicer.inbox.pwafer = 1;
tick(g, 4.1);
assert.equal(g.st.dicer.out, 4);

// data centre: installed cards earn money every second
g.zone = 4;
const cards: Item[] = ['card', 'card'];
drop(g, 'dc', cards); drop(g, 'dc', cards);
g.rent = 1; // rent drifts with the market; pin it to check the base income
const c0 = g.cash;
tick(g, 1);
assert.ok(g.cash - c0 >= 11.9);

// upgrades cost money, speed things up and stop at max
g.cash = 1e9;
const t0 = cycleTime(g, 'arch');
assert.ok(buyUpgrade(g, 'arch'));
assert.ok(cycleTime(g, 'arch') < t0);
while (buyUpgrade(g, 'carry'));
assert.equal(g.up.carry, 10);

// market multipliers stay in range
for (let i = 0; i < 5000; i++) tick(g, 0.5);
for (const m of Object.values(g.market)) assert.ok(m >= 0.6 && m <= 1.5);

// old saves gain new fields
assert.equal(loadGame({ cash: 5 }).st.dc.out, 0);
// architecture phases follow the lab level; the $1M top-up is paid once
const p = newGame();
assert.equal(archPhase(p), 0); p.up.arch = 5; assert.equal(archPhase(p), 2); p.up.arch = 10; assert.equal(archPhase(p), 4);
assert.ok(giveMillion(p)); assert.equal(p.cash, 1e6); p.cash = 10; assert.ok(!giveMillion(p)); assert.equal(p.cash, 10);
// robots unlock with chip manufacturing; lithography tiers raise chip prices
const r = newGame(); r.cash = 1e9;
assert.ok(!buyUpgrade(r, 'bots')); r.zone = 1; assert.ok(buyUpgrade(r, 'bots')); assert.ok(buyUpgrade(r, 'botsw'));
assert.equal(lithoTier(r), 0); const chip0 = price(r, 'chip');
r.up.litho = 6; assert.equal(lithoTier(r), 2); assert.equal(price(r, 'chip'), Math.round(chip0 * 1.5));
r.up.litho = 11; assert.equal(lithoTier(r), 3); assert.equal(price(r, 'mask'), Math.round(25 * r.market.mask));
console.log('all game checks passed');

// roadmap: every step has a known status, and HBM research is listed as missing
import { ROADMAP } from './game.ts';
const steps = ROADMAP.flatMap(r => r.steps);
assert.ok(steps.every(x => ['in', 'part', 'todo'].includes(x.s)));
assert.equal(steps.find(x => x.name.startsWith('HBM research'))?.s, 'in');

// worker carry capacity: needs a hired worker, then adds 2 items a level
import { workerCap, dcIncome } from './game.ts';
const wc = newGame(); wc.cash = 1e6; wc.zone = 1;
assert.ok(!buyUpgrade(wc, 'wcarry'));
assert.ok(buyUpgrade(wc, 'workers'));
const cap0 = workerCap(wc); assert.ok(buyUpgrade(wc, 'wcarry')); assert.equal(workerCap(wc), cap0 + 2);

// the data centre has no card limit, and its rent follows the compute rental price
const dcg = newGame(); dcg.zone = 4;
const dcCards: Item[] = Array(70).fill('card');
while (drop(dcg, 'dc', dcCards));
assert.equal(dcg.dc, 70);
const base = dcIncome(dcg); dcg.rent = 1.5; assert.equal(dcIncome(dcg), base * 1.5);

// new divisions: CPU fab turns patterned wafers into CPUs; humanoids need a GPU chip and a CPU; lab GPUs earn research
import { labRP, buyResearch, resCost, price as priceOf } from './game.ts';
const nd = newGame(); nd.zone = 9; nd.cash = 1e9;
nd.st.cpufab.inbox.pwafer = 1; tick(nd, 3.6); assert.equal(nd.st.cpufab.out, 2);
nd.st.robots.inbox.chip = 1; tick(nd, 7); assert.equal(nd.st.robots.out, 0); // no CPU yet
nd.st.robots.inbox.cpu = 1; tick(nd, 6.1); assert.equal(nd.st.robots.out, 1);
const lab: Item[] = ['card', 'card'];
assert.ok(drop(nd, 'lab', lab) && drop(nd, 'lab', lab)); assert.equal(nd.lab, 2); assert.ok(labRP(nd) > 0);
// research needs RP and cash, then raises the card price
assert.ok(!buyResearch(nd, 'gpu'));
nd.rp = resCost(nd, 'gpu').rp; nd.market.card = 1;
const cardBefore = priceOf(nd, 'card');
assert.ok(buyResearch(nd, 'gpu')); assert.equal(nd.res.gpu, 1); assert.ok(priceOf(nd, 'card') > cardBefore);
// research needs research points; rented data centre GPUs earn them before the lab opens
const early = newGame(); early.cash = 1e9; assert.ok(!buyResearch(early, 'hbm'));
early.dc = 100; early.zone = 4; tick(early, 20); assert.ok(early.rp >= 199 && buyResearch(early, 'hbm'));
assert.equal(loadGame({ cash: 5 } as Partial<Game>).res.model, 0);

// consumer lines: microcontrollers feed motherboards; a gaming PC needs a motherboard, a CPU and a graphics card
const pcg = newGame(); pcg.zone = 7;
pcg.st.mcufab.inbox.pwafer = 1; tick(pcg, 3.1); assert.equal(pcg.st.mcufab.out, 8);
pcg.st.mobo.inbox.mcu = 2; tick(pcg, 3.1); assert.equal(pcg.st.mobo.out, 1);
pcg.st.pcline.inbox = { mobo: 1, cpu: 1 }; tick(pcg, 5.1); assert.equal(pcg.st.pcline.out, 0);
pcg.st.pcline.inbox.card = 1; tick(pcg, 5.1); assert.equal(pcg.st.pcline.out, 1);

// extra lithography scanners expose one more wafer each per cycle
import { machines, botCap } from './game.ts';
const lg = newGame(); lg.zone = 1; lg.cash = 1e6;
assert.ok(buyUpgrade(lg, 'lithoN')); assert.ok(buyUpgrade(lg, 'lithoN')); assert.equal(machines(lg, 'litho'), 3);
lg.st.litho.inbox = { mask: 5, wafer: 5 }; tick(lg, 3.01);
assert.equal(lg.st.litho.out, 3); assert.deepEqual(lg.st.litho.inbox, { mask: 2, wafer: 2 });
lg.st.litho.inbox = { mask: 1, wafer: 4 }; tick(lg, 3.01); assert.equal(lg.st.litho.out, 4); // limited by masks

// robot fleet: up to 3 robots per open area (24 max), fleet control adds 2 carry per level, gentler costs
const rb = newGame(); rb.zone = 8; rb.cash = 1e12;
while (buyUpgrade(rb, 'bots'));
assert.equal(rb.up.bots, 24);
const bc0 = botCap(rb); assert.ok(buyUpgrade(rb, 'botsw')); assert.equal(botCap(rb), bc0 + 2);
