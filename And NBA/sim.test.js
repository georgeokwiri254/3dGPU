import assert from 'node:assert/strict';
import { BALLERS, createMatch, step, shotChance, RIM, MID } from './sim.js';

assert.equal(BALLERS.length, 16);
assert.equal(new Set(BALLERS.map(b => b.name)).size, 16);

// CPU against CPU: every match ends, stays on the court, and uses every part of the game
const sum = { shots: 0, makes: 0, dunks: 0, steals: 0, blocks: 0, ankles: 0 }, wins = [0, 0]; let pts = 0;
const N = 60;
for (let s = 1; s <= N; s++) {
  const k = i => BALLERS[(s * 5 + i * 3) % 16];
  const g = createMatch({ teams: [[k(0), k(1)], [k(2), k(3)]], seed: s, human: false });
  let n = 0;
  while (!g.over) {
    step(g); g.events.length = 0;
    assert.ok(++n < 60 * 600, `match ${s} never ended`);
    for (const o of [...g.players, g.ball]) assert.ok(Number.isFinite(o.x + o.y + o.z) && o.x >= 0 && o.x <= 600 && o.z >= 0, `match ${s} left the court`);
  }
  assert.notEqual(g.score[0], g.score[1]); wins[g.winner]++; pts += g.score[0] + g.score[1];
  for (const q in sum) sum[q] += g.stats[q];
}
console.log({ wins, points: pts / N, ...Object.fromEntries(Object.entries(sum).map(([q, v]) => [q, v / N])) });
for (const q in sum) assert.ok(sum[q] > N / 2, `${q} hardly ever happens`);
assert.ok(Math.min(...wins) > N * .25, 'one side of the court is favoured');

// a person can drive and dunk, shoot, pass and switch defender
const fresh = () => { const g = createMatch({ teams: [[BALLERS[1], BALLERS[2]], [BALLERS[0], BALLERS[6]]], seed: 2 }); while (g.phase !== 'live') step(g); g.players[2].x = g.players[3].x = 60; return g; };
let g = fresh(); g.players[0].x = RIM[1] - 40; g.players[0].y = MID;
step(g, { x: 0, y: 0, shoot: true }); assert.equal(g.players[0].state, 'dunk');
while (g.phase === 'live') step(g); assert.deepEqual(g.score, [1, 0]);
g = fresh(); step(g, { x: 0, y: 0, pass: true }); for (let i = 0; i < 70; i++) step(g); assert.equal(g.ctl, 1); assert.equal(g.ball.holder, 1);
g = fresh(); g.players[0].x = 400; step(g, { x: 0, y: 0, shoot: true }); assert.equal(g.players[0].state, 'windup'); step(g); assert.equal(g.ball.flight.type, 'shot');
assert.ok(shotChance(g, g.players[1], .5) > shotChance(g, g.players[1], .1), 'timing matters');
console.log('hoops ok');
