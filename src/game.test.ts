import assert from 'node:assert/strict';
import { basePrice, STATIONS } from './game.ts';
import { saleMult, shares, hire, candidates, maxTraits, train, buySub, dcPower, subCost } from './biz.ts';
import { newGame, loadGame, tick, take, drop, sell, payUnlock, buyUpgrade, objective, consumer, consumers, ZONES, cycleTime, archPhase, lithoTier, offlineEarn, price, type Item, type Game } from './game.ts';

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
g.cash = 10000;
assert.equal(payUnlock(g, 100), false);
assert.equal(g.unlockPaid, 100);
assert.equal(payUnlock(g, 1e9), true);
assert.equal(g.zone, 1);
assert.equal(g.cash, 10000 - ZONES[1].cost);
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
const c0 = g.cash;
tick(g, 1);
assert.ok(g.cash - c0 > 5);

// upgrades cost money, speed things up and stop at max
g.cash = 1e9;
const t0 = cycleTime(g, 'arch');
assert.ok(buyUpgrade(g, 'arch'));
assert.ok(cycleTime(g, 'arch') < t0);
while (buyUpgrade(g, 'carry'));
assert.equal(g.up.carry, 10);

// rival prices stay in range
for (let i = 0; i < 5000; i++) tick(g, 0.5);
for (const m of Object.values(g.biz.rivalP)) assert.ok(m >= 0.65 && m <= 1.25);

// old saves gain new fields
assert.equal(loadGame({ cash: 5 }).st.dc.out, 0);
// offline earnings: half the operating income, at most 8 hours, nothing when losing money
{ const o = newGame(); o.fin.opPS = 10; assert.equal(offlineEarn(o, 100), 500); assert.equal(offlineEarn(o, 1e6), 10 * 8 * 3600 * 0.5); o.fin.opPS = -5; assert.equal(offlineEarn(o, 100), 0); }
// quantum computers and AR glasses: new sections take real inputs and make sellable products
{ const q = newGame(); q.zone = 11; assert.ok(consumers(q, 'cpu').includes('qfab') && consumers(q, 'mcu').includes('xr'));
  q.st.qfab.inbox = { pwafer: 2, cpu: 1 }; for (let i = 0; i < 40; i++) tick(q, 1); assert.ok(q.st.qfab.out >= 1, 'quantum computer built'); }
// architecture phases follow the lab level
const p = newGame();
assert.equal(archPhase(p), 0); p.up.arch = 5; assert.equal(archPhase(p), 2); p.up.arch = 10; assert.equal(archPhase(p), 4);
// robots from the start (no human haulers); lithography tiers raise chip prices
const r = newGame(); r.cash = 1e9;
assert.ok(!buyUpgrade(r, 'botsw')); assert.ok(!buyUpgrade(r, 'workers')); assert.ok(buyUpgrade(r, 'bots')); assert.ok(buyUpgrade(r, 'botsw')); r.zone = 1;
assert.equal(lithoTier(r), 0); const chip0 = basePrice(r, 'chip');
r.up.litho = 6; assert.equal(lithoTier(r), 2); assert.equal(basePrice(r, 'chip'), chip0 * 1.5); assert.ok(price(r, 'chip') > chip0);
r.up.litho = 11; assert.equal(lithoTier(r), 3); assert.equal(price(r, 'mask'), Math.round(25 * saleMult(r, 'mask')));
console.log('all game checks passed');

// roadmap: every step has a known status, and HBM research is listed as missing
import { ROADMAP } from './game.ts';
const steps = ROADMAP.flatMap(r => r.steps);
assert.ok(steps.every(x => ['in', 'part', 'todo'].includes(x.s)));
assert.equal(steps.find(x => x.name.startsWith('HBM research'))?.s, 'in');

// robots carry 50 items, +25 a fleet-control level; old saves turn each hired worker into two robots
import { dcIncome } from './game.ts';
const wc = newGame(); wc.cash = 1e6; wc.up.bots = 1; assert.equal(botCap(wc), 50); assert.ok(buyUpgrade(wc, 'botsw')); assert.equal(botCap(wc), 75);
{ const old = loadGame({ up: { workers: 6, bots: 10 } } as never); assert.equal(old.up.bots, 22); assert.equal(old.up.workers, 0); }

// the data centre has no card limit, and its rent follows the compute rental price
const dcg = newGame(); dcg.zone = 4;
const dcCards: Item[] = Array(70).fill('card');
while (drop(dcg, 'dc', dcCards));
assert.equal(dcg.dc, 70);
assert.ok(dcIncome(dcg) > 0);

// new divisions: CPU fab turns patterned wafers into CPUs; humanoids need a GPU chip and a CPU; lab GPUs earn research
import { labRP, buyResearch, resCost, rpRate, KEYS, price as priceOf } from './game.ts';
const nd = newGame(); nd.zone = 9; nd.cash = 1e9;
nd.st.cpufab.inbox.pwafer = 1; tick(nd, 3.6); assert.equal(nd.st.cpufab.out, 2);
nd.st.robots.inbox.chip = 1; tick(nd, 7); assert.equal(nd.st.robots.out, 0); // no CPU yet
nd.st.robots.inbox.cpu = 1; tick(nd, 6.1); assert.equal(nd.st.robots.out, 1);
const lab: Item[] = ['card', 'card'];
assert.ok(drop(nd, 'lab', lab) && drop(nd, 'lab', lab)); assert.equal(nd.lab, 2); assert.ok(labRP(nd) > 0);
// research needs RP and cash, then raises the card price
assert.ok(!buyResearch(nd, 'gpu'));
nd.rp = resCost(nd, 'gpu').rp; nd.fin.day = 365 * 4; // Ampere ships in 2020
const cardBefore = priceOf(nd, 'card');
assert.ok(buyResearch(nd, 'gpu')); assert.equal(nd.res.gpu, 1); assert.ok(priceOf(nd, 'card') > cardBefore);
// research needs research points; rented data centre GPUs earn them before the lab opens
const early = newGame(); early.cash = 1e9; assert.ok(!buyResearch(early, 'hbm'));
early.dc = 100; early.zone = 4; early.fin.day = 600; tick(early, 20); assert.ok(early.rp >= 199 && buyResearch(early, 'hbm'));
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
{ const { upAvailable, outCap, UPGRADES } = await import('./game.ts'); const a = newGame(); a.cash = 1e9; assert.ok(!upAvailable(a, 'assemblyN')); a.zone = 3; const c0 = outCap(a, 'assembly'); assert.ok(buyUpgrade(a, 'assemblyN')); assert.equal(machines(a, 'assembly'), 2); assert.equal(outCap(a, 'assembly'), 2 * c0); const cp = newGame(); cp.cash = 1e12; cp.zone = 5; assert.equal(UPGRADES.cpufabN.base, UPGRADES.cpufab.base * 10); assert.ok(buyUpgrade(cp, 'cpufabN')); assert.equal(machines(cp, 'cpufab'), 2); assert.equal(machines(cp, 'dc'), 1); assert.ok(KEYS.filter(k => STATIONS[k].makes).every(k => UPGRADES[`${k}N`]), 'every production section has one');
console.log('extra assembly line checks passed'); }
{ const { outMul } = await import('./game.ts'); const gm = newGame(); gm.zone = 3; gm.up.litho = 9; assert.equal(outMul(gm, 'litho'), 10, 'GPU line output 10x');
  gm.st.litho.inbox = { mask: 1, wafer: 1 }; tick(gm, 3); assert.equal(gm.st.litho.out, 10, 'one batch makes 10 wafers'); }
lg.st.litho.inbox = { mask: 5, wafer: 5 }; tick(lg, 3.01);
assert.equal(lg.st.litho.out, 3); assert.deepEqual(lg.st.litho.inbox, { mask: 2, wafer: 2 });
lg.st.litho.inbox = { mask: 1, wafer: 4 }; tick(lg, 3.01); assert.equal(lg.st.litho.out, 4); // limited by masks

// robot fleet: up to 500 robots at any stage, all affordable; fleet control adds 25 carry per level
const rb = newGame(); rb.zone = 8; rb.cash = 1e12;
while (buyUpgrade(rb, 'bots'));
assert.equal(rb.up.bots, 500);
const bc0 = botCap(rb); assert.ok(buyUpgrade(rb, 'botsw')); assert.equal(botCap(rb), bc0 + 25);

// market: shares add up to 1; a lower price wins more buyers; a better brand earns more per sale
import { bestJob, neediest, dcGross } from './game.ts';
const mk = newGame(); mk.zone = 9;
assert.ok(Math.abs(shares(mk, 'card').reduce((a, x) => a + x.share, 0) - 1) < 1e-9);
const s1 = shares(mk, 'card')[0].share; mk.biz.price.card = 0.7; assert.ok(shares(mk, 'card')[0].share > s1);
mk.biz.price.card = 1; const m1 = saleMult(mk, 'card'); mk.biz.brand = 95; assert.ok(saleMult(mk, 'card') > m1);
// executives: hire a real CTO, research earns more; max traits sets every skill to 100
mk.cash = 1e10; const cto = candidates(mk, 'cto')[0];
const rp0 = rpRateOf(mk); assert.equal(hire(mk, cto), ''); assert.ok(rpRateOf(mk) > rp0 || mk.lab + mk.dc === 0);
assert.equal(maxTraits(mk, 'cto'), ''); assert.equal(mk.biz.execs.cto!.sk.tech, 100);
// AI models: need lab GPUs, then train and release with a name
mk.biz.autoTrain = false; assert.notEqual(train(mk, 's', true), ''); mk.lab = 4; assert.equal(train(mk, 's', true), '');
for (let i = 0; i < 200 && mk.biz.training; i++) tick(mk, 1);
assert.equal(mk.biz.models.length, 1); assert.ok(mk.biz.models[0].open && mk.biz.models[0].name.length > 2);
// the lab trains and releases models by itself once it has the GPUs and cash
{ const al = newGame(); al.zone = 9; al.lab = 4; al.cash = 1e10; tick(al, 1); assert.equal(al.biz.models.length + (al.biz.training ? 1 : 0), 0, 'no CTO, no training'); hire(al, candidates(al, 'cto')[0]); al.cash = 1e8; for (let i = 0; i < 300 && al.biz.models.length < 2; i++) { al.fin.revPS = 1e4; tick(al, 1); }
  assert.ok(al.biz.models.length >= 2, 'auto release'); assert.ok(!al.biz.models[0].open, 'closed first');
  const { nextOpen, autoPlan } = await import('./biz.ts'); al.biz.models = [{ name: 'A', size: 'x', open: false, q: 99 }];
  assert.ok(nextOpen(al), 'closed leads: train open next'); al.biz.models.push({ name: 'B', size: 'x', open: true, q: 99 });
  assert.match(autoPlan(al), /paused/, 'both lead: stop training');
  const off = newGame(); off.zone = 9; off.lab = 4; off.cash = 1e8; off.biz.autoTrain = false; off.fin.revPS = 1e4; tick(off, 1); assert.equal(off.biz.training, null); }
// world market: you sell your share of real demand while the section works; upgrades supply more
{ const { worldSales } = await import('./biz.ts'); const w = newGame(); w.zone = 3;
  assert.equal(worldSales(w, 'chip'), 0, 'idle section sells nothing'); w.st.dicer.t = 0.1; const a = worldSales(w, 'chip'); assert.ok(a > 0);
  w.up.dicer = 3; assert.ok(worldSales(w, 'chip') > a * 10, 'upgrades supply more'); const c = w.cash; tick(w, 1); assert.ok(w.cash > c); }
// product knowledge: a licence makes you the quality leader; study spends research points; net worth counts shares held
{ const { buyLicence, study, quality, bestRival, knowGap } = await import('./biz.ts'); const { companyValue, buyStock } = await import('./finance.ts');
  const k = newGame(); k.zone = 3; k.cash = 1e12; assert.ok(knowGap(k, 'card') > 0); assert.equal(buyLicence(k, 'card'), '');
  assert.ok(quality(k, 'card') > bestRival(k, 'card')!.q, 'licence beats the best rival'); assert.equal(knowGap(k, 'card'), 0);
  k.rp = 1e6; assert.equal(study(k, 'chip'), ''); assert.equal(k.biz.know!.chip, 5);
  const v = companyValue(k); buyStock(k, 'NVDA', 1e9); assert.ok(Math.abs(companyValue(k) - v) < 1e7, 'buying shares keeps net worth'); }
// the CTO licenses IP to keep every product on top
{ const { plan } = await import('./execs.ts'); const c = newGame(); c.zone = 3; c.cash = 1e12; hire(c, candidates(c, 'cto')[0]); c.biz.execs.cto!.budget = 0.5;
  const ip = plan(c, 'cto').filter(d => d.act[0] === 'ip'); assert.ok(ip.length >= 3, 'CTO proposes IP licences'); }
{ const { buyLicence, quality, bestRival } = await import('./biz.ts'); const { financeHtml, marketHtml } = await import('./bizui.ts'); const c = newGame(); c.zone = 9; c.cash = 1e12; c.dc = 10;
  assert.ok(marketHtml(c).includes('data-ip="compute"'), 'cloud has an IP licence'); assert.equal(buyLicence(c, 'compute'), ''); assert.ok(quality(c, 'compute') > bestRival(c, 'compute')!.q); void financeHtml; }
// research builds IP and raises the knowledge cap; leading earns royalties; rivals launch new products each year
{ const { knowCap, knowOf, royalty, buyLicence, bizTick, bestRival } = await import('./biz.ts'); const { buyResearch } = await import('./game.ts');
  const r = newGame(); r.zone = 9; r.cash = 1e15; r.rp = 1e9; r.fin.day = 365 * 12; const cap = knowCap(r, 'chip');
  assert.ok(buyResearch(r, 'gpu')); assert.equal(knowCap(r, 'chip'), cap + 10); assert.equal(knowOf(r, 'chip'), 10);
  r.st.dicer.t = 1; buyLicence(r, 'chip'); assert.ok(royalty(r, 'chip') > 0, 'the leader earns royalties');
  const q0 = bestRival(r, 'chip')!.q; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647; r.biz.ry = 2000; for (let i = 0; i < 20 && (r.biz.rgen?.chip ?? 0) === 0; i++) { r.biz.ry = 2000; bizTick(r, 0, rnd, 0); } // seeded: the same rival launches every run
  assert.ok(bestRival(r, 'chip')!.q > q0, 'rivals improve');
  const { shares: sh } = await import('./biz.ts'); r.biz.know = { ...r.biz.know, ai: 102 }; r.biz.models = [{ name: 'x', size: 'x', open: false, q: 99 }]; r.biz.price.ai = 2; r.biz.brand = 100; r.biz.mkt = 4;
  const { ceoPrice } = await import('./execs.ts'); const cp = ceoPrice(r, 'ai'); assert.ok(cp.top && cp.p >= 0.5 && cp.p <= 2, 'the CEO keeps the lead');
  r.biz.price.ai = cp.p; const top = sh(r, 'ai'); assert.ok(top[0].share > Math.max(...top.slice(1).map(x => x.share)));
  const { synergy } = await import('./game.ts'); const { quality: qq } = await import('./biz.ts'); const q1 = qq(r, 'card'); r.zone = 15;
  assert.ok(synergy(r, 'memfab') > 0 && qq(r, 'card') > q1, 'your own HBM makes better cards');
  r.biz.price.ai = 2; const ai = sh(r, 'ai'); assert.ok(ai[0].share >= Math.max(...ai.slice(1).map(x => x.share)), 'the best model wins the most API buyers even at 2× price'); assert.ok(r.biz.execLog[0].includes('📰')); }
// sub-systems: a speed level makes the section faster; the power level lifts the data centre's megawatt limit
mk.biz.sub = {}; // the CTO may have maxed these systems already
const t1 = cycleTime(mk, 'litho'); assert.ok(buySub(mk, 'litho', 'source')); assert.ok(cycleTime(mk, 'litho') < t1);
assert.ok(subCost(mk, 'litho', 'source') > 0);
mk.dc = 50000; const p1 = dcPower(mk); assert.ok(p1.throttle < 1 && p1.mw > 0);
{ const h = newGame(); h.dc = 8_935_503; h.res.gpu = 5; h.biz.sub['dc.power'] = 25; h.biz.sub['dc.cool'] = 10; assert.equal(dcPower(h).throttle, 1, 'power Lv 25 runs ~9M Blackwell GPUs at full speed'); }
const g1 = dcGross(mk); assert.ok(buySub(mk, 'dc', 'power')); assert.ok(dcGross(mk) > g1);
// smart robots: go where output piles up and the next step is short
const sr = newGame(); sr.zone = 2; sr.st.arch.out = 1; sr.st.dicer.out = 30;
assert.equal(bestJob(sr), 'dicer'); assert.equal(neediest(sr, 'pwafer'), 'dicer');
{ const h = newGame(); h.zone = 9; h.dc = 50; assert.equal(neediest(h, 'card'), 'pcline', 'a starved production line gets cards first');
  h.st.pcline.inbox.card = 99; assert.equal(neediest(h, 'card'), 'lab', 'then an empty lab'); h.lab = 50; h.fin.day = 365 * 20;
  const { researchOpen } = await import('./game.ts'); if (!researchOpen(h)) assert.equal(neediest(h, 'card'), 'dc', 'nothing to research: spare cards earn rent'); h.lab = 5; assert.equal(neediest(h, 'card', 1), researchOpen(h) ? 'lab' : 'dc'); }
console.log('business checks passed');
function rpRateOf(x: Game) { x.lab = Math.max(x.lab, 1); return rpRate(x); }

// every business screen renders for a late-game company (smoke test)
import { marketHtml, talentHtml, stationExtras } from './bizui.ts';
const ui = newGame(); ui.zone = 9; ui.dc = 2000; ui.lab = 600; ui.cash = 1e12;
ui.biz.models.push({ name: 'Nova-1 Pro', size: 'l', open: false, q: 85 });
assert.ok(marketHtml(ui).includes('NVIDIA') && talentHtml(ui).includes('Jensen Huang'));
for (const k of KEYS) assert.ok(stationExtras(ui, k).includes('Upgrade the systems'));
assert.ok(stationExtras(ui, 'dc').includes('PUE') && stationExtras(ui, 'lab').includes('Leaderboard'));
console.log('screens render');

// time and finance: the calendar moves, research waits for its year, loans charge interest, VC and IPO raise cash
import { dateText, borrow, raise, goPublic, buyStock, sellStock, companyValue, ROUNDS } from './finance.ts';
const fn = newGame(); assert.equal(dateText(fn), 'Jan 2017');
fn.rp = 1e9; fn.cash = 1e9; assert.ok(!buyResearch(fn, 'gpu')); // Ampere is not out in 2017
fn.fin.day = 365 * 3.5; assert.ok(buyResearch(fn, 'gpu'));
const fv = newGame(); fv.cash = 1e6; assert.equal(borrow(fv, 0), ''); const d0 = fv.fin.debt; assert.ok(d0 > 0);
fv.cash = 0; tick(fv, 30); assert.ok(fv.fin.debt > d0); // unpaid interest adds to the debt
const vc = newGame(); vc.cash = 5e5; const c0v = vc.cash; assert.equal(raise(vc), ''); assert.ok(vc.cash > c0v && vc.fin.stake < 1 && vc.fin.round === 1);
assert.ok(ROUNDS.length === 5);
const ip = newGame(); ip.cash = 2e9; assert.ok(companyValue(ip) >= 1e9); assert.equal(goPublic(ip), ''); assert.ok(ip.fin.ipo && ip.fin.stake < 1);
{ const { stockCap, stockPE } = await import('./finance.ts'); const { financeHtml } = await import('./bizui.ts'); const z = newGame();
  assert.equal(stockCap(z, 'NVDA'), 57e9); assert.equal(stockPE(z, 'NVDA'), 55);
  const html = financeHtml(z); assert.ok(html.includes('data-ssort="pe"') && html.includes('Rich list') && html.includes('Jensen Huang')); }
assert.equal(buyStock(ip, 'NVDA', 1e6), ''); assert.ok(ip.fin.stocks.NVDA.sh > 0); assert.equal(sellStock(ip, 'NVDA'), ''); assert.equal(ip.fin.stocks.NVDA.sh, 0);
// quantum and future tech: real milestones open in their years, FUTURE tiers much later
import { resYear, RESEARCH } from './game.ts';
const qn = newGame(); qn.rp = 1e15; qn.cash = 1e15;
assert.ok(buyResearch(qn, 'quantum')); assert.ok(!buyResearch(qn, 'quantum'), 'quantum advantage waits for 2019');
qn.fin.day = 365 * 2.1; assert.ok(buyResearch(qn, 'quantum'));
assert.ok(resYear('quantum', RESEARCH.quantum.tiers.length - 1) > 2060 && resYear('future', 2) === 2028);
console.log('finance checks passed');

// executive powers: a CEO allowed to act invests in stocks; a CTO allowed to act reinvests in upgrades
import { candidates as candOf, hire as hireExec } from './biz.ts';
const pw = newGame(); pw.zone = 9; pw.cash = 1e9;
hireExec(pw, candOf(pw, 'ceo')[0]); pw.biz.execs.ceo!.power = 'act'; pw.biz.execs.ceo!.budget = 0.25;
hireExec(pw, candOf(pw, 'cto')[0]); pw.biz.execs.cto!.power = 'act'; pw.biz.execs.cto!.budget = 0.1;
for (let i = 0; i < 40; i++) tick(pw, 1);
assert.ok(Object.values(pw.fin.stocks).some(s => s.sh > 0), 'CEO bought shares');
assert.ok(Object.values(pw.biz.sub).some(v => v > 0), 'CTO upgraded a system');
assert.ok(pw.biz.execLog.length > 0);
// HQ: an executive without power to act sends decisions for approval instead
import { apply as applyDec, setPower } from './execs.ts';
const hq = newGame(); hq.zone = 9; hq.cash = 1e9; hireExec(hq, candOf(hq, 'cto')[0]); hq.biz.execs.cto!.power = 'advise';
for (let i = 0; i < 40; i++) tick(hq, 1);
assert.ok(!Object.values(hq.biz.sub).some(v => v > 0), 'an advising CTO does nothing alone');
const props = hq.biz.proposals.filter(d => d.act[0] === 'sub'); assert.ok(props.length > 0);
assert.ok(applyDec(hq, props[0]) && Object.values(hq.biz.sub).some(v => v > 0), 'approved decision is carried out');
{ const n = hq.biz.proposals.filter(d => d.role === 'cto').length; assert.ok(n > 0);
  assert.ok(setPower(hq, 'cto', 'act').length > 0 && !hq.biz.proposals.some(d => d.role === 'cto'), 'giving power carries out the waiting decisions'); }
console.log('executive power checks passed');
// IPO terms and listing a division
import { listDivision, takePrivate, outside, ipoCash } from './finance.ts';
const ip2 = newGame(); ip2.cash = 2e9; const big = ipoCash(ip2, 0.25, 1); assert.ok(big > ipoCash(ip2, 0.1, 1) && ipoCash(ip2, 0.1, 1.15) > ipoCash(ip2, 0.1, 0.85));
assert.equal(goPublic(ip2, 0.25, 1), ''); assert.ok(Math.abs(ip2.fin.stake - 0.75) < 1e-9);
const dv = newGame(); dv.zone = 9; assert.notEqual(listDivision(dv, 'pc', 0.25), ''); // no sales yet
dv.fin.divRev.pc = 1000; const c1 = dv.cash; assert.equal(listDivision(dv, 'pc', 0.25), ''); assert.ok(dv.cash > c1 && outside(dv, 'pc') === 0.25);
assert.notEqual(listDivision(dv, 'pc', 0.49), ''); // must keep 51%
dv.cash = 1e12; assert.equal(takePrivate(dv, 'pc'), ''); assert.equal(outside(dv, 'pc'), 0);
import { financeHtml } from './bizui.ts';
assert.ok(financeHtml(ip).includes('NVDA') && financeHtml(newGame()).includes('Seed'));
// the books: sales and costs reach the income statement, and a quarter closes into the history
import { opIncome, revenueOf } from './finance.ts';
const bk = newGame(); bk.cash = 1e6; sell(bk, ['card']); tick(bk, 1);
assert.ok(revenueOf(bk.fin.books) > 0 && opIncome(bk.fin.books) <= revenueOf(bk.fin.books));
bk.fin.day = 95; tick(bk, 0.01); assert.equal(bk.fin.stmts.length, 1);
assert.ok(financeHtml(bk).includes('Income statement') && financeHtml(bk).includes('Balance sheet'));
console.log('finance screen renders');
// your listed company appears in the stocks table
{ const { financeHtml } = await import('./bizui.ts'); const ip3 = newGame(); ip3.cash = 2e9; goPublic(ip3); assert.ok(financeHtml(ip3).includes('data-fin="buyback"') && /<tr class="me">/.test(financeHtml(ip3)), 'own stock listed'); }
// world events change demand for a year
{ const { evMul, EVENTS } = await import('./biz.ts'); const { marketHtml } = await import('./bizui.ts'); const e = newGame();
  assert.equal(evMul(e, 'card'), 1); e.biz.ev = EVENTS.findIndex(x => x.m.card === 1.6); assert.equal(evMul(e, 'card'), 1.6);
  e.biz.ev = 0; assert.equal(evMul(e, 'chip'), 0.8); assert.ok(marketHtml(e).includes('Recession')); }
// space, body augmentation, cybersecurity and biotech sections have markets, rivals and quality
{ const { quality, shares, MARKET } = await import('./biz.ts'); const sp = newGame(); sp.zone = 18;
  for (const it of ['engine', 'booster', 'sat', 'satnet', 'implant', 'bionic', 'cyber', 'drug'] as const) {
    assert.ok(MARKET[it] && quality(sp, it) > 0.5 && shares(sp, it).length > 2 && Number.isFinite(shares(sp, it)[0].share), it); } }
{ const { logo, inkOn } = await import('./bizui.ts'); assert.equal(inkOn('#b6ff00'), '#0a0d12'); assert.equal(inkOn('#14161a'), '#fff'); assert.ok(logo('X Co', { icon: 'hex', color: '#1d4ed8' }).includes('class="mark"'), 'mark logo'); assert.ok(logo('X Co', { icon: '🔥', color: '#1d4ed8' }).includes('XC'), 'old emoji falls back to initials'); console.log('logo checks passed'); }
{ const { shopAct, ordersPS } = await import('./shop.ts'); const o = newGame(); o.zone = 9; o.cash = 1e9;
  assert.equal(o.shop.lvl, 0); o.st.assembly.out = 50; tick(o, 1); assert.equal(o.st.assembly.out, 50, 'closed store sells nothing');
  shopAct(o, 'site'); shopAct(o, 'list:card'); assert.ok(o.shop.lvl as number === 1 && o.shop.list.card);
  const c0 = o.cash; for (let i = 0; i < 100; i++) tick(o, 0.1);
  const n = 50 - o.st.assembly.out; assert.ok(n >= Math.floor(ordersPS(o.shop) * 10) - 1 && n > 0 && o.shop.sold === n && o.cash > c0, 'online orders take stock and pay');
  o.st.assembly.out = 0; for (let i = 0; i < 50; i++) tick(o, 0.1); assert.ok(o.st.assembly.out >= 0 && (o.shop.acc.card ?? 0) < 1, 'no stock: orders lost, never negative');
  assert.equal(loadGame({ cash: 5 } as never).shop.lvl, 0, 'old saves get a closed store'); console.log('online store checks passed'); }
{ const { storePlan, applyStore } = await import('./shop.ts'); const p = newGame(); p.zone = 9; p.cash = 1e12; p.shop.lvl = 1;
  p.st.mobo.inbox = {}; p.st.mobo.out = 0; // motherboards need microcontrollers: none in the SMT line yet
  const d = storePlan(p, 1e12), mcu = d.find(x => x.act[0] === 'list' && x.act[1] === 'mobo');
  assert.ok(mcu && mcu.act[0] === 'list' && mcu.act[2] === true, 'nothing uses motherboards but the PC line: list them');
  const pcN = d.find(x => x.act[0] === 'list' && x.act[1] === 'pc'); assert.ok(pcN && pcN.act[0] === 'list' && pcN.act[3] === 0, 'gaming PCs: nothing of ours uses them, keep none back');
  p.shop.list.card = true; p.shop.reserve.card = 10; p.st.assembly.out = 10; p.shop.acc.card = 0.9; tick(p, 1);
  assert.equal(p.st.assembly.out, 10, 'store never sells into the reserve');
  p.shop.asked.pc = 20; p.shop.lost.pc = 15; p.st.pcline.inbox = { mobo: 9, cpu: 9, card: 9 }; p.shop.list.pc = true; const lv = p.up.pcline;
  const up = storePlan(p, 1e12).find(x => x.act[0] === 'up' && x.act[1] === 'pcline'); assert.ok(up, 'unfilled PC orders: upgrade the PC line');
  assert.ok(applyStore(p, up!.act) && p.up.pcline === lv + 1); console.log('CEO store checks passed'); }
{ const { storePlan, applyStore, itemRate } = await import('./shop.ts'); const { SUBS, SUB_MAX } = await import('./biz.ts');
  const q = newGame(); q.zone = 99; q.shop.lvl = 1; q.shop.list.glasses = true; q.shop.asked.glasses = 100; q.shop.lost.glasses = 90; q.st.xr.inbox = { soc: 99, mcu: 99 } as never;
  q.up.xr = 10; q.cash = 1e15; const sub = storePlan(q, 1e15).find(x => x.act[0] === 'sub'); assert.ok(sub && sub.act[1] === 'xr', 'maxed section: buy its speed/yield sub-upgrade');
  for (const x of SUBS.xr) q.biz.sub[`xr.${x.id}`] = SUB_MAX; const pr = storePlan(q, 1e15).find(x => x.act[0] === 'price');
  assert.ok(pr && pr.act[0] === 'price' && pr.act[2] === 1.35, 'nothing left to upgrade: raise the online price'); const base = itemRate(q, 'glasses'); applyStore(q, pr!.act);
  assert.ok(itemRate(q, 'glasses') < base, 'dearer means fewer orders'); console.log('CEO demand checks passed'); }
{ const { whCap, whStock, neediest, drop: dropIt } = await import('./game.ts'); const w = newGame(); w.zone = 9; w.cash = 1e12;
  assert.equal(neediest(w, 'pc'), null, 'store closed: surplus PCs go to the dock');
  w.shop.lvl = 1; w.shop.list.pc = true; assert.equal(neediest(w, 'pc'), 'warehouse', 'listed surplus goes to the warehouse');
  w.shop.list.card = true; assert.notEqual(neediest(w, 'card'), 'warehouse', 'cards still go to the data centre / lab / PC line first');
  const carry: Item[] = ['pc', 'pc']; assert.ok(dropIt(w, 'warehouse', carry) && whStock(w) === 1);
  w.st.warehouse.inbox.pc = whCap(w); assert.equal(dropIt(w, 'warehouse', carry), null, 'a full warehouse takes no more');
  w.st.pcline.out = 0; w.shop.acc.pc = 0.99; tick(w, 1); assert.ok(whStock(w) < whCap(w) && w.shop.sold > 0, 'online orders ship from the warehouse'); console.log('warehouse checks passed'); }
{ const { outMul } = await import('./game.ts'); const pm = newGame(); pm.zone = 9; pm.up.pcline = 4; assert.equal(outMul(pm, 'pcline'), 5, 'every section scales output like the GPU lines'); assert.equal(outMul(pm, 'dc'), 1); pm.st.pcline.inbox = { mobo: 1, cpu: 1, card: 1 }; for (let i = 0; i < 40; i++) tick(pm, 0.1); assert.equal(pm.st.pcline.out, 5, 'one set of parts makes 5 PCs at Lv 5'); console.log('productivity checks passed'); }
{ const { price: pr, TRACKS, RESEARCH } = await import('./game.ts'); const r2 = newGame(); r2.zone = 99; r2.cash = 1e15; r2.rp = 1e9; r2.fin.day = 365 * 9; for (const t of ['mobile', 'net', 'auto', 'space', 'bio', 'logistics'] as const) assert.ok(TRACKS.includes(t) && RESEARCH[t].tiers.length >= 7, t); const b0 = pr(r2, 'booster'), s0 = pr(r2, 'soc'), d0 = pr(r2, 'drug'); assert.ok(buyResearch(r2, 'space') && buyResearch(r2, 'mobile') && buyResearch(r2, 'bio')); assert.ok(pr(r2, 'booster') > b0 && pr(r2, 'soc') > s0 && pr(r2, 'drug') > d0, 'new tracks raise their products'); assert.equal(loadGame({ res: { gpu: 2 } } as never).res.space, 0, 'old saves start new tracks at tier 1'); console.log('new research checks passed'); }
{ const { PRICE_TRACKS, SELLABLE: SL, TRACKS: TR, secRP, rpRate: rr } = await import('./game.ts'); for (const it of SL) assert.ok(PRICE_TRACKS[it]?.length, `research raises the ${it} price`); for (const t of ['pack', 'mem', 'equip', 'eda', 'cloud', 'games', 'security'] as const) assert.ok(TR.includes(t), t); const sr = newGame(); assert.ok(secRP(sr) > 0, 'section R&D earns points from the start'); sr.up.arch = 4; assert.ok(secRP(sr) > 0.05 && rr(sr) >= secRP(sr)); console.log('research coverage checks passed'); }
{ const { TRACKS: T3, RESEARCH: R3, price: p3 } = await import('./game.ts'); for (const t of ['os', 'apps', 'data', 'asic', 'devtools', 'systems'] as const) assert.ok(T3.includes(t) && R3[t].tiers.length === 7, t); const q3 = newGame(); q3.zone = 99; q3.cash = 1e15; q3.rp = 1e9; q3.fin.day = 365 * 9; const a0 = p3(q3, 'app'); assert.ok(buyResearch(q3, 'apps') && p3(q3, 'app') > a0, 'apps research raises AI software price'); console.log('cpu-vs-gpu ladder checks passed'); }
{ const { financeHtml: fh } = await import('./bizui.ts'); const pz = newGame(); pz.fin.ipo = { px: 100, shares: 1e6 } as never; pz.fin.opPS = 1000; pz.fin.speed = 0; assert.ok(fh(pz).includes('<td>274.0</td>'), 'own P/E = cap / a year of profit, not 0 at 1x speed'); console.log('own P/E check passed'); }
{ const G = await import('./game.ts'); const B = await import('./biz.ts'); const F = await import('./finance.ts'); const P = await import('./process.ts'); const ns = G.newGame(); ns.zone = 20; assert.equal(G.ZONES.length, 21); for (const k of ['phonefab', 'laptopline', 'dronefab', 'serverfab', 'solarfab', 'batteryfab', 'reactor', 'robotaxi'] as const) { const it = G.STATIONS[k].makes!; assert.ok(G.SELLABLE.includes(it) && B.MARKET[it] && B.RIVALS[it]?.length && B.SUBS[k].length === 3 && G.PRICE_TRACKS[it]?.length && P.PROCESSES[P.STATION_INFO[k].proc] && Object.values(F.DIVS).some(d => d.items.includes(it)) && Number.isFinite(B.shares(ns, it)[0].share), k); } const r0 = G.secRP(ns); ns.up.reactor = 5; assert.ok(G.secRP(ns) > r0 + 50, 'upgrading a late section adds real research points'); console.log('new sections checks passed'); }
{ const G = await import('./game.ts'); const ug = G.newGame(); ug.cash = 1e12; ug.zone = 18; const rp0 = ug.rp; assert.ok(G.payUnlock(ug, 1e12) && ug.zone === 19 && ug.rp - rp0 === G.ZONES[19].cost / 1000, 'unlocking a sector brings research points'); const rp1 = ug.rp, c = G.upCost(ug, 'phonefab'); assert.ok(G.buyUpgrade(ug, 'phonefab') && ug.rp - rp1 === Math.round(c / 1000), 'section upgrades bring research points'); const rp2 = ug.rp; G.buyUpgrade(ug, 'speed'); assert.equal(ug.rp, rp2, 'walk speed is not a section'); console.log('addition RP checks passed'); }
{ const G = await import('./game.ts'); for (const t of ['phones', 'laptops', 'drones', 'servers', 'batteries', 'nuclear', 'robotaxi', 'xr', 'iot', 'agents', 'streaming'] as const) assert.ok(G.TRACKS.includes(t) && G.RESEARCH[t].tiers.length === 7, t); for (const k of ['phonefab', 'laptopline', 'dronefab', 'serverfab', 'batteryfab', 'reactor', 'robotaxi', 'xr', 'mcufab', 'soft', 'stream'] as const) { const it = G.STATIONS[k].makes!; assert.ok((G.PRICE_TRACKS[it] ?? []).length >= 2, k); } console.log('sector research tracks checks passed', G.TRACKS.length); }
{ const G = await import('./game.ts'); const E = await import('./execs.ts'); const B = await import('./biz.ts'); const ct = G.newGame(); ct.zone = 8; ct.cash = 1e12; ct.biz.execs.cto = { ...B.candidates(ct, 'cto')[0], power: 'act', budget: 0.5 } as never; ct.biz.execMonth = -1; const lg = E.execTick(ct); const lvls = Object.values(ct.biz.sub).reduce((a, b) => a + b, 0); assert.ok(lvls > 6 && ct.biz.sub['pcline.cells'] > 0, 'the CTO upgrades every section, many levels a month'); assert.equal(lg.filter(l => l.startsWith('CTO: Upgraded')).length, 1, 'one summary line'); assert.ok(ct.biz.ctoUps && ct.biz.ctoUps.n === lvls && ct.biz.ctoUps.secs.some(([s]) => s === 'Gaming PC assembly') && ct.biz.ctoUps.spent > 0, 'HQ gets the CTO upgrade list'); console.log('CTO upgrade checks passed', lvls); }
{ const G = await import('./game.ts'); const E = await import('./execs.ts'); const B = await import('./biz.ts'); const ls = G.newGame(); ls.zone = 9; ls.cash = 1e9; ls.dc = 1000; ls.lab = 3000; ls.biz.execs.ceo = { ...B.candidates(ls, 'ceo')[0], power: 'act', budget: 0.1 } as never; ls.rp = 1e15; for (const d of E.plan(ls, 'ceo').filter(d => d.act[0] === 'labShare' || d.act[0] === 'toDc')) E.apply(ls, d); assert.ok(ls.biz.labShare === 0.05 && ls.lab === G.LAB_KEEP && ls.dc === 2976, 'plenty of points: lab GPUs earn rent'); assert.equal(G.cardSink(ls), 'dc'); ls.rp = 0; ls.fin.day = 365 * 9; for (const d of E.plan(ls, 'ceo').filter(d => d.act[0] === 'labShare')) E.apply(ls, d); assert.equal(ls.biz.labShare, 0.5, 'short of points: half to the lab'); console.log('CEO lab GPU checks passed'); }
{ const G = await import('./game.ts'); const cb = G.newGame(); cb.zone = 3; cb.up.bots = 40; assert.equal(G.dcBots(cb), 0, 'no data centre yet'); cb.zone = 4; assert.equal(G.dcBots(cb), 8, 'a fifth by default'); cb.dcBots = 99; assert.equal(G.dcBots(cb), 40, 'never more than the fleet'); cb.dcBots = 0; assert.equal(G.dcBots(cb), 0); console.log('data centre robot checks passed'); }
{ const G = await import('./game.ts'); const bw = G.newGame(); bw.cash = 1e15; bw.zone = 3; assert.ok(!G.upAvailable(bw, 'bwHbm'), 'opens once card assembly reaches level 20'); bw.up.assembly = 20; assert.ok(G.upAvailable(bw, 'bwHbm')); assert.equal(G.UPGRADES.assembly.max, 40); const m0 = G.outMul(bw, 'assembly'), c0 = G.runCost(bw, 'assembly'); assert.ok(G.buyUpgrade(bw, 'bwHbm')); assert.equal(G.outMul(bw, 'assembly'), m0 + 1); assert.ok(G.runCost(bw, 'assembly') < c0); const E = await import('./execs.ts'); const B = await import('./biz.ts'); bw.biz.execs.cto = { ...B.candidates(bw, 'cto')[0], power: 'act', budget: 0.5 } as never; const lv = bw.up.bwHbm; for (const d of E.plan(bw, 'cto').filter(d => d.act[0] === 'upgrade')) E.apply(bw, d); assert.equal(bw.up.bwHbm, lv + 1, 'the CTO brings HBM in-house'); console.log('backward integration checks passed'); }
{ const G = await import('./game.ts'); const ic = G.newGame(); ic.zone = 3; ic.up.assembly = 26; assert.equal(G.inCap(ic, 'assembly'), 60 * 27, 'card assembly at Lv 26 stocks 27x the chips'); console.log('input bin checks passed'); }
{ const F = await import('./finance.ts'); const E = await import('./execs.ts'); const B = await import('./biz.ts'); const o = newGame(); o.cash = 1e13; o.fin.buyPct = 0.05; assert.equal(F.buyPct(o, 'INTC'), ''); assert.ok(Math.abs(F.ownPct(o, 'INTC') - 0.05) < 0.001, 'buys 5% of Intel'); o.fin.buyPct = 1; F.buyPct(o, 'INTC'); assert.ok(F.ownPct(o, 'INTC') <= 1 + 1e-9 && F.ownPct(o, 'INTC') > 0.999, 'never past 100%'); o.biz.execs.ceo = { ...B.candidates(o, 'ceo')[0], power: 'act', budget: 0.5 } as never; assert.ok(!E.plan(o, 'ceo').some(d => (d.act[0] === 'sell' || d.act[0] === 'buy') && d.act[1] === 'INTC'), 'the CEO leaves your purchase alone'); console.log('own stake checks passed'); }
{ const F = await import('./finance.ts'); const c = newGame(); c.cash = 1e15; F.buyStock(c, 'AMD', 1e15); assert.ok(F.ownPct(c, 'AMD') <= 1 + 1e-9, 'a CEO buy stops at 100%'); c.fin.stocks.AMD.sh = F.sharesOut('AMD') * 7.759; const cash = c.cash; F.finTick(c, 0.01, () => 0.5); assert.ok(Math.abs(F.ownPct(c, 'AMD') - 1) < 1e-9 && c.cash > cash, 'an old 775% holding is cut to 100% and the excess sold'); console.log('100% cap checks passed'); }
{ const F = await import('./finance.ts'); const c = newGame(); c.cash = 1e12; F.syncCos(c); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  let co = null; for (let i = 0; i < 20 && !co; i++) co = F.spawnCo(c, r);
  assert.ok(co && F.STOCKS.includes(co) && c.fin.news === co.co, 'a startup lists and is announced');
  assert.equal(F.buyPct(c, co.sym), '', 'you can buy into it'); assert.ok(F.ownPct(c, co.sym) > 0, 'and own part of it');
  const d = newGame(); F.syncCos(d); assert.ok(!F.STOCKS.includes(co), 'another game does not see it');
  F.syncCos(c); assert.ok(F.STOCKS.includes(co), 'it comes back with its own game'); F.syncCos(d);
  console.log('new company checks passed'); }

{ // smarter robots: a stopped line first, online stock left for orders, the warehouse is not production
  const G = await import('./game.ts'), S = await import('./shop.ts'); const s = G.newGame(); s.zone = 20;
  for (const k of G.KEYS) if (G.STATIONS[k].makes) for (const i of Object.keys(G.STATIONS[k].needs) as (keyof typeof s.st.pcline.inbox)[]) s.st[k].inbox[i] = G.inCap(s, k) * 0.5;
  s.st.dronefab.inbox.mcu = 0; for (let t = 0; t < 5; t++) assert.equal(G.neediest(s, 'mcu', t), 'dronefab', 'the empty drone line gets microcontrollers first');
  s.shop.lvl = 1; s.shop.list.pc = true; s.st.pcline.out = 5; s.st.warehouse.inbox.glasses = G.whCap(s); s.st.stream.inbox.pc = G.inCap(s, 'stream'); // the streaming studio is stocked
  for (const k of G.KEYS) if (k !== 'pcline') s.st[k].out = 0;
  assert.notEqual(G.bestJob(s), 'pcline', 'PCs stay at the line for online orders');
  const pc = S.storePlan(s, 0).find(d => d.act[0] === 'list' && d.act[1] === 'pc'); assert.ok(!pc || pc.act[3] === 0, 'no PCs held back for production');
  console.log('smart robot checks passed'); }
{ // missions: contracts, decisions, milestones
  const M = await import('./missions.ts'), G = await import('./game.ts');
  const half = () => 0.5;
  const c = newGame(); c.zone = 1; c.miss.rate.mask = 1; c.st.arch.out = 0;
  const o = M.makeOffer(c, half)!; assert.ok(o && o.it === 'mask' && o.n > 0 && o.n <= o.left / 2, 'half of production can fill it in time');
  c.miss.offers = [o]; M.missionAct(c, 'take:mask'); assert.equal(c.miss.deals.length, 1);
  c.st.arch.out = 10; M.noteMade(c, 'mask', 10); assert.ok(o.got === 5 && c.st.arch.out === 5, 'half goes to the contract');
  c.cash = 0; c.st.arch.out = o.n; const earned = c.earned; M.missionAct(c, 'ship:mask');
  assert.ok(c.cash === o.pay && c.st.arch.out === 5 && c.miss.streak === 1 && c.earned === earned, 'paid once, only what was needed is shipped, not counted as recurring revenue');
  assert.ok(Math.abs((c.fin.books.oneoff ?? 0) - o.pay) < 1e-6, 'booked');
  c.miss.deals = [{ ...o, got: 0, left: 1 }]; c.cash = 5; M.missionTick(c, 2, half); assert.ok((c.miss.deals.length as number) === 0 && (c.miss.streak as number) === 0 && (c.cash as number) === 0, 'late: streak lost, the penalty never puts cash below zero');
  M.DECISIONS.forEach((d, i) => d.opts.forEach((_, j) => [0, 0.99].forEach(r => {
    const g2 = newGame(); g2.cash = 1e6; g2.miss.ask = { i, left: 9 }; assert.equal(M.decide(g2, j, () => r), ''); assert.ok(g2.miss.ask === null && g2.cash >= 0 && g2.miss.askT > 0); })));
  for (const d of M.DECISIONS) assert.ok(!d.opts[d.opts.length - 1].cost, 'the option nobody chose is always affordable');
  const f = newGame(); const t0 = G.cycleTime(f, 'arch'), p0 = G.basePrice(f, 'mask') * saleMult(f, 'mask'); f.miss.fx = [{ kind: 'speed', m: 2, left: 1, t: '' }, { kind: 'sales', m: 2, left: 1, t: '' }];
  assert.ok(Math.abs(G.cycleTime(f, 'arch') - t0 / 2) < 1e-9 && Math.abs(G.basePrice(f, 'mask') * saleMult(f, 'mask') - p0 * 2) < 1e-9); M.missionTick(f, 2, half); assert.equal(f.miss.fx.length, 0, 'effects wear off');
  const z = newGame(); z.zone = 4; assert.ok(M.attention(z)); M.missionAct(z, 'claim:z4'); const cash = z.cash; M.missionAct(z, 'claim:z4'); assert.ok(cash > 0 && z.cash === cash, 'a milestone pays once');
  M.missionAct(z, 'claim:z20'); assert.equal(z.cash, cash, 'and only when reached');
  const old = loadGame({ cash: 5 } as never); assert.equal(old.miss.deals.length, 0, 'old saves get missions');
  const run = newGame(); run.zone = 3; run.cash = 1e5; let sd = 9; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 6000; i++) { tick(run, 0.1, rnd); run.st.arch.out = Math.min(run.st.arch.out, 5); } // someone keeps hauling
  assert.ok(run.miss.offers.length > 0 && run.miss.seen.length > 0, 'ten minutes of play bring offers and decisions'); assert.ok(M.missionsHtml(loadGame(JSON.parse(JSON.stringify(run)))).includes('Sign'));
  const e = newGame(); e.zone = 7; e.miss.offerT = 99; e.miss.askT = 99; const ofr = (it: Item, pay: number, hard = false) => ({ who: 'A', it, n: 10, got: 0, pay, left: 200, hard });
  const offers = () => [ofr('mask', 1), ofr('cpu', 3), ofr('pc', 2), ofr('soc', 9, true)];
  e.miss.offers = offers(); M.missionTick(e, 0.1, half); assert.equal(e.miss.deals.length, 0, 'no CEO: the player signs');
  e.biz.execs.ceo = { ...candidates(e, 'ceo')[0], power: 'advise' }; M.missionTick(e, 0.1, half); assert.equal(e.miss.deals.length, 0, 'an advising CEO does not sign');
  e.biz.execs.ceo.power = 'act'; M.missionTick(e, 0.1, half); assert.deepEqual(e.miss.deals.map(d => d.it), ['cpu', 'pc', 'mask'], 'the CEO signs the best-paid offers first, not the tight one');
  e.miss.deals[0].left = 40; e.st.cpufab.out = 10; M.missionTick(e, 0.1, half); assert.ok(e.miss.done === 1 && e.st.cpufab.out === 0, 'and ships stock near the deadline');
  const many = (): ReturnType<typeof ofr>[] => (['mask', 'cpu', 'pc', 'soc', 'mcu', 'mobo', 'card', 'chip', 'humanoid'] as Item[]).map((it, i) => ofr(it, i + 1, i % 2 === 0));
  e.miss.deals = []; e.miss.offers = many().map(d => ({ ...d, hard: false })); M.missionTick(e, 0.1, half); assert.equal(e.miss.deals.length, 4, 'four contracts at a time');
  e.miss.deals = []; e.up.bots = 500; e.miss.offers = many(); M.missionTick(e, 0.1, half); assert.equal(e.miss.deals.length, 8, 'all 500 robots: eight'); assert.ok(e.miss.deals.some(d => d.hard), 'tight ones too');
  console.log('missions checks passed'); }

{ // online orders come from the real market
  const S = await import('./shop.ts'), B = await import('./biz.ts'); const o = newGame(); o.zone = 9; o.fin.day = 365 * 3; o.shop.lvl = 1;
  const small = S.itemRate(o, 'pc'); o.shop.lvl = 8; o.shop.ads = 8; const big = S.itemRate(o, 'pc');
  assert.ok(Math.abs(S.storeReach(o.shop) - 0.25) < 1e-9 && big > small * 100, 'a maxed store reaches a quarter of the market');
  o.biz.brand = 100; const branded = S.itemRate(o, 'pc'); assert.ok(branded > big, 'a stronger brand wins more online buyers');
  const day = B.MARKET.pc!.b * 1e9 * B.marketGrowth(o, 'pc') / 365; assert.ok(S.onlineDemand(o, 'pc') < day * 0.25, 'never more than the online part of the market');
  o.shop.list.pc = true; o.st.pcline.out = 1000; const c = o.cash, e = S.onlinePrice(o, 'pc'); S.shopTick(o, 1);
  const n = 1000 - o.st.pcline.out; assert.ok(n > 100 && o.shop.sold === n && Math.abs(o.cash - c - n * e) < n, 'a batch of orders pays the same as one by one');
  o.shop.list.card = true; o.st.assembly.out = 5; S.shopTick(o, 1); assert.equal(o.st.assembly.out, 5, 'without a CEO, cards your own lines need are kept back');
  assert.ok(S.shopHtml(o).includes('25.0%')); console.log('online market checks passed'); }
