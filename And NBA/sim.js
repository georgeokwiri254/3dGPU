// Match rules only: no DOM, so node can test it. Units are screen pixels: x along the court, y depth, z height.
export const LEN = 600, DEPTH = 104, RIM = [62, 538], MID = 52, RIM_Z = 66, G = 420, ARC = 150;
const TICK = 1 / 60;

// h height, handle/speed/shoot/dunk/def 0-99, hair 0 bald 1 short 2 afro 3 braids 4 headband 5 cap 6 bun 7 mohawk, trick/slam = animation
const c = (name, tag, h, handle, speed, shoot, dunk, def, skin, hair, hairCol, shoe, trick, slam) =>
  ({ name, tag, h, handle, speed, shoot, dunk, def, skin, hair, hairCol, shoe, trick, slam });
export const BALLERS = [
  c('Velcro', 'The ball never leaves', .95, 92, 82, 70, 48, 62, '#8d5a3a', 4, '#ff4fa3', '#ffffff', 0, 0),
  c('Forklift', 'Lifts whole defences', 1.13, 45, 58, 50, 94, 80, '#5b3823', 0, '#5b3823', '#ff8a1f', 1, 1),
  c('Paperboy', 'Delivers from deep', 1.0, 66, 74, 94, 52, 55, '#e0ab82', 5, '#3b6cff', '#ff4646', 3, 0),
  c('Lady Static', 'Shocking first step', .97, 82, 93, 72, 60, 70, '#a86f48', 3, '#7b3ff2', '#ffe14a', 2, 3),
  c('Pogo', 'Allergic to the ground', .94, 68, 86, 55, 92, 58, '#c98d62', 7, '#38e07b', '#38e07b', 1, 2),
  c('Tollbooth', 'Nobody drives for free', 1.12, 48, 60, 58, 76, 95, '#6d4329', 1, '#1c1420', '#ffffff', 0, 1),
  c('Zigzag', 'Straight lines are boring', .93, 95, 90, 60, 45, 60, '#f0c39c', 1, '#c8502a', '#ff4fa3', 2, 0),
  c('Uncle Thunder', 'Old bones, loud rims', 1.08, 60, 55, 74, 90, 72, '#5b3823', 1, '#85858f', '#222222', 3, 1),
  c('Metronome', 'Same shot. Every time.', 1.02, 74, 68, 96, 50, 64, '#d49b70', 6, '#1c1420', '#40d9ff', 0, 0),
  c('Moss', 'Grows on his man', 1.05, 62, 70, 62, 66, 93, '#8d5a3a', 3, '#2f7d4f', '#8ac926', 1, 0),
  c('Domino', 'One falls, all fall', 1.0, 90, 80, 74, 70, 68, '#4a2c1b', 2, '#160e12', '#ffffff', 2, 3),
  c('Skylight', 'Comes in through the roof', 1.09, 66, 82, 60, 97, 70, '#b67b52', 4, '#40d9ff', '#40d9ff', 3, 2),
  c('Echo', 'Steals it back twice', .96, 84, 88, 68, 58, 90, '#e9b88f', 6, '#ff8a1f', '#7b3ff2', 0, 3),
  c('Brickhouse', 'She built this paint', 1.1, 58, 64, 66, 88, 88, '#7a4a2d', 2, '#5a2333', '#ff4646', 1, 1),
  c('Nine Lives', 'Always lands it', 1.01, 88, 89, 84, 82, 74, '#c98d62', 7, '#f2f2f2', '#160e12', 2, 2),
  c('Kingpost', 'Holds the block up', 1.15, 78, 78, 84, 95, 90, '#4a2c1b', 5, '#ffcf33', '#ffcf33', 3, 3),
];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const gap = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.4);
export const goal = team => ({ x: RIM[1 - team], y: MID });
export const dunkRange = p => 24 + p.ch.dunk * .4 + (p.lit > 0 ? 25 : 0);

export function createMatch({ teams, seed = 1, level = .5, human = true, target = 11, time = 180 }) {
  const g = { seed, level, human, target, t: 0, clock: time, shot: 20, score: [0, 0], heat: [0, 0], phase: 'check', pt: 0,
    ctl: 0, over: false, winner: -1, events: [], stats: { shots: 0, makes: 0, dunks: 0, steals: 0, blocks: 0, ankles: 0 },
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, holder: 0, flight: null, age: 0 } };
  g.players = teams.flat().map((ch, i) => ({ i, ch, team: i >> 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, face: 1, state: 'free',
    t: 0, dur: 0, cool: 0, lit: 0, run: 0, held: false, think: 0, rel: .5, side: 1 }));
  setup(g, seed & 1);
  return g;
}

export function rnd(g) { // mulberry32
  let t = (g.seed = (g.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const say = (g, type, p) => g.events.push({ type, i: p?.i });
const set = (p, state, dur = 0) => { p.state = state; p.t = 0; p.dur = dur; };

function setup(g, team) { // possession starts in that team's own half
  const dir = team ? -1 : 1, mid = LEN / 2;
  g.players.forEach(p => {
    const off = p.team === team, second = p.i & 1;
    Object.assign(p, { x: mid + dir * (off ? (second ? -70 : -130) : (second ? 70 : 20)), y: second ? 80 : 34, z: 0, vx: 0, vy: 0, vz: 0, face: off ? dir : -dir, think: .3 });
    set(p, 'free');
  });
  g.phase = 'check'; g.pt = 1; give(g, g.players[team * 2]);
}

function give(g, p) {
  const b = g.ball, change = g.poss !== p.team;
  b.holder = p.i; b.flight = null; g.poss = p.team; p.think = .25;
  if (change || g.phase === 'check') g.shot = 20;
  if (p.team === 0) g.ctl = p.i;
  else if (change) g.ctl = gap(g.players[0], p) < gap(g.players[1], p) ? 0 : 1;
}
function loose(g, vx, vy, vz) { Object.assign(g.ball, { holder: null, flight: null, vx, vy, vz, age: 0 }); }

function addHeat(g, p, n) {
  if (p.lit > 0) return;
  g.heat[p.team] += n;
  if (g.heat[p.team] >= 100) { g.heat[p.team] = 0; p.lit = 10; say(g, 'lit', p); }
}
function score(g, p, pts, kind) {
  g.score[p.team] += pts; g.stats.makes++; addHeat(g, p, kind === 'dunk' ? 25 : 12); say(g, kind, p);
  g.phase = 'scored'; g.pt = 1.4; g.next = 1 - p.team; g.ball.flight = null;
}
function knock(p, secs) { set(p, 'down', secs); p.vx = p.vy = 0; }
const foes = (g, p) => g.players.filter(q => q.team !== p.team);
const nearest = (list, p) => list.reduce((a, q) => gap(q, p) < gap(a, p) ? q : a);
const up = p => p.state !== 'down';

export function shotChance(g, p, held) {
  const d = gap(p, goal(p.team)), near = nearest(foes(g, p), p), off = Math.abs(held - .5);
  let v = .28 + p.ch.shoot * .0058 - d * .0018 - (d > 260 ? .3 : 0) + (p.lit > 0 ? .15 : 0);
  if (up(near) && gap(near, p) < 32) v -= near.z > 4 ? .28 : .16;
  return clamp(v * (1 - off) + (off < .06 ? .2 : 0), .03, .97);
}

function release(g, p) {
  const b = g.ball, r = goal(p.team), d = gap(p, r), off = Math.abs(p.t - .5), T = .55 + d / 420;
  const make = rnd(g) < shotChance(g, p, p.t), air = !make && off > .3 && rnd(g) < .5;
  const tx = r.x + (make ? 0 : (rnd(g) < .5 ? -1 : 1) * (air ? 24 : 8)), ty = r.y + (air ? 14 : 0);
  if (off < .06) say(g, 'perfect', p);
  b.holder = null; b.age = 0;
  b.vx = (tx - b.x) / T; b.vy = (ty - b.y) / T; b.vz = (RIM_Z - b.z) / T + G * T / 2;
  b.flight = { type: 'shot', t: 0, T, make, air, by: p.i, pts: d > ARC ? 2 : 1, tried: [] };
  p.vz = 120; p.z = .1; set(p, 'air'); g.stats.shots++; say(g, 'shoot', p);
}

function act(g, p, cmd, dt) { // the same commands drive people and AI
  const b = g.ball, has = b.holder === p.i, press = cmd.shoot && !p.held;
  p.held = !!cmd.shoot;
  if (p.state === 'windup') { p.vx *= .8; p.vy *= .8; if (!cmd.shoot || p.t > 1) release(g, p); return; }
  if (p.state !== 'free' && p.state !== 'reach' && p.state !== 'trick') return;
  const n = Math.hypot(cmd.x, cmd.y) || 1, m = Math.max(1, n);
  const top = (68 + p.ch.speed * .55) * (cmd.pace ?? 1) * (has ? .93 : 1) * (p.lit > 0 ? 1.12 : 1) * (p.state === 'reach' ? .35 : p.state === 'trick' ? 1.15 : 1);
  const k = Math.min(1, 12 * dt);
  p.vx += (cmd.x / m * top - p.vx) * k; p.vy += (cmd.y / m * top * .75 - p.vy) * k;
  if (Math.abs(cmd.x) > .2) p.face = Math.sign(cmd.x);
  if (p.state !== 'free') return;
  if (has) {
    if (press) {
      if (gap(p, goal(p.team)) < dunkRange(p)) {
        set(p, 'dunk', .62); p.sx = p.x; p.sy = p.y; p.tried = []; p.face = p.team ? -1 : 1; g.stats.shots++; say(g, 'jump', p);
      } else { set(p, 'windup'); p.face = p.team ? -1 : 1; p.rel = .5 + (rnd(g) - .5) * (.5 - g.level * .3); }
    } else if (cmd.pass) {
      const to = g.players[p.i ^ 1];
      b.holder = null; b.flight = { type: 'pass', t: 0, T: clamp(gap(p, to) / 330, .2, 1), x: b.x, y: b.y, z: 34, to: to.i, by: p.i, tried: [] };
      p.face = Math.sign(to.x - p.x) || 1; say(g, 'pass', p);
    } else if (cmd.trick && p.cool <= 0) {
      set(p, 'trick', .5); p.cool = 1.1; let hit = false;
      for (const f of foes(g, p)) if (up(f) && f.z === 0 && gap(f, p) < 44 && rnd(g) < clamp(.38 + (p.ch.handle - f.ch.def) / 130 + (p.lit > 0 ? .2 : 0), .1, .85)) {
        knock(f, 1.3); hit = true; g.stats.ankles++; say(g, 'ankles', p);
      }
      addHeat(g, p, hit ? 24 : 7); say(g, 'trick', p);
    }
  } else if (press) { set(p, 'air'); p.vz = 135 + p.ch.dunk * .25; p.z = .1; say(g, 'jump', p); }
  else if (cmd.trick) {
    const f = nearest(foes(g, p), p);
    set(p, 'reach', .45);
    if (gap(f, p) > 27 || !up(f) || f.z > 4) return;
    if (b.holder === f.i) {
      if (rnd(g) < clamp(.24 + (p.ch.def - f.ch.handle) / 250, .06, .5) * (f.state === 'trick' ? .3 : 1)) {
        give(g, p); set(p, 'free'); set(f, 'reach', .5); g.stats.steals++; addHeat(g, p, 14); say(g, 'steal', p);
      }
    } else if (rnd(g) < .55) { knock(f, 1); say(g, 'shove', p); }
  }
}

function think(g, p, dt) {
  const b = g.ball, r = goal(p.team), mate = g.players[p.i ^ 1], cmd = { x: 0, y: 0 }, lvl = p.team || !g.human ? g.level : .6;
  const go = (x, y, near = 5) => { const dx = x - p.x, dy = y - p.y; if (Math.hypot(dx, dy) > near) { const n = Math.hypot(dx, dy); cmd.x = dx / n; cmd.y = dy / n; } };
  cmd.pace = .84 + lvl * .16; p.think -= dt;
  if (b.holder === p.i) {
    if (p.state === 'windup') { cmd.shoot = p.t < p.rel; return cmd; }
    const f = nearest(foes(g, p), p), fd = up(f) ? gap(f, p) : 99, d = gap(p, r);
    go(r.x, r.y);
    if (fd < 46 && (f.x - p.x) * (r.x - p.x) > 0) cmd.y = (p.y > 88 ? -1 : p.y < 16 ? 1 : p.side) * .9;
    if (p.think <= 0) {
      p.think = .25 + rnd(g) * .3; if (rnd(g) < .3) p.side *= -1;
      const roll = rnd(g);
      if (d < dunkRange(p)) cmd.shoot = true;
      else if (d < 70 + p.ch.shoot * 1.3 && (fd > 34 ? roll < .2 + p.ch.shoot / 300 : g.shot < 4)) cmd.shoot = true;
      else if (fd < 42 && roll < .25 + p.ch.handle / 400) cmd.trick = true;
      else if (fd < 60 && roll > .75 && up(mate) && gap(nearest(foes(g, p), mate), mate) > 32) cmd.pass = true;
    }
    return cmd;
  }
  const holder = b.holder === null ? null : g.players[b.holder];
  if (!holder && b.flight?.type !== 'pass') { // rebound or loose ball
    const shot = b.flight, tx = shot ? g.players[shot.by].team ? RIM[0] : RIM[1] : b.x, spot = { x: tx, y: shot ? MID : b.y };
    if (gap(p, spot) <= gap(mate, spot)) { go(spot.x + (shot ? (tx < 300 ? 14 : -14) : 0), spot.y); if (!shot && gap(p, b) < 18 && b.z > 48) cmd.shoot = true; }
    else go(r.x * .5 + 150, p.i & 1 ? 78 : 26);
    return blockTry(g, p, cmd, lvl, dt);
  }
  if (g.poss === p.team) { // get open on the other side of the ball
    const o = holder ?? mate, dir = p.team ? -1 : 1;
    go(r.x - dir * (85 + 55 * Math.sin(g.t * .6 + p.i)), o.y < MID ? 84 : 20, 8);
    return cmd;
  }
  const man = g.players[(1 - p.team) * 2 + (p.i & 1)], own = goal(1 - p.team), L = gap(man, own) || 1;
  const k = Math.min(holder === man ? 20 : 34, L) / L;
  go(man.x + (own.x - man.x) * k, man.y + (own.y - man.y) * k, 4);
  if (holder === man && gap(p, man) < 26 && rnd(g) < dt * (.3 + lvl * .7)) cmd.trick = true;
  return blockTry(g, p, cmd, lvl, dt);
}
function blockTry(g, p, cmd, lvl, dt) {
  for (const f of foes(g, p)) if ((f.state === 'windup' && f.t > .3 || f.state === 'dunk') && gap(p, f) < 40 && rnd(g) < dt * (1.5 + lvl * 3)) cmd.shoot = true;
  return cmd;
}

function moveBody(g, p, dt) {
  p.t += dt; p.cool -= dt; p.lit = Math.max(0, p.lit - dt); p.run += Math.hypot(p.vx, p.vy) * dt;
  if (p.state === 'dunk') {
    const r = goal(p.team), k = Math.min(1, p.t / p.dur);
    p.x = p.sx + (r.x - p.face * 10 - p.sx) * k; p.y = p.sy + (r.y - p.sy) * k; p.z = 20 * k + 26 * Math.sin(Math.PI * k); p.vx = p.vy = 0;
    if (p.t > .15) for (const f of foes(g, p)) if (f.z > 6 && gap(f, p) < 28 && !p.tried.includes(f.i)) {
      p.tried.push(f.i);
      if (rnd(g) < clamp(.22 + (f.ch.def - p.ch.dunk) / 200, .05, .45)) return swat(g, f, p);
    }
    if (k === 1) { set(p, 'hang', .45); g.stats.dunks++; Object.assign(g.ball, { holder: null, x: r.x, y: r.y, z: RIM_Z - 8, vx: 0, vy: 0, vz: -80, age: 0 }); score(g, p, 1, 'dunk'); }
    return;
  }
  if (p.state === 'hang') { if (p.t > p.dur) { set(p, 'air'); p.vz = 0; } return; }
  if (p.z > 0) { p.vz -= G * dt; p.z += p.vz * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; if (p.state === 'air') set(p, 'free'); } }
  p.x = clamp(p.x + p.vx * dt, 18, LEN - 18); p.y = clamp(p.y + p.vy * dt, 0, DEPTH);
  if ((p.state === 'down' || p.state === 'reach' || p.state === 'trick') && p.t > p.dur) set(p, 'free');
}
function swat(g, f, from) {
  g.stats.blocks++; addHeat(g, f, 18); say(g, 'block', f);
  if (from) { set(from, 'air'); from.vz = 0; }
  loose(g, (f.team ? -1 : 1) * (90 + rnd(g) * 60), (rnd(g) - .5) * 90, 60); // away from the rim f defends
}

function moveBall(g, dt) {
  const b = g.ball; b.age += dt;
  if (b.holder !== null) {
    const p = g.players[b.holder], s = p.state, a = p.t / (p.dur || 1) * Math.PI * 2;
    let ox = 11, z = 3 + Math.abs(Math.sin(g.t * 9)) * 22, oy = 1;
    if (s === 'windup') { ox = 3; z = 40 + Math.min(1, p.t * 5) * 14; }
    else if (s === 'dunk') { ox = 7; z = 56; }
    else if (s === 'trick') { ox = Math.cos(a) * 12; oy = Math.sin(a) * 4; z = [6 + Math.abs(Math.sin(a)) * 12, 26, 20, 5 + Math.abs(Math.sin(a * 1.5)) * 10][p.ch.trick]; }
    b.x = p.x + p.face * ox; b.y = p.y + oy; b.z = p.z + z; return;
  }
  const f = b.flight;
  if (f?.type === 'pass') {
    f.t += dt; const to = g.players[f.to], k = Math.min(1, f.t / f.T);
    b.x = f.x + (to.x - f.x) * k; b.y = f.y + (to.y - f.y) * k; b.z = f.z + (30 + to.z - f.z) * k + Math.sin(Math.PI * k) * 8;
    for (const q of foes(g, to)) if (up(q) && gap(q, b) < 12 && b.z < q.z + 50 && !f.tried.includes(q.i)) {
      f.tried.push(q.i);
      if (rnd(g) < .15 + q.ch.def / 250) { g.stats.steals++; say(g, 'steal', q); addHeat(g, q, 12); return give(g, q); }
    }
    if (k === 1) up(to) ? give(g, to) : loose(g, 0, 0, 40);
    return;
  }
  b.vz -= G * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  if (f) { // shot
    f.t += dt; const by = g.players[f.by];
    if (f.t < .3) for (const q of foes(g, by)) if (q.z > 5 && gap(q, b) < 24 && b.z < q.z + 64 && !f.tried.includes(q.i)) {
      f.tried.push(q.i); if (rnd(g) < .35 + q.ch.def / 250) return swat(g, q);
    }
    if (f.t >= f.T) {
      if (f.make) { b.vx = b.vy = 0; b.vz = -90; b.x = goal(by.team).x; b.y = MID; score(g, by, f.pts, f.pts === 2 ? 'deep' : 'swish'); }
      else if (f.air) { b.flight = null; b.age = 0; say(g, 'airball', by); }
      else { g.shot = 20; say(g, 'clang', by); loose(g, (by.team ? 1 : -1) * (15 + rnd(g) * 75), (rnd(g) - .5) * 110, 70 + rnd(g) * 70); }
    }
    return;
  }
  if (b.z < 5) { b.z = 5; if (b.vz < -30) say(g, 'bounce'); b.vz *= -.62; b.vx *= .8; b.vy *= .8; }
  if (b.x < 18 || b.x > LEN - 18) { b.vx *= -.7; b.x = clamp(b.x, 18, LEN - 18); }
  if (b.y < 0 || b.y > DEPTH) { b.vy *= -.7; b.y = clamp(b.y, 0, DEPTH); }
  if (g.phase !== 'live' || b.age < .15) return;
  const near = g.players.filter(p => up(p) && p.state !== 'hang' && gap(p, b) < 14 && b.z < p.z + 54);
  if (near.length) { const p = nearest(near, b); if (p.state === 'reach') set(p, 'free'); give(g, p); }
}

export function step(g, inp = { x: 0, y: 0 }, dt = TICK) {
  if (g.over) return;
  g.t += dt;
  if (g.phase !== 'live') {
    g.pt -= dt;
    if (g.phase === 'scored') { g.players.forEach(p => { p.vx *= .9; p.vy *= .9; moveBody(g, p, dt); }); }
    else g.players.forEach(p => { p.t += dt; p.lit = Math.max(0, p.lit - dt); });
    moveBall(g, dt);
    if (g.pt > 0) return;
    if (g.phase === 'check') { g.phase = 'live'; say(g, 'whistle'); return; }
    if (Math.max(...g.score) >= g.target || (g.clock <= 0 && g.score[0] !== g.score[1])) return finish(g);
    return setup(g, g.next);
  }
  const busy = g.ball.flight?.type === 'shot' || g.players.some(p => p.state === 'dunk');
  g.clock = Math.max(0, g.clock - dt);
  if (!busy) {
    g.shot -= dt;
    if (g.clock <= 0) {
      if (g.score[0] !== g.score[1]) return finish(g);
      if (!g.sudden) { g.sudden = true; say(g, 'sudden'); }
    }
    if (g.shot <= 0) { say(g, 'violation'); return setup(g, 1 - g.poss); }
  }
  if (g.human && inp.pass && g.ball.holder !== g.ctl && g.poss !== 0) { g.ctl ^= 1; inp = { ...inp, pass: false }; }
  for (const p of g.players) act(g, p, g.human && p.i === g.ctl ? inp : think(g, p, dt), dt);
  for (const p of g.players) moveBody(g, p, dt);
  for (const p of g.players) for (const q of foes(g, p)) { // bodies block the lane
    const d = gap(p, q);
    if (d < 15 && p.z === 0 && q.z === 0 && up(p) && up(q)) { const s = (15 - d) / 2; p.x = clamp(p.x + (Math.sign(p.x - q.x) || 1) * s, 18, LEN - 18); }
  }
  if (g.phase === 'live') moveBall(g, dt);
}
function finish(g) { g.over = true; g.winner = g.score[0] > g.score[1] ? 0 : 1; say(g, 'end'); }
