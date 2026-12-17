import assert from 'node:assert/strict';
import { newGame, loadGame, tick, take, drop, sell, payUnlock, buyUpgrade, objective, consumer, ZONES, cycleTime, archPhase, giveMillion, lithoTier, price, type Item } from './game.ts';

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
