import { BALLERS, LEN, RIM, RIM_Z, MID, createMatch, step } from './sim.js';
import { H, FLOOR, COURTS, paintCourt, baller, ball, hoop, crowd } from './art.js';
import { sound, wake, toggle, music, sfx } from './sound.js';

const $ = s => document.querySelector(s), cv = $('#game'), c = cv.getContext('2d'), menu = $('#menu'), hud = $('#hud'), shout = $('#shout');
const SAVE = 'deuces-save', START = 4, STAGES = 6; // each Street Run win signs the two ballers you beat
let run = 0; try { run = Math.min(STAGES, Math.max(0, JSON.parse(localStorage.getItem(SAVE)).run | 0)); } catch { /* first visit */ }
const open = () => START + run * 2, courtOpen = i => run >= i * 2;
let W = 240, g = null, court = 0, bg = [], cam = 0, paused = false, mode = 'quick', team = [0, 1], tape = [], replay = null, hype = 0, shake = [0, 0], says = 0, last = 0, acc = 0;

// ---------- layout and input ----------
const touch = matchMedia('(pointer: coarse)').matches; document.body.classList.toggle('touch', touch);
function layout() {
  const tall = innerHeight > innerWidth, room = touch && tall ? 190 : 0, h = innerHeight - room;
  W = Math.round(Math.min(570, Math.max(240, H * innerWidth / h))); cv.width = W; cv.height = H; c.imageSmoothingEnabled = false;
  const k = Math.min(innerWidth / W, h / H), st = $('#stage').style; st.width = W * k + 'px'; st.height = H * k + 'px'; document.body.classList.toggle('tall', tall);
}
addEventListener('resize', layout); layout();
const keys = new Set(), stick = { x: 0, y: 0 }, tap = { pass: false, trick: false }; let shootDown = false;
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', KeyJ: 'shoot', Space: 'shoot', KeyK: 'pass', KeyL: 'trick' };
const playing = () => g && !paused && menu.hidden;
addEventListener('keydown', e => {
  if (e.code === 'Escape' && g && !g.over) return paused ? resume() : pause();
  const k = KEY[e.code]; if (!k || !playing()) return; e.preventDefault(); if (e.repeat) return;
  if (replay) { replay = null; return; }
  keys.add(k); if (k in tap) tap[k] = true;
});
addEventListener('keyup', e => keys.delete(KEY[e.code]));
addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => { if (document.hidden && playing()) pause(); });
const pad = $('#pad'), nub = $('#nub');
const drag = e => { const r = pad.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const n = Math.max(1, Math.hypot(x, y)); x /= n; y /= n; const live = Math.hypot(x, y) > .2; stick.x = live ? x : 0; stick.y = live ? y : 0; nub.style.transform = `translate(${x * R * .6}px,${y * R * .6}px)`; };
pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); drag(e); };
pad.onpointermove = e => { if (pad.hasPointerCapture(e.pointerId)) drag(e); };
pad.onpointerup = pad.onpointercancel = () => { stick.x = stick.y = 0; nub.style.transform = ''; };
for (const b of document.querySelectorAll('[data-btn]')) {
  b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); if (replay) { replay = null; return; } if (b.dataset.btn === 'shoot') shootDown = true; else tap[b.dataset.btn] = true; };
  b.onpointerup = b.onpointercancel = () => { if (b.dataset.btn === 'shoot') shootDown = false; };
}
addEventListener('contextmenu', e => { if (touch) e.preventDefault(); });
cv.onpointerdown = () => { replay = null; };
$('#pause').onclick = () => pause();
const input = () => {
  const on = k => keys.has(k) ? 1 : 0, i = { x: on('r') - on('l') || stick.x, y: on('d') - on('u') || stick.y, shoot: shootDown || keys.has('shoot'), pass: tap.pass, trick: tap.trick };
  tap.pass = tap.trick = false; return i;
};

// ---------- menus ----------
let back = null;
function show(html, acts, onBack) {
  menu.innerHTML = html; menu.hidden = false; hud.hidden = true; $('#controls').hidden = true; back = onBack; menu.scrollTop = 0;
  menu.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { wake(); sfx('pass'); acts[b.dataset.a](b.dataset.v); }; });
  menu.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}
const soundLabel = () => `Sound: ${sound.on ? 'on' : 'off'}`;
function title() {
  g = null; music(false);
  show(`<h1>BLACKTOP<b>DEUCES</b></h1><p>Two on two. First to 11 owns the night.</p>
    <button data-a="run">Street Run <small>${run >= STAGES ? 'complete' : `match ${run + 1} of ${STAGES}`}</small></button>
    <button data-a="quick">Quick Game</button><button data-a="how">How to play</button><button data-a="snd">${soundLabel()}</button>
    ${installer ? '<button data-a="inst">Install app</button>' : ''}`,
  { run: () => { mode = 'run'; pick(); }, quick: () => { mode = 'quick'; pick(); }, how, snd: () => { toggle(); title(); }, inst: async () => { const p = installer; installer = null; await p.prompt(); title(); } });
}
function how() {
  const k = touch ? ['Stick', 'SHOOT', 'PASS', 'TRICK'] : ['Arrows / WASD', 'J or Space', 'K', 'L'];
  show(`<h2>How to play</h2><dl>
    <dt>${k[0]}</dt><dd>Move</dd>
    <dt>${k[1]}</dt><dd>Hold, then let go when the bar is in the bright zone. Close to the rim you dunk. On defence: jump to block.</dd>
    <dt>${k[2]}</dt><dd>Pass. On defence: switch player.</dd>
    <dt>${k[3]}</dt><dd>Trick move that can drop a defender. On defence: steal, or shove someone without the ball.</dd></dl>
    <p>1 point inside the arc, 2 from outside. 20 second shot clock. Tricks, steals, blocks and dunks fill the heat bar: fill it and that baller is <b>LIT</b> for 10 seconds.</p><button data-a="b">Back</button>`, { b: title }, title);
}
function portrait(el, i, side = 0) { const x = el.getContext('2d'); x.imageSmoothingEnabled = false; baller(x, 24, 58, { ch: BALLERS[i], team: side, i, state: 'free', face: 1, vx: 0, vy: 0, z: 0, run: 0, t: 0, lit: 0 }, false, 0); }
function pick(sel = [], focus = team[0]) {
  const b = BALLERS[focus], bar = (n, v) => `<span>${n}</span><i style="--v:${v}%"></i>`;
  show(`<h2>Pick your two</h2><div class="card"><canvas width="48" height="64" id="big"></canvas><div><strong>${b.name}</strong><em>${b.tag}</em><div class="bars">${bar('Handle', b.handle)}${bar('Speed', b.speed)}${bar('Shot', b.shoot)}${bar('Dunk', b.dunk)}${bar('Defence', b.def)}</div></div></div>
    <div class="grid">${BALLERS.map((x, i) => `<button data-a="p" data-v="${i}" class="${sel.includes(i) ? 'on' : ''}" ${i >= open() ? 'disabled' : ''} aria-pressed="${sel.includes(i)}"><canvas width="48" height="64"></canvas>${i < open() ? x.name : 'Locked'}</button>`).join('')}</div>
    <div class="row"><button data-a="b">Back</button><button data-a="go" ${sel.length < 2 ? 'disabled' : ''}>${sel.length < 2 ? `Pick ${2 - sel.length} more` : 'Next'}</button></div>`,
  { p: v => { v = +v; const at = menu.scrollTop, next = sel.includes(v) ? sel.filter(x => x !== v) : [...sel, v].slice(-2); pick(next, v); menu.scrollTop = at; menu.querySelector(`[data-v="${v}"]`).focus({ preventScroll: true }); },
    b: title, go: () => { team = sel; mode === 'run' ? versus() : courts(); } }, title);
  portrait($('#big'), focus); menu.querySelectorAll('.grid canvas').forEach((el, i) => { if (i < open()) portrait(el, i); });
}
function courts() {
  show(`<h2>Pick a court</h2>${COURTS.map((k, i) => `<button data-a="c" data-v="${i}" ${courtOpen(i) ? '' : 'disabled'}>${k.name}<small>${courtOpen(i) ? k.where : `Win ${i * 2} Street Run matches`}</small></button>`).join('')}<button data-a="b">Back</button>`,
    { c: v => { const pool = BALLERS.map((_, i) => i).filter(i => !team.includes(i)), a = pool.splice(Math.random() * pool.length | 0, 1)[0]; start(+v, [a, pool[Math.random() * pool.length | 0]], .3 + run * .08); }, b: () => pick(team) }, () => pick(team));
}
function versus() {
  const s = Math.min(run, STAGES - 1), foe = [START + s * 2, START + s * 2 + 1].map(i => team.includes(i) ? (i + 5) % 16 : i); // replaying the last match with ballers it unlocked
  if (foe[0] === foe[1] || foe.some(i => team.includes(i))) foe.splice(0, 2, ...BALLERS.map((_, i) => i).filter(i => !team.includes(i)).slice(-2));
  show(`<h2>${COURTS[s >> 1].name}</h2><p>${COURTS[s >> 1].where}</p><div class="vs">${foe.map(i => `<figure><canvas width="48" height="64"></canvas>${BALLERS[i].name}</figure>`).join('')}</div>
    <p>${run >= STAGES ? 'You already own the city. Run it back?' : 'Beat them and they join your roster.'}</p><button data-a="go">Play</button><button data-a="b">Back</button>`, { go: () => start(s >> 1, foe, .15 + s * .16), b: () => pick(team) }, () => pick(team));
  menu.querySelectorAll('canvas').forEach((el, i) => portrait(el, foe[i], 1));
}
function start(k, foe, level) {
  court = k; bg[k] ??= paintCourt(k); foes = foe; lvl = level; menu.hidden = true; hud.hidden = false; $('#controls').hidden = !touch; paused = false; replay = null; tape = []; hype = 0; shout.textContent = '';
  shootDown = false; keys.clear(); tap.pass = tap.trick = false;
  g = createMatch({ teams: [team, foe].map(t => t.map(i => BALLERS[i])), seed: Math.random() * 1e9 | 0, level }); cam = LEN / 2 - W / 2; wake(); music(true); document.activeElement?.blur();
}
let foes, lvl;
function pause() { if (!g || g.over || !menu.hidden) return; paused = true; music(false); show(`<h2>Paused</h2><button data-a="r">Resume</button><button data-a="s">${soundLabel()}</button><button data-a="q">Quit to menu</button>`, { r: resume, s: () => { toggle(); menu.hidden = true; pause(); }, q: title }, resume); }
function resume() { paused = false; menu.hidden = true; hud.hidden = false; $('#controls').hidden = !touch; shootDown = false; music(true); }
function result() {
  const won = g.winner === 0, first = mode === 'run' && won && run < STAGES, s = g.stats, sc = g.score; let extra = '';
  if (first) { const got = [open(), open() + 1].map(i => BALLERS[i].name); run++; localStorage.setItem(SAVE, JSON.stringify({ run })); extra = `<p><b>${got.join(' and ')}</b> joined your roster.${run === 2 || run === 4 ? ` New court: <b>${COURTS[run / 2].name}</b>.` : ''}${run === STAGES ? ' The whole city is yours!' : ''}</p>`; }
  music(false); g = null;
  show(`<h2>${won ? 'You run this court' : 'They got you'}</h2><p class="big">${sc[0]} : ${sc[1]}</p>${extra}<p>Match total: dunks: ${s.dunks}, ankles broken: ${s.ankles}, steals: ${s.steals}, blocks: ${s.blocks}</p>
    <button data-a="n">${mode === 'run' && won ? 'Next match' : 'Rematch'}</button><button data-a="q">Menu</button>`, { n: () => mode === 'run' && won ? versus() : start(court, foes, lvl), q: title }, title);
}

// ---------- match on screen ----------
const SHOUT = { dunk: ['SLAMMED!', 'RIM BENDER!', 'SIT DOWN!'], block: ['NOT TODAY!', 'SWATTED!'], steal: ['PICKED CLEAN!'], ankles: ['LOST HIS SHOES!', 'WOBBLE!'], deep: ['FROM THE STREET!'], airball: ['ALL AIR!'], perfect: ['PURE!'], lit: ['LIT!'], shove: ['MOVE OVER!'], violation: ['TOO SLOW!'], sudden: ['NEXT BUCKET WINS!'] };
SHOUT.ankles[0] = 'LOST THE SHOES!';
function yell(text) { shout.textContent = text; shout.classList.remove('pop'); void shout.offsetWidth; shout.classList.add('pop'); says = 1.1; }
function tick() {
  if (replay) { replay.at += .5; if (replay.at >= replay.frames.length) replay = null; return; }
  step(g, input());
  const dribble = g.ball.holder !== null && g.players[g.ball.holder].state === 'free'; if (dribble && Math.floor(g.t * 9 / Math.PI) !== Math.floor((g.t - 1 / 60) * 9 / Math.PI)) sfx('bounce');
  tape.push({ players: g.players.map(p => ({ ...p })), ball: { ...g.ball }, t: g.t }); if (tape.length > 110) tape.shift();
  for (const e of g.events.splice(0)) {
    sfx(e.type); const s = SHOUT[e.type]; if (s) yell(s[Math.random() * s.length | 0]);
    if (['dunk', 'deep', 'swish'].includes(e.type)) { shake[1 - g.players[e.i].team] = .5; hype = 2; }
    if (e.type === 'block' || e.type === 'ankles') hype = 1.2;
    if (e.type === 'dunk') g.replayAt = Math.random() < .4 || g.players[e.i].lit > 0 ? g.t + .5 : 0;
  }
  if (g.replayAt && g.t >= g.replayAt) { g.replayAt = 0; replay = { frames: tape.slice(-90), at: 0 }; }
  if (g.phase === 'check' && g.pt > .95) tape = [];
  hype -= 1 / 60; shake = shake.map(s => Math.max(0, s - 1 / 60)); says -= 1 / 60; if (says <= 0) shout.textContent = '';
  if (g.over) result();
}
function draw() {
  const s = replay ? replay.frames[replay.at | 0] : { players: g.players, ball: g.ball, t: g.t }, b = s.ball;
  const want = Math.min(LEN - W, Math.max(0, b.x - W / 2 + (b.holder !== null ? s.players[b.holder].face * 18 : 0))); cam = W >= LEN ? 0 : cam + (want - cam) * .09; const cx = Math.round(cam);
  c.drawImage(bg[court], -cx, 0); crowd(c, cx, g.t, hype > 0, W);
  for (const p of s.players) { const r = p.state === 'down' ? 15 : 10 - p.z / 12; c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.ellipse(p.x - cx, FLOOR + p.y, r, r * .35, 0, 0, 7); c.fill(); }
  c.fillStyle = 'rgba(0,0,0,.32)'; c.beginPath(); c.ellipse(b.x - cx, FLOOR + b.y, 4, 2, 0, 0, 7); c.fill();
  const me = s.players[g.ctl];
  if (!replay) { // chevrons under your baller, arrow when off screen
    const x = me.x - cx, y = FLOOR + me.y; c.fillStyle = me.lit > 0 ? '#ff5d2e' : '#fff';
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) c.fillRect(Math.round(x + d * (15 - i) - 1), Math.round(y - 3 + i), 2, 2), c.fillRect(Math.round(x + d * (15 - i) - 1), Math.round(y + 3 - i), 2, 2);
    const mate = s.players[g.ctl ^ 1], mx = mate.x - cx; if (mx < -6 || mx > W + 6) { const ex = mx < 0 ? 3 : W - 4, d = mx < 0 ? 1 : -1; c.fillStyle = '#ffb020'; for (let i = 0; i < 6; i++) c.fillRect(ex + d * i, Math.round(FLOOR + mate.y - 20 - i), 1, i * 2 + 1); }
  }
  hoop(c, 0, cx, 0, false); hoop(c, 1, cx, 0, false);
  const hanging = s.players.find(p => p.state === 'dunk' || p.state === 'hang'), items = s.players.map(p => ({ y: p.y + (p === hanging ? -.5 : 0), f: () => baller(c, p.x - cx, FLOOR + p.y - p.z, p, b.holder === p.i, s.t) }));
  items.push({ y: b.y + (b.holder !== null ? .6 : 0), f: () => ball(c, b.x - cx, FLOOR + b.y - b.z) }); for (const i of [0, 1]) items.push({ y: MID + .3, f: () => hoop(c, i, cx, shake[i], true) });
  items.sort((a, z) => a.y - z.y).forEach(i => i.f());
  for (const p of s.players) if (p.state === 'down') { c.fillStyle = '#40d9ff'; for (let i = 0; i < 3; i++) { const a = s.t * 6 + i * 2.1; c.fillRect(Math.round(p.x - cx + Math.cos(a) * 11), Math.round(FLOOR + p.y - 20 + Math.sin(a) * 3), 3, 3); } }
  if (!replay && me.state === 'windup') { const x = Math.round(me.x - cx + 16), y = Math.round(FLOOR + me.y - 50), k = Math.min(1, me.t); c.fillStyle = '#120d1c'; c.fillRect(x, y, 7, 44); c.fillStyle = '#5b5470'; c.fillRect(x + 1, y + 1, 5, 42); c.fillStyle = '#46f0c8'; c.fillRect(x + 1, y + 19, 5, 6); c.fillStyle = '#fff'; c.fillRect(x - 1, Math.round(y + 42 - k * 42), 9, 2); }
  if (replay) { c.fillStyle = '#000'; c.fillRect(0, 0, W, 34); c.fillRect(0, H - 34, W, 34); }
}
const put = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function drawHud() {
  const lead = t => { const p = g.players.slice(t * 2, t * 2 + 2); return (p.find(q => q.i === g.ball.holder) ?? (t ? p[0] : g.players[g.ctl])).ch.name; };
  for (const t of [0, 1]) {
    put('#s' + t, String(g.score[t])); put('#n' + t, lead(t)); const lit = Math.max(g.players[t * 2].lit, g.players[t * 2 + 1].lit), e = $('#h' + t);
    e.style.setProperty('--v', (lit > 0 ? lit * 10 : g.heat[t]) + '%'); e.classList.toggle('lit', lit > 0);
  }
  const s = Math.ceil(g.clock); put('#clock', g.sudden ? 'NEXT' : `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`); put('#shot', String(Math.max(0, Math.ceil(g.shot)))); $('#shot').classList.toggle('low', g.shot < 5);
  $('#replay').hidden = !replay; const d = g.poss === 0; put('#bs', d ? 'SHOOT' : 'JUMP'); put('#bp', d ? 'PASS' : 'SWITCH'); put('#bt', d ? 'TRICK' : 'STEAL');
}
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now; if (!g || paused) return;
  for (acc += dt; acc >= 1 / 60 && g; acc -= 1 / 60) tick();
  if (g) { draw(); drawHud(); }
}

let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; if (menu.querySelector('h1')) title(); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('./sw.js');
if (location.hash === '#debug') window.debug = { get g() { return g; }, start, tick, draw, team: v => { team = v; }, setRun: v => { run = v; } };
title(); requestAnimationFrame(frame);
