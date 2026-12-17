// Run with: npm test  (Node 24 strips the types itself)
import assert from 'node:assert/strict';
import {
  evaluate, startProject, newGame, tick, share, hire, buyUpgrade, rates, capacity, SEGS, SEG_KEYS, money, type Design,
  evalFor, buildRacks, dcStats, startTraining, trainError, rackSlots, MODELS,
} from './sim.ts';

const base: Design = { node: 0, sms: 40, tensor: 0, cacheMB: 8, mem: 0, channels: 10, clock: 1.2, powerLimit: 250 };

// Sane physical numbers
const s = evaluate(base);
assert.ok(s.area > 100 && s.area < 858, `area ${s.area}`);
assert.ok(s.yieldRate > 0 && s.yieldRate < 1);
assert.ok(s.watts <= base.powerLimit && !s.throttled);

// Power limit throttles the clock and is respected
const hot = evaluate({ ...base, powerLimit: 75 });
assert.ok(hot.throttled && hot.clock < base.clock && hot.watts <= 75, `throttle ${hot.clock} ${hot.watts}`);

// Starving bandwidth makes a workload memory-bound
assert.equal(evaluate({ ...base, channels: 1 }).work.gaming.bound, 'memory');

// Share falls as price rises
assert.ok(share(s, 'gaming', 300, 0) > share(s, 'gaming', 900, 0));

// Project rules
const g = newGame();
assert.equal(g.staff.length, 1);
assert.match(startProject(g, { ...base, node: 2 }, 'gaming', 400, 'x') ?? '', /research/);
assert.match(startProject(g, { ...base, sms: 192, cacheMB: 128 }, 'gaming', 400, 'x') ?? '', /reticle/);
assert.equal(startProject(g, base, 'gaming', 450, 'GT 100'), null);
assert.equal(g.cash, 45e6);
assert.match(startProject(g, base, 'training', 9000, 'y') ?? '', /busy/);

// Founder alone finishes the chip in a few quarters; it then ships
while (g.project) tick(g, 0.05);
assert.ok(g.q >= 1 && g.q <= 4, `design took ${g.q} quarters`);
assert.equal(g.products.length, 1);

// Hiring fills desks, raises output, and stops at capacity
const ep0 = rates(g).ep;
assert.equal(hire(g, g.candidates[0].id), null);
assert.ok(rates(g).ep > ep0 || g.staff[1].role === 'research');
assert.equal(g.staff.length, capacity(g));
assert.match(hire(g, g.candidates[0].id) ?? '', /desk/);
assert.equal(buyUpgrade(g, 'desks'), null);
assert.equal(capacity(g), 6);

// Survives 3 years and earns something
for (let i = 0; i < 12 * 20; i++) tick(g, 0.05);
assert.ok(!g.over, g.over);
console.log('after ~3 more years:', money(g.cash), 'q', g.q, 'RP', g.rp.toFixed(0), 'units last q', g.products[0].lastUnits);

// Chip manufacturing: own fab and yield work make the same chip cheaper
const costBefore = evalFor(g, base).unitCost, yieldBefore = evalFor(g, base).yieldRate;
g.cash += 200e6;
assert.equal(buyUpgrade(g, 'fab'), null);
assert.equal(buyUpgrade(g, 'yield'), null);
assert.ok(evalFor(g, base).unitCost < costBefore && evalFor(g, base).yieldRate > yieldBefore);

// Data centre: racks of your own chip earn rent, cost power, and respect hall size
assert.match(buildRacks(g, 'nope', 1) ?? '', /launched/);
assert.equal(buildRacks(g, 'GT 100', 2), null);
assert.match(buildRacks(g, 'GT 100', rackSlots(g)) ?? '', /full/);
const dc = dcStats(g);
assert.ok(dc.racks === 2 && dc.rent > 0 && dc.power > 0 && dc.train > 0);

// AI training: tiers unlock in order, finished models earn money
assert.match(trainError(g, 1) ?? '', /first/);
assert.equal(startTraining(g, 0), null);
assert.match(startTraining(g, 0) ?? '', /Already/);
const cashBeforeTrain = g.cash;
while (g.ai.run && g.q < 200) tick(g, 0.05);
assert.equal(g.ai.models.length, 1, 'model finished');
console.log(`trained ${MODELS[0].name} by q${g.q}; cash ${money(cashBeforeTrain)} -> ${money(g.cash)}`);

for (const k of SEG_KEYS) {
  const r = evaluate(SEGS[k].ref);
  console.log(k, 'rival perf', r.work[k].perf.toFixed(1), r.work[k].bound, 'cost', money(r.unitCost), 'W', r.watts.toFixed(0));
}
console.log('all sim checks passed');
