// Three original 3D courts, the hoops and the crowd. World: x along the court, y up, z depth (far side negative).
import * as T from 'three';
import { BALLERS, RIM, RIM_Z } from './sim.js';
import { PX, makeRig, poseRig, freeRig, merge, part } from './rig.js';
export const COURTS = [{ name: 'Ninth Floor', where: 'Rooftop, midnight' }, { name: 'Crane Yard', where: 'Harbour, sundown' }, { name: 'Last Stop', where: 'Tram depot, indoors' }];
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const canvas = (w, h, f) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .8, ...o }), glow = (color, k = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k) });
const mesh = (g, m, x = 0, y = 0, z = 0, cast) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = !!cast; o.receiveShadow = true; return o; };
const box = (w, h, d, m, x, y, z, cast) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, cast);
export const halo = canvas(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
const shine = (color, size, x, y, z, o = .8) => { const s = new T.Sprite(new T.SpriteMaterial({ map: halo, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: o })); s.scale.setScalar(size); s.position.set(x, y, z); return s; };
const sky = (stops, extra) => mesh(new T.SphereGeometry(2600, 32, 24), new T.MeshBasicMaterial({ side: T.BackSide, fog: false, depthWrite: false, map: canvas(2048, 1024, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); stops.forEach(([k, v]) => g.addColorStop(k, v)); c.fillStyle = g; c.fillRect(0, 0, w, h); extra?.(c, w, h); }) }));

const FLOOR = [
  { base: '#454a5c', lane: '#6a3fb0', line: '#f4f0ff', out: '#30344a', rough: .62 },
  { base: '#5d818a', lane: '#d2563c', line: '#fff3d6', out: '#4d5a5c', rough: .85 },
  { base: '#b98044', lane: '#176a56', line: '#fff8e6', out: '#5d4a3c', rough: .56, wood: true },
];
function floor(k) {
  const f = FLOOR[k], r = rng(50 + k), W = 2048, H = 768, S = W / 720; // 720 x 270 units, centred on the court
  const tex = canvas(W, H, c => {
    const X = x => (x + 60) * S, Z = z => H / 2 + z * S; c.fillStyle = f.out; c.fillRect(0, 0, W, H); c.fillStyle = f.base; c.fillRect(X(20), Z(-74), 560 * S, 148 * S);
    if (f.wood) for (let z = -74, n = 0; z < 74; z += 4, n++) for (let x = 20 - n % 3 * 17; x < 580; x += 50) { const a = Math.max(20, x), w = Math.min(580, x + 50) - a; if (w <= 0) continue; c.fillStyle = `rgba(${r() < .5 ? '60,25,5' : '255,205,130'},${r() * .22})`; c.fillRect(X(a), Z(z), w * S, 4 * S); c.fillStyle = 'rgba(40,18,5,.35)'; c.fillRect(X(a), Z(z), w * S, 1); c.fillRect(X(a), Z(z), 1, 4 * S); }
    c.lineWidth = 2 * S; c.strokeStyle = f.line; c.globalAlpha = .92;
    for (const s of [0, 1]) {
      c.save(); if (s) { c.translate(W, 0); c.scale(-1, 1); }
      c.fillStyle = f.lane; c.fillRect(X(20), Z(-34), 118 * S, 68 * S); c.strokeRect(X(20), Z(-34), 118 * S, 68 * S);
      c.beginPath(); c.arc(X(138), Z(0), 30 * S, -Math.PI / 2, Math.PI / 2); c.stroke(); c.beginPath(); c.arc(X(62), Z(0), 22 * S, -Math.PI / 2, Math.PI / 2); c.stroke();
      const a = Math.asin(74 / 150); c.beginPath(); c.arc(X(62), Z(0), 150 * S, -a, a); c.stroke(); c.restore();
    }
    c.strokeRect(X(20), Z(-74), 560 * S, 148 * S); c.beginPath(); c.moveTo(X(300), Z(-74)); c.lineTo(X(300), Z(74)); c.stroke();
    c.fillStyle = f.lane; c.beginPath(); c.arc(X(300), Z(0), 34 * S, 0, 7); c.fill(); c.stroke(); c.fillStyle = f.line; c.font = `italic 900 ${38 * S}px Impact, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BD', X(298), Z(1)); c.globalAlpha = 1;
    for (let i = 0; i < (f.wood ? 1500 : 26000); i++) { const v = r(); c.fillStyle = v < .5 ? `rgba(0,0,0,${r() * .2})` : `rgba(255,255,255,${r() * .1})`; const n = 1 + r() * 2.5; c.fillRect(r() * W, r() * H, f.wood ? n * 8 : n, n); }
    if (!f.wood) for (let i = 0; i < 16; i++) { c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 1.5; c.beginPath(); let x = r() * W, y = r() * H; c.moveTo(x, y); for (let j = 0; j < 9; j++) c.lineTo(x += (r() - .5) * 90, y += (r() - .4) * 45); c.stroke(); }
    for (let i = 0; i < 26; i++) { const x = r() * W, y = r() * H, n = 40 + r() * 130, g = c.createRadialGradient(x, y, 0, x, y, n); g.addColorStop(0, `rgba(0,0,0,${f.wood ? .07 : .17})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - n, y - n, n * 2, n * 2); }
  });
  const m = mesh(new T.PlaneGeometry(720, 270), new T.MeshStandardMaterial({ map: tex, roughness: f.rough }), 300, 0, 0); m.rotation.x = -Math.PI / 2; return m;
}
const chain = canvas(64, 64, c => { c.strokeStyle = '#c9d2de'; c.lineWidth = 5; c.beginPath(); for (const [a, b, d, e] of [[0, 0, 64, 64], [64, 0, 0, 64]]) { c.moveTo(a, b); c.lineTo(d, e); } c.stroke(); }); chain.wrapS = chain.wrapT = T.RepeatWrapping; chain.repeat.set(92, 11);
function fence(g, z, h, col) {
  g.add(mesh(new T.PlaneGeometry(740, h), new T.MeshStandardMaterial({ map: chain, transparent: true, alphaTest: .25, side: T.DoubleSide, roughness: .5, metalness: .4 }), 300, h / 2, z)); const m = std(col, { metalness: .6, roughness: .4 });
  for (let x = -60; x <= 660; x += 90) g.add(box(2.4, h + 3, 2.4, m, x, h / 2, z)); g.add(box(740, 2, 2, m, 300, h, z));
}
function neon(text, col, w) { const s = mesh(new T.PlaneGeometry(w, w / 4), new T.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false, map: canvas(512, 128, c => { c.font = 'italic 900 74px "Trebuchet MS", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = col; c.shadowBlur = 26; c.strokeStyle = col; c.lineWidth = 9; for (let i = 0; i < 3; i++) c.strokeText(text, 256, 66, 470); c.shadowBlur = 0; c.fillStyle = '#fff'; c.fillText(text, 256, 66, 470); }) })); return s; }
const windows = (r, lit, wall) => canvas(256, 512, (c, w, h) => { c.fillStyle = wall; c.fillRect(0, 0, w, h); for (let y = 8; y < h; y += 26) for (let x = 8; x < w; x += 25) { const on = r() < lit; c.fillStyle = on ? ['#ffd98a', '#fff0c4', '#ffb765', '#a9d8ff'][r() * 4 | 0] : '#0d1226'; c.globalAlpha = on ? .55 + r() * .45 : 1; c.fillRect(x, y, 15, 17); c.globalAlpha = 1; } });

function rooftop(g) {
  const r = rng(7); g.add(sky([[0, '#050716'], [.3, '#101238'], [.43, '#3a2363'], [.5, '#a3417a'], [.54, '#1a1230'], [1, '#07060f']], (c, w, h) => { for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(255,255,255,${r()})`; const n = r() < .06 ? 2.4 : 1.2; c.fillRect(r() * w, r() * h * .42, n, n); } }));
  const tex = [windows(r, .4, '#1b2040'), windows(r, .28, '#251c3c'), windows(r, .5, '#141a33')];
  for (let i = 0; i < 60; i++) { const far = i % 3, w = 55 + r() * 65, h = 150 + r() * 230 + far * 95, x = -900 + (i / 60) * 2400 + r() * 30, z = -330 - far * 190 - r() * 60, m = tex[i % 3], b = box(w, h, w, new T.MeshStandardMaterial({ map: m, emissiveMap: m, emissive: '#fff', emissiveIntensity: .75 - far * .16, roughness: .9 }), x, h / 2 - 170, z); g.add(b); if (r() < .3) { g.add(box(1.5, 36, 1.5, std('#222'), x, h - 152, z)); g.add(shine('#ff3040', 14, x, h - 134, z + 2)); } }
  const moon = mesh(new T.CircleGeometry(48, 48), new T.MeshBasicMaterial({ fog: false, toneMapped: false, map: canvas(256, 256, c => { c.fillStyle = '#fff4d6'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 20; i++) { c.fillStyle = 'rgba(190,165,140,.35)'; c.beginPath(); c.arc(r() * 256, r() * 256, 6 + r() * 26, 0, 7); c.fill(); } }) }), 420, 480, -1200); g.add(moon, shine('#ffe6b0', 330, 420, 480, -1190, .35));
  const brick = canvas(512, 128, c => { c.fillStyle = '#2a1c22'; c.fillRect(0, 0, 512, 128); for (let y = 0; y < 8; y++) for (let x = -1; x < 16; x++) { c.fillStyle = `hsl(${8 + r() * 10},${32 + r() * 14}%,${22 + r() * 12}%)`; c.fillRect(x * 33 + (y % 2) * 16, y * 16 + 1, 31, 14); } }); brick.wrapS = T.RepeatWrapping; brick.repeat.x = 6; g.add(box(760, 24, 8, new T.MeshStandardMaterial({ map: brick }), 300, 12, -136)); fence(g, -138, 84, '#39415a');
  const wood = std('#4b3527'), tank = new T.Group(); tank.add(mesh(new T.CylinderGeometry(27, 28, 52, 24), wood, 0, 100, 0), mesh(new T.ConeGeometry(31, 22, 24), std('#2b2430'), 0, 137, 0)); for (const [x, z] of [[-18, -18], [18, -18], [-18, 18], [18, 18]]) tank.add(box(4, 78, 4, wood, x, 38, z)); for (let y = 82; y < 124; y += 11) tank.add(mesh(new T.TorusGeometry(28.3, .8, 6, 30).rotateX(Math.PI / 2), std('#17131c'), 0, y, 0)); tank.position.set(75, 0, -205); g.add(tank);
  for (const [t, col, w, x, y] of [['OPEN LATE', '#ff3fa0', 120, 230, 112], ['NOODLES', '#27f0c0', 92, 430, 100], ['HOTEL', '#ffb02e', 78, 560, 124]]) { const s = neon(t, col, w); s.position.set(x, y, -168); g.add(s, shine(col, w * 1.7, x, y, -172, .25)); g.add(box(w * .9, w / 4.4, 3, std('#15121f'), x, y, -171)); }
  const bulbs = []; for (const z of [-118, 92]) for (let i = 0; i <= 40; i++) { const x = -50 + i * 17.5, y = 112 - Math.sin((i % 10) / 10 * Math.PI) * 16; if (z < 0) { g.add(shine('#ffc766', 17, x, y, z, .7)); bulbs.push([x, y, z]); } } const im = new T.InstancedMesh(new T.SphereGeometry(1.5, 8, 8), glow('#ffdf9a', 1.6), bulbs.length); bulbs.forEach((b, i) => im.setMatrixAt(i, new T.Matrix4().setPosition(...b))); g.add(im);
  return { key: ['#ffe3c0', 3.1, 210, 290, 170], hemi: ['#7e8dff', '#3a2650', 1.5], rim: ['#ff8ac0', 1.3], fog: ['#2a1a48', 700, 2300], expo: 1.12 };
}
function harbour(g) {
  const r = rng(19); g.add(sky([[0, '#33336f'], [.25, '#7a4a8c'], [.38, '#e0665f'], [.46, '#ffa552'], [.5, '#ffe09a'], [.52, '#b0607a'], [1, '#3b2c4d']], (c, w, h) => { for (let i = 0; i < 70; i++) { const x = r() * w, y = h * (.27 + r() * .18), n = 60 + r() * 240; const q = c.createLinearGradient(0, y - 8, 0, y + 8); q.addColorStop(0, 'rgba(255,190,150,0)'); q.addColorStop(.5, `rgba(255,${170 + r() * 60 | 0},150,.35)`); q.addColorStop(1, 'rgba(160,70,120,0)'); c.fillStyle = q; c.beginPath(); c.ellipse(x, y, n, 3 + r() * 8, 0, 0, 7); c.fill(); } }));
  g.add(shine('#fff0b8', 760, 330, 105, -1500, .8), mesh(new T.CircleGeometry(66, 40), new T.MeshBasicMaterial({ color: '#fff6d8', fog: false, toneMapped: false }), 330, 105, -1500));
  const sea = mesh(new T.PlaneGeometry(4200, 1500), new T.MeshStandardMaterial({ color: '#7b4d6c', roughness: .28, metalness: .5, bumpScale: 3 }), 300, -14, -950); sea.rotation.x = -Math.PI / 2; g.add(sea);
  for (let i = 0; i < 70; i++) { const s = mesh(new T.PlaneGeometry(20 + r() * 90, 1.6 + r() * 2), new T.MeshBasicMaterial({ color: '#ffd592', transparent: true, opacity: .3 + r() * .4 }), 330 + (r() - .5) * (120 + i * 5), -12, -1350 + i * 14); s.rotation.x = -Math.PI / 2; g.add(s); }
  const steel = std('#7a2f38', { metalness: .3, roughness: .55 }), dark = std('#2a2536');
  for (const [x, z] of [[-90, -430], [180, -560], [560, -450]]) { const q = new T.Group(); for (const a of [-42, 42]) for (const b of [-30, 30]) q.add(box(8, 210, 8, steel, a, 105, b)); q.add(box(100, 9, 9, steel, 0, 130, 30), box(100, 9, 9, steel, 0, 130, -30), box(330, 11, 16, steel, 40, 212, 0), box(10, 76, 10, steel, 0, 250, 0), box(26, 20, 24, dark, 70, 197, 0), box(1.2, 70, 1.2, dark, 70, 154, 0), box(48, 16, 20, std('#2c7a86'), 70, 112, 0)); for (const [a, l] of [[-1, 135], [1, 215]]) { const c = box(l, 3, 3, steel, a * l / 2 * .93, 250, 0); c.rotation.z = -a * .36; q.add(c); } q.position.set(x, -10, z); g.add(q); g.add(shine('#ff4030', 20, x, 282, z)); }
  const ribs = canvas(256, 128, c => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 128); for (let x = 0; x < 256; x += 13) { const q = c.createLinearGradient(x, 0, x + 13, 0); q.addColorStop(0, 'rgba(0,0,0,.5)'); q.addColorStop(.4, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.28)'); c.fillStyle = q; c.fillRect(x, 6, 13, 116); } for (let i = 0; i < 50; i++) { c.fillStyle = `rgba(90,40,15,${r() * .45})`; c.fillRect(r() * 256, r() * 90, 2 + r() * 3, 10 + r() * 40); } });
  const cols = ['#d0483a', '#2c8794', '#e8a42f', '#4a5cae', '#d9d3c4', '#7f3d63'].map(color => new T.MeshStandardMaterial({ color, map: ribs, roughness: .6, metalness: .2 }));
  for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) { if (row > 1 && r() < .35 + row * .1) continue; g.add(box(92, 34, 38, cols[r() * 6 | 0], -80 + i * 95 + (row % 2) * 14, 17 + row * 34.5, -190 - r() * 8, true)); }
  fence(g, -138, 60, '#5b4a50');
  for (const x of [40, 560]) { g.add(box(5, 150, 5, dark, x, 75, -146), box(44, 5, 8, dark, x, 150, -142)); for (const d of [-15, 0, 15]) { g.add(box(10, 7, 4, glow('#fff3cf', 2), x + d, 145, -138)); g.add(shine('#ffe9b0', 46, x + d, 145, -135, .5)); } }
  return { key: ['#ffdfba', 3.2, -190, 210, 150], hemi: ['#ffc3a8', '#5b4356', 1.55], rim: ['#ffb27a', 1.8], fog: ['#d98a7c', 700, 3200], expo: 1.02 };
}
function depot(g) {
  const r = rng(31), wall = canvas(1024, 256, c => { c.fillStyle = '#5a3a30'; c.fillRect(0, 0, 1024, 256); for (let y = 0; y < 22; y++) for (let x = -1; x < 42; x++) { c.fillStyle = `hsl(${12 + r() * 9},${30 + r() * 12}%,${25 + r() * 11}%)`; c.fillRect(x * 25 + (y % 2) * 12, y * 12 + 1, 23, 10); } c.fillStyle = 'rgba(20,50,45,.8)'; c.fillRect(0, 196, 1024, 60); }); wall.wrapS = T.RepeatWrapping; wall.repeat.x = 2; g.add(mesh(new T.PlaneGeometry(1500, 330), new T.MeshStandardMaterial({ map: wall }), 300, 165, -262));
  const pane = canvas(128, 192, c => { const q = c.createLinearGradient(0, 0, 0, 192); q.addColorStop(0, '#cdf6ff'); q.addColorStop(1, '#5fb4c4'); c.fillStyle = q; c.beginPath(); c.arc(64, 64, 60, Math.PI, 0); c.lineTo(124, 190); c.lineTo(4, 190); c.fill(); c.strokeStyle = '#16302f'; c.lineWidth = 6; c.stroke(); c.lineWidth = 4; for (const x of [34, 64, 94]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 192); c.stroke(); } for (const y of [40, 80, 120, 160]) { c.beginPath(); c.moveTo(4, y); c.lineTo(124, y); c.stroke(); } });
  for (let i = 0; i < 9; i++) { const x = -180 + i * 120; g.add(mesh(new T.PlaneGeometry(74, 111), new T.MeshBasicMaterial({ map: pane, transparent: true }), x, 178, -260), shine('#9be8ff', 210, x, 180, -255, .18)); }
  const steel = std('#1d3f3c', { metalness: .5, roughness: .5 });
  for (let x = -180; x <= 780; x += 160) { g.add(box(9, 250, 9, steel, x, 125, -250), box(8, 9, 420, steel, x, 252, -50), box(5, 5, 420, steel, x, 226, -50)); for (let z = -240; z < 150; z += 42) { const b = box(3, 34, 3, steel, x, 239, z + 20); b.rotation.x = z / 42 % 2 ? .9 : -.9; g.add(b); } }
  for (const [x, col, no] of [[95, '#cf3b30', '9 CITY LOOP'], [455, '#e2a628', '4 END OF LINE']]) {
    const t = new T.Group(), body = std(col, { roughness: .3, metalness: .25 }), cream = std('#f3e7cc', { roughness: .4 }), k = std('#1a1d22'); t.add(box(300, 34, 58, body, 0, 27, 0, true), box(302, 5, 59, cream, 0, 45, 0), box(300, 30, 56, body, 0, 62, 0), box(304, 7, 60, cream, 0, 80, 0), box(280, 5, 46, k, 0, 86, 0), box(290, 9, 50, k, 0, 7, 0));
    for (let i = 0; i < 9; i++) t.add(box(24, 22, 1.5, glow('#ffe2a0', 1.05), -128 + i * 32, 62, 28.6), box(1.6, 22, 2.2, k, -128 + i * 32, 62, 28.8)); for (const a of [-100, 100]) for (const b of [-13, 13]) t.add(mesh(new T.CylinderGeometry(8, 8, 4, 20).rotateX(Math.PI / 2), k, a + b, 8, 27));
    const s = mesh(new T.PlaneGeometry(74, 12), new T.MeshBasicMaterial({ toneMapped: false, map: canvas(512, 84, c => { c.fillStyle = '#111'; c.fillRect(0, 0, 512, 84); c.fillStyle = '#ffc52e'; c.font = 'bold 58px monospace'; c.textAlign = 'center'; c.fillText(no, 256, 62, 490); }) }), 0, 81, 31); t.add(s); t.position.set(x, 0, -205); g.add(t);
  }
  for (let x = -60; x <= 660; x += 120) for (const z of [-95, 60]) { if (z > 0) continue; g.add(box(1, 70, 1, steel, x, 216, z), mesh(new T.ConeGeometry(15, 13, 24, 1, true), std('#0f2b2a', { side: T.DoubleSide, metalness: .5 }), x, 180, z), mesh(new T.SphereGeometry(5, 12, 10), glow('#fff2c8', 2.2), x, 175, z), shine('#ffe5a8', 95, x, 174, z, .55)); }
  const rail = std('#ffcf3a'); g.add(box(740, 2.5, 2.5, rail, 300, 26, -137), box(740, 2.5, 2.5, rail, 300, 14, -137)); for (let x = -60; x <= 660; x += 60) g.add(box(2.5, 27, 2.5, rail, x, 13, -137));
  return { key: ['#fff0d2', 3.3, 120, 330, 130], hemi: ['#bfeee6', '#6a4a30', 1.45], rim: ['#a8f0ff', .9], fog: ['#1f4441', 500, 1900], expo: 1.05 };
}

function hoops(g, k) {
  const pole = std(['#27304f', '#c14a34', '#1c5a4e'][k], { metalness: .5, roughness: .35 }), pad = std(['#ff3f8e', '#f0b13a', '#e8b431'][k], { roughness: .6 }), nets = [];
  const netTex = canvas(256, 128, c => { c.strokeStyle = '#fff'; c.lineWidth = 6; for (let i = -4; i < 13; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 128, 128); c.moveTo(i * 32 + 128, 0); c.lineTo(i * 32, 128); c.stroke(); } });
  const boardTex = canvas(512, 340, c => { c.fillStyle = 'rgba(225,240,255,.34)'; c.fillRect(0, 0, 512, 340); c.strokeStyle = '#fff'; c.lineWidth = 16; c.strokeRect(8, 8, 496, 324); c.strokeStyle = ['#ff3f8e', '#e2452e', '#e2452e'][k]; c.lineWidth = 12; c.strokeRect(176, 150, 160, 130); });
  for (const s of [0, 1]) {
    const d = s ? 1 : -1, x = RIM[s], b = x + d * 11; g.add(box(7, 88, 7, pole, x + d * 52, 44, 0, true), box(10, 48, 10, pad, x + d * 52, 24, 0, true)); const arm = box(42, 5, 5, pole, x + d * 32, 86, 0, true); g.add(arm, box(20, 3, 3, pole, x + d * 21, 74, 0));
    const board = mesh(new T.BoxGeometry(1.4, 34, 54), new T.MeshStandardMaterial({ map: boardTex, transparent: true, roughness: .12, metalness: .1, side: T.DoubleSide }), b, 80, 0, true); g.add(board, box(2, 1.6, 56, pole, b, 62.5, 0), box(3.5, 2.6, 10, std('#ff5a1f'), x + d * 9, RIM_Z - .5, 0));
    const rim = mesh(new T.TorusGeometry(7.6, .62, 10, 36).rotateX(Math.PI / 2), std('#ff5a1f', { metalness: .4, roughness: .35, emissive: '#6a1a00' }), x, RIM_Z, 0, true); g.add(rim);
    const net = mesh(new T.CylinderGeometry(7.4, 4.5, 13, 24, 6, true), new T.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: .3, side: T.DoubleSide, roughness: .9 }), x, RIM_Z - 6.8, 0); g.add(net); nets.push({ net, rim });
  }
  return nets;
}
function crowd(g) { // eight looks, each baked sitting back and cheering, then instanced
  const r = rng(91), shirts = ['#e8435a', '#2bb8d8', '#f2c12e', '#7d55e0', '#3fc77f', '#f0f0f0', '#ff8a3c', '#2f3b57'], pants = ['#27304a', '#4a3f38', '#1c1c24', '#5b6b86'], sets = [];
  const spots = []; for (let row = 0; row < 2; row++) for (let i = 0; i < 44; i++) if (r() < .93) spots.push({ x: -42 + i * 15.6 + (row % 2) * 7 + r() * 4, y: row * 11, z: -103 - row * 14, ph: r() * 6, s: .74 + r() * .14, q: (r() - .5) * .5 });
  for (let i = 0; i < 8; i++) {
    const ch = { ...BALLERS[(i * 5 + 2) % 16], h: 1, hairCol: ['#1a1212', '#3b2417', '#d8a24a', '#e8435a'][i % 4], shoe: '#eeeeee' }, rig = makeRig(ch, 0, 7, { shirt: shirts[i], shorts: pants[i % 4], trim: shirts[i], num: '#fff' });
    const bake = cheer => { poseRig(rig, { ch, i, x: 0, y: 52, z: 0, vx: 0, vy: 0, face: 1, state: 'free', t: 0, run: 0 }, false, { t: i, cheer, yaw: -Math.PI / 2 }, 0); return merge(Object.values(rig.bone).map(b => { const q = b.geometry.clone().applyMatrix4(b.matrixWorld); return q; })); };
    const mine = spots.filter((_, n) => n % 8 === i), m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, color: '#a8a2b0', envMapIntensity: .5 }), two = [false, true].map(c => { const im = new T.InstancedMesh(bake(c), m, mine.length); im.frustumCulled = false; g.add(im); return im; }); freeRig(rig); sets.push({ mine, two });
  }
  for (let row = 1; row < 2; row++) g.add(box(720, row * 11, 13, std('#2c2b38'), 300, row * 5.5, -103 - row * 14));
  const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), U = new T.Vector3(0, 1, 0);
  return (t, hype) => { for (const { mine, two } of sets) { two[0].visible = !hype; two[1].visible = hype; const im = two[hype ? 1 : 0]; mine.forEach((f, i) => { const j = hype ? Math.abs(Math.sin(t * 7 + f.ph)) * 5 : Math.sin(t * 2.4 + f.ph) * .35; im.setMatrixAt(i, M.compose(P.set(f.x, f.y + j, f.z), Q.setFromAxisAngle(U, f.q + (hype ? Math.sin(t * 5 + f.ph) * .12 : 0)), S.setScalar(f.s))); }); im.instanceMatrix.needsUpdate = true; } };
}
export function buildCourt(k, renderer) {
  const scene = new T.Scene(), g = new T.Group(); scene.add(g); const L = [rooftop, harbour, depot][k](g); g.add(floor(k)); const skirt = mesh(new T.PlaneGeometry(1800, 700), std(FLOOR[k].out, { roughness: .95 }), 300, -.4, 190); skirt.rotation.x = -Math.PI / 2; if (k !== 1) g.add(skirt); else { const q = mesh(new T.PlaneGeometry(1800, 620), std('#5a5a62'), 300, -.4, 70); q.rotation.x = -Math.PI / 2; g.add(q); }
  const nets = hoops(g, k), fans = crowd(g);
  scene.fog = new T.Fog(L.fog[0], L.fog[1], L.fog[2]); scene.add(new T.HemisphereLight(...L.hemi)); const back = new T.DirectionalLight(L.rim[0], L.rim[1]); back.position.set(260, 160, -260); back.target.position.set(300, 0, 0); scene.add(back, back.target);
  const key = new T.DirectionalLight(L.key[0], L.key[1]); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -230, right: 230, top: 170, bottom: -150, near: 40, far: 800 }); key.shadow.bias = -.0006; key.shadow.normalBias = .5; key.shadow.radius = 3; scene.add(key, key.target);
  const env = new T.Scene(); env.add(new T.HemisphereLight(L.hemi[0], L.hemi[1], 2), mesh(new T.SphereGeometry(400), new T.MeshBasicMaterial({ color: new T.Color(L.hemi[1]).lerp(new T.Color(L.hemi[0]), .35), side: T.BackSide }))); for (const [x, z, c] of [[-120, 60, L.key[0]], [120, 60, '#ffffff'], [0, -150, L.rim[0]]]) { const p = box(90, 40, 4, glow(c, 5), x, 130, z); p.lookAt(0, 0, 0); env.add(p); }
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .04).texture; scene.environmentIntensity = .55; pm.dispose();
  return { scene, expo: L.expo, update(t, hype, shake, x) { // the shadow box follows the camera in whole steps so edges do not crawl
    fans(t, hype); const sx = Math.round(x / 4) * 4; key.target.position.set(sx, 0, 0); key.position.set(sx + L.key[2] - 100, L.key[3], L.key[4]);
    nets.forEach(({ net, rim }, i) => { const s = shake[i], w = Math.sin(s * 34) * s; net.scale.set(1 - w * .4, 1 + w * .7, 1 - w * .4); net.position.y = RIM_Z - .3 - 6.5 * net.scale.y; rim.rotation.z = w * .16 * (i ? 1 : -1); });
  } };
}
