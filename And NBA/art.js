// All art is drawn by code: pixel ballers from joint poses, and three painted courts.
import { LEN, RIM, MID, RIM_Z } from './sim.js';
export const H = 320, FLOOR = 196; // screen y of the far sideline
const INK = '#120d1c', KIT = [['#ffb020', '#2a1c3d', '#ff5d73'], ['#2fd3e8', '#f3f6ff', '#2456c9']]; // shirt, shorts, trim

function pline(c, x0, y0, x1, y1, w, col) {
  c.fillStyle = col; const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i++) c.fillRect(Math.round(x0 + (x1 - x0) * i / n - w / 2), Math.round(y0 + (y1 - y0) * i / n - w / 2), w, w);
}
const joint = (ax, ay, bx, by, len, bend) => { // elbow or knee between two ends
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, o = Math.sqrt(Math.max(0, len * len - d * d / 4)) * bend;
  return [(ax + bx) / 2 - dy / d * o, (ay + by) / 2 + dx / d * o];
};

function pose(p, hasBall, t) {
  const s = p.state, sp = Math.hypot(p.vx, p.vy), w = p.run / 9, P = { crouch: 3, lean: 2, rot: 0, f: [[-6, 0], [6, 0]], a: [[9, -22], [10, -26]] };
  if (s === 'down') return { crouch: 0, lean: 0, rot: -1.45, f: [[-3, -2], [7, -7]], a: [[-9, -30], [9, -28]] };
  if (s === 'windup') return { crouch: p.t < .15 ? 5 : 1, lean: 0, rot: 0, f: [[-4, 0], [5, 0]], a: [[1, -50], [4, -51]] };
  if (s === 'dunk' || s === 'hang') {
    const k = s === 'hang' ? 1 : p.t / p.dur, st = p.ch.slam, wind = st === 2 ? Math.sin(k * Math.PI * 2) * 14 : 0;
    P.f = [[-8, -8], [4, -11 + k * 5]]; P.lean = 4; P.a = [st === 1 ? [6, -55] : [-9, -34], [8 - wind, -56 + Math.abs(wind)]];
    if (s === 'hang') { P.a[1] = [10, -55]; P.f = [[-4 + Math.sin(p.t * 14) * 3, -1], [3 + Math.sin(p.t * 14) * 3, 0]]; }
    return P;
  }
  if (p.z > 0) return { crouch: 0, lean: 1, rot: 0, f: [[-5, -4], [4, -1]], a: [[4, -54], [8, -52]] };
  if (s === 'reach') P.a = [[-8, -24], [17, -27]], P.lean = 6;
  else if (sp > 18) {
    P.crouch = 2; P.lean = 5; P.f = [0, Math.PI].map(o => [Math.cos(w + o) * 10, -Math.max(0, Math.sin(w + o)) * 8]);
    P.a = [[-Math.cos(w) * 9 + 2, -25], [Math.cos(w) * 9 + 3, -26]];
  } else if (!hasBall) { P.crouch = 4 + Math.sin(t * 5 + p.i) * .8; P.a = [[-11, -31], [13, -31]]; }
  if (hasBall) P.a[1] = [11, -14 - Math.abs(Math.sin(t * 9)) * 12];
  if (s === 'trick') { const a = p.t / p.dur * Math.PI * 2; P.crouch = 7; P.f = [[-9, 0], [9, 0]]; P.a = [[Math.cos(a) * -11, -18], [Math.cos(a) * 12, -16]]; }
  return P;
}

export function baller(c, X, Y, p, hasBall, t) {
  const ch = p.ch, h = ch.h, P = pose(p, hasBall, t), kit = KIT[p.team];
  let face = p.face; if (p.state === 'trick' && ch.trick === 1 && p.t % .25 > .12 || p.state === 'dunk' && ch.slam === 3 && p.t % .3 > .15) face *= -1;
  const cs = Math.cos(P.rot), sn = Math.sin(P.rot), parts = [];
  const pt = (x, y) => { const px = x * cs - y * sn, py = x * sn + y * cs; return [X + face * px + (P.rot ? face * -14 : 0), Y + py * h - (P.rot ? 4 : 0)]; };
  const seg = (a, b, w, col) => parts.push([...pt(...a), ...pt(...b), w, col]);
  const hip = [P.lean * .2, -21 + P.crouch], neck = [P.lean, -37 + P.crouch], head = [P.lean + 1.5, -43 + P.crouch];
  const arm = i => { const sh = [neck[0] + (i ? 2 : -2), neck[1] + 2], e = joint(...sh, ...P.a[i], 10, 1); seg(sh, e, 3, ch.skin); seg(e, P.a[i], 3, ch.skin); if (i) seg(P.a[i], P.a[i], 3, kit[2]); };
  const leg = i => {
    const k = joint(...hip, ...P.f[i], 12.5, -1), f = P.f[i], mid = [(hip[0] + k[0] * 2) / 3, (hip[1] + k[1] * 2) / 3];
    seg(k, [f[0], f[1] - 2], 3, ch.skin); seg([f[0], f[1] - 5], [f[0], f[1] - 3], 3, '#fff'); seg(hip, mid, 6, kit[1]); seg([f[0] - 1, f[1] - 1], [f[0] + 3, f[1] - 1], 3, ch.shoe);
  };
  arm(0); leg(0); leg(1);
  seg(hip, neck, 9, kit[0]); seg([hip[0] - 3, hip[1]], [hip[0] + 3, hip[1]], 3, kit[2]); seg(neck, head, 4, ch.skin);
  const [hx, hy] = head, hc = ch.hairCol;
  if (ch.hair === 2) seg([hx - 1, hy - 3], [hx - 1, hy - 3], 13, hc);
  if (ch.hair === 3) { seg([hx - 4, hy - 2], [hx - 7, hy + 9], 3, hc); }
  if (ch.hair === 6) seg([hx - 5, hy - 5], [hx - 5, hy - 5], 5, hc);
  seg([hx, hy - 1], [hx, hy + 1], 7, ch.skin);
  if ([1, 3, 6].includes(ch.hair)) { seg([hx - 2, hy - 4], [hx + 2, hy - 4], 3, hc); seg([hx - 3, hy - 3], [hx - 3, hy], 2, hc); }
  if (ch.hair === 4) seg([hx - 3, hy - 3], [hx + 3, hy - 3], 2, hc);
  if (ch.hair === 5) { seg([hx - 2, hy - 4], [hx + 2, hy - 4], 4, hc); seg([hx + 3, hy - 3], [hx + 7, hy - 3], 2, hc); }
  if (ch.hair === 7) seg([hx - 3, hy - 5], [hx + 2, hy - 6], 4, hc);
  arm(1);
  for (const [a, b, d, e, w] of parts) pline(c, a, b, d, e, w + 2, p.lit > 0 && t % .3 < .15 ? '#ff5d2e' : INK);
  for (const s of parts) pline(c, ...s);
  const eye = pt(hx + 2, hy); c.fillStyle = INK; c.fillRect(Math.round(eye[0]), Math.round(eye[1]), 1, 2);
}

export function ball(c, x, y) {
  x = Math.round(x); y = Math.round(y);
  c.fillStyle = INK; c.fillRect(x - 3, y - 4, 7, 9); c.fillRect(x - 4, y - 3, 9, 7);
  c.fillStyle = '#e8622c'; c.fillRect(x - 2, y - 3, 5, 7); c.fillRect(x - 3, y - 2, 7, 5);
  c.fillStyle = '#ffa15e'; c.fillRect(x - 1, y - 2, 2, 2); c.fillStyle = '#8a2f16'; c.fillRect(x, y - 3, 1, 7);
}

export function hoop(c, team, cam, shake, front) { // team = the side of the court it stands on
  const d = team ? 1 : -1, x = Math.round(RIM[team] - cam), y = FLOOR + MID - RIM_Z;
  if (!front) {
    pline(c, x + d * 40, FLOOR + MID, x + d * 40, y - 14, 5, '#2b2838'); pline(c, x + d * 40, y - 12, x + d * 14, y - 12, 3, '#2b2838');
    c.fillStyle = INK; c.fillRect(x + d * 12 - 3, y - 34, 7, 44); c.fillStyle = '#e9e4ff'; c.fillRect(x + d * 12 - 2, y - 33, 5, 42);
    c.fillStyle = '#ff5d73'; c.fillRect(x + d * 12 - 2, y - 14, 5, 2);
    c.fillStyle = '#a63a1c'; c.fillRect(x - 9, y - 1, 20, 2);
    return;
  }
  const s = shake > 0 ? Math.sin(shake * 40) * 3 : 0;
  c.fillStyle = '#f4f1ff';
  for (let i = 0; i < 14; i++) { const k = i / 14, w = 8 - k * 4; for (const u of [-1, -.33, .33, 1]) if ((i + (u > 0 ? 1 : 0)) % 3) c.fillRect(Math.round(x + u * w + s * k), y + 2 + i, 1, 1); }
  c.fillStyle = '#ff6a2b'; c.fillRect(x - 9, y + 1, 19, 2);
}

const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const oval = (c, x, y, rx, ry, a = 0, b = Math.PI * 2) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, a, b); c.stroke(); };
export const COURTS = [
  { name: 'Ninth Floor', where: 'Rooftop, midnight', floor: ['#3b3358', '#443b66'], line: '#ff8fd0', key: '#53407c', paint: rooftop },
  { name: 'Crane Yard', where: 'Harbour, sundown', floor: ['#59706d', '#627b77'], line: '#ffe9b8', key: '#b5543f', paint: harbour },
  { name: 'Last Stop', where: 'Tram depot, indoors', floor: ['#8a6a44', '#94734b'], line: '#f7f3e3', key: '#2e6b5a', paint: depot },
];

export function paintCourt(i) {
  const k = COURTS[i], cv = document.createElement('canvas'); cv.width = LEN; cv.height = H; const c = cv.getContext('2d'), r = rng(77 + i);
  k.paint(c, r);
  c.fillStyle = k.floor[0]; c.fillRect(0, FLOOR - 14, LEN, H);
  for (let y = FLOOR - 14, n = 0; y < H; y += 12, n++) { c.fillStyle = k.floor[n % 2]; c.fillRect(0, y, LEN, 12); }
  for (let n = 0; n < 700; n++) { c.fillStyle = r() < .5 ? 'rgba(0,0,0,.12)' : 'rgba(255,255,255,.07)'; c.fillRect(r() * LEN | 0, FLOOR - 14 + r() * 140 | 0, 1 + r() * 4, 1); }
  c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, FLOOR - 14, LEN, 4);
  c.strokeStyle = k.line; c.lineWidth = 2;
  for (const s of [0, 1]) {
    c.save(); if (s) { c.translate(LEN, 0); c.scale(-1, 1); }
    c.fillStyle = k.key; c.fillRect(20, FLOOR + 27, 104, 50); c.strokeRect(20, FLOOR + 27, 104, 50);
    oval(c, 124, FLOOR + MID, 26, 18, -Math.PI / 2, Math.PI / 2);
    c.beginPath(); c.rect(20, FLOOR - 2, 400, 110); c.clip(); oval(c, 62, FLOOR + MID, 150, 107);
    c.restore();
  }
  c.strokeRect(20, FLOOR - 3, LEN - 40, 112); c.beginPath(); c.moveTo(LEN / 2, FLOOR - 3); c.lineTo(LEN / 2, FLOOR + 109); c.stroke(); oval(c, LEN / 2, FLOOR + MID, 34, 24);
  return cv;
}
const bands = (c, cols, h) => cols.forEach((v, i) => { c.fillStyle = v; c.fillRect(0, i * h, LEN, h + 1); });
function sign(c, x, y, text, col) { c.font = 'bold 15px monospace'; const w = c.measureText(text).width; c.fillStyle = INK; c.fillRect(x - 6, y - 14, w + 12, 21); c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(x - 4, y - 12, w + 8, 17); c.fillStyle = col; c.fillText(text, x, y + 2); }

function rooftop(c, r) {
  bands(c, ['#0c0a24', '#120e30', '#1a133f', '#26194f', '#38205f', '#54296c', '#743374'], 27);
  c.fillStyle = '#cfd3ff'; for (let i = 0; i < 90; i++) c.fillRect(r() * LEN | 0, r() * 90 | 0, 1, 1);
  c.fillStyle = '#ffeec2'; c.beginPath(); c.arc(430, 58, 17, 0, 7); c.fill(); c.fillStyle = '#120e30'; c.beginPath(); c.arc(437, 53, 15, 0, 7); c.fill();
  for (const [col, win, lo] of [['#1b1640', '#5a4a93', 75], ['#0e0b26', '#ffc65c', 105]]) for (let x = -10; x < LEN;) {
    const w = 26 + r() * 34 | 0, y = lo + r() * 45 | 0; c.fillStyle = col; c.fillRect(x, y, w, 200);
    c.fillStyle = win; for (let a = x + 4; a < x + w - 4; a += 6) for (let b = y + 5; b < 180; b += 8) if (r() < .32) c.fillRect(a, b, 3, 4);
    x += w + 2;
  }
  c.fillStyle = '#2d2036'; c.fillRect(96, 98, 40, 34); c.beginPath(); c.moveTo(92, 98); c.lineTo(116, 82); c.lineTo(140, 98); c.fill(); for (const x of [98, 114, 130]) c.fillRect(x, 130, 4, 52);
  sign(c, 262, 112, 'OPEN LATE', '#ff4fa3'); sign(c, 486, 126, 'NOODLES', '#46f0c8');
  c.fillStyle = '#241b3a'; c.fillRect(0, 160, LEN, 24);
}
function harbour(c, r) {
  bands(c, ['#4c2a63', '#7a3568', '#ad4766', '#dc6a5c', '#f59458', '#ffc06a', '#ffdc93'], 21);
  c.fillStyle = '#fff1c4'; c.beginPath(); c.arc(300, 128, 26, 0, 7); c.fill();
  c.fillStyle = '#7c4a6c'; c.fillRect(0, 136, LEN, 60); c.fillStyle = '#ffcf8a'; for (let i = 0; i < 80; i++) c.fillRect(200 + r() * 200 | 0, 138 + r() * 26 | 0, 4 + r() * 12, 1);
  for (const x of [70, 215, 455]) { for (const o of [0, 34]) pline(c, x + o, 60, x + o, 180, 4, '#33203f'); pline(c, x - 44, 62, x + 74, 62, 5, '#33203f'); pline(c, x + 17, 36, x - 42, 60, 2, '#33203f'); pline(c, x + 17, 36, x + 72, 60, 2, '#33203f'); pline(c, x - 28, 64, x - 28, 96, 1, '#33203f'); }
  const cols = ['#c8453a', '#2f7f86', '#e2a12e', '#4b4f8f', '#8a3b5e'];
  for (let row = 0; row < 3; row++) for (let x = row * 17 - 20; x < LEN; x += 58) { if (row === 2 && r() < .55 || row === 1 && r() < .2) continue; const y = 160 - row * 22; c.fillStyle = INK; c.fillRect(x, y, 57, 23); c.fillStyle = cols[r() * 5 | 0]; c.fillRect(x + 1, y + 1, 55, 21); c.fillStyle = 'rgba(0,0,0,.22)'; for (let a = x + 4; a < x + 54; a += 5) c.fillRect(a, y + 3, 2, 17); }
}
function depot(c, r) {
  bands(c, ['#16302f', '#1a3937', '#1f4340', '#244d49', '#2a5852', '#30635b', '#366d64'], 27);
  c.strokeStyle = '#0f2322'; c.lineWidth = 4; for (let x = 0; x < LEN; x += 100) { c.beginPath(); c.moveTo(x, 200); c.lineTo(x, 56); c.lineTo(x + 50, 22); c.lineTo(x + 100, 56); c.stroke(); }
  for (let x = 50; x < LEN; x += 100) { c.fillStyle = 'rgba(255,240,170,.10)'; c.beginPath(); c.moveTo(x - 8, 48); c.lineTo(x + 8, 48); c.lineTo(x + 52, 190); c.lineTo(x - 52, 190); c.fill(); c.fillStyle = '#fff0aa'; c.fillRect(x - 9, 44, 18, 5); }
  for (const [x, col] of [[34, '#d8433b'], [330, '#e8b53a']]) {
    c.fillStyle = INK; c.fillRect(x - 2, 88, 224, 88); c.fillStyle = col; c.fillRect(x, 90, 220, 82); c.fillStyle = '#f4ead0'; c.fillRect(x, 132, 220, 8);
    for (let a = 0; a < 6; a++) { c.fillStyle = INK; c.fillRect(x + 8 + a * 35, 98, 28, 28); c.fillStyle = '#9fe0d8'; c.fillRect(x + 10 + a * 35, 100, 24, 24); c.fillStyle = '#d6fff8'; c.fillRect(x + 13 + a * 35, 102, 3, 14); }
    for (let n = 0; n < 5; n++) { c.fillStyle = ['#ff4fa3', '#40d9ff', '#ffe14a'][n % 3]; c.fillRect(x + 20 + r() * 170 | 0, 144 + r() * 14 | 0, 12 + r() * 20, 5); }
  }
  sign(c, 268, 76, 'END OF LINE', '#ffe14a');
}

const fans = Array.from({ length: 46 }, (_, i) => { const r = rng(900 + i * 37); r(); return { x: i * 13 + r() * 7, y: r() * 6, skin: ['#8d5a3a', '#e0ab82', '#5b3823', '#c98d62'][r() * 4 | 0], top: ['#ff4fa3', '#40d9ff', '#ffe14a', '#7b3ff2', '#38e07b', '#f2f2f2'][r() * 6 | 0], ph: r() * 6 }; });
export function crowd(c, cam, t, hype, W) {
  for (const f of fans) {
    const x = Math.round(f.x - cam); if (x < -12 || x > W + 12) continue;
    const y = Math.round(168 + f.y - Math.max(0, Math.sin(t * (hype ? 11 : 3) + f.ph)) * (hype ? 6 : 1.5));
    c.fillStyle = INK; c.fillRect(x - 5, y - 5, 11, 22); c.fillRect(x - 4, y - 13, 9, 9);
    c.fillStyle = f.top; c.fillRect(x - 4, y - 4, 9, 20); c.fillStyle = f.skin; c.fillRect(x - 3, y - 12, 7, 7);
    if (hype) { c.fillRect(x - 7, y - 14, 3, 11); c.fillRect(x + 5, y - 14, 3, 11); }
  }
  c.fillStyle = '#1a1428'; c.fillRect(0, 180, W, 5); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(0, 180, W, 1);
}
