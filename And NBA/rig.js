// Original 3D ballers: sculpted from smooth lathes and spheres, posed with two-bone IK. A rig faces +x, up is +y, its right hand is +z.
import * as T from 'three';
export const PX = 1.4, BALL_R = 3.6;
export const KIT = [{ shirt: '#ffb400', shorts: '#b3261e', trim: '#fff6df', num: '#7a1712' }, { shirt: '#1f8fe0', shorts: '#f7f7f2', trim: '#0f3f86', num: '#0f3f86' }];
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), clamp = T.MathUtils.clamp, lerp = T.MathUtils.lerp, ease = k => k * k * (3 - 2 * k);

// ---------- sculpting ----------
const LEG = 14.4, LIFT = (LEG - 12.5) * 2; // poses are written for 12.5 long bones and lifted to fit
let RAD = 20; // radial detail; the crowd is built with less
export function part(geo, col, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], warp } = {}) {
  if (warp) { const a = geo.attributes.position, v = V(); for (let i = 0; i < a.count; i++) { warp(v.fromBufferAttribute(a, i)); a.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); }
  const g = geo.index ? geo.toNonIndexed() : geo, at = g.attributes.position, c = new T.Color(), out = new Float32Array(at.count * 3);
  g.applyMatrix4(new T.Matrix4().compose(V(...p), new T.Quaternion().setFromEuler(new T.Euler(...r)), V(...s)));
  for (let i = 0; i < at.count; i++) { c.set(typeof col === 'function' ? col(at.getX(i), at.getY(i), at.getZ(i)) : col); c.toArray(out, i * 3); }
  g.setAttribute('color', new T.BufferAttribute(out, 3)); return g;
}
export function merge(list) {
  const g = new T.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) {
    const all = new Float32Array(list.reduce((n, q) => n + q.attributes[k].array.length, 0)); let o = 0;
    for (const q of list) { all.set(q.attributes[k].array, o); o += q.attributes[k].array.length; }
    g.setAttribute(k, new T.BufferAttribute(all, 3));
  }
  return g;
}
const curve = (rows, n) => new T.SplineCurve(rows.map(([y, r]) => new T.Vector2(r, y))).getPoints(n).map(v => (v.x = Math.max(.01, v.x), v));
const lathe = (rows, n = RAD, a, b) => new T.LatheGeometry(curve(rows, Math.ceil(n * .9)), n, a, b); // rows run bottom to top
const orb = (r, n = RAD) => new T.SphereGeometry(r, n, Math.ceil(n * .7));
const rod = (r, l) => new T.CapsuleGeometry(r, l, 3, Math.max(5, RAD >> 1));
const TORSO = [[-1.5, 5], [2, 4.7], [6, 5.6], [10, 6.8], [13, 6.8], [15, 5.4], [16.4, 3.4], [17.5, 2.4]];

function hairParts(ch) {
  const c = ch.hairCol, h = ch.hair, cap = (grow, th) => part(new T.SphereGeometry(3.95 + grow, RAD, RAD, 0, Math.PI * 2, 0, th), c, { p: [-.35, 5.5, 0], r: [0, 0, .32], s: [1.02, 1.2, .9] }), out = [];
  if (h === 1) out.push(cap(.2, 1.5));
  if (h === 2) out.push(part(orb(5.7, RAD * 1.6 | 0), c, { p: [-1.3, 8, 0], warp: v => v.multiplyScalar(1 + Math.sin(v.x * 3) * Math.sin(v.y * 3) * Math.sin(v.z * 3) * .06) }));
  if (h === 3) { out.push(cap(.12, 1.55)); for (let i = -3; i <= 3; i++) { out.push(part(new T.TorusGeometry(4.55, .42, 5, 14, 2.1), c, { p: [-.4, 5.5, i * .95], r: [0, 0, .75], s: [1, 1.12 - Math.abs(i) * .06, 1] })); out.push(part(rod(.5, 5.5), c, { p: [-4.1, 1.6, i * .8], r: [0, 0, -.18] })); } }
  if (h === 4) { out.push(cap(.1, 1.45)); out[0] = part(new T.SphereGeometry(4.05, RAD, RAD, 0, Math.PI * 2, 0, 1.45), '#1a1014', { p: [-.35, 5.5, 0], r: [0, 0, .32], s: [1.02, 1.2, .9] }); out.push(part(new T.TorusGeometry(3.95, .62, 8, RAD), c, { p: [-.1, 6.9, 0], r: [Math.PI / 2, 0, 0], s: [1, .9, 1.5] })); }
  if (h === 5) { out.push(cap(.5, 1.5)); out.push(part(new T.CylinderGeometry(3.4, 3.4, .45, RAD, 1, false, 0, Math.PI), c, { p: [2.9, 7.4, 0], r: [0, 0, -.1], s: [1.15, 1, 1] })); }
  if (h === 6) { out.push(cap(.2, 1.6)); out.push(part(orb(2.3), c, { p: [-4.1, 8.8, 0] })); }
  if (h === 7) { out.push(part(new T.SphereGeometry(4.02, RAD, RAD, 0, Math.PI * 2, 0, 1.4), '#2a1b18', { p: [-.35, 5.5, 0], r: [0, 0, .32], s: [1.02, 1.2, .9] })); for (let i = 0; i < 7; i++) out.push(part(new T.ConeGeometry(1.05, 3.6, 7), c, { p: [2.6 - i * 1.05, 10.6 - Math.abs(i - 2) * .55, 0], r: [0, 0, -.45 + i * .28], s: [1, 1, .6] })); }
  return out;
}
const dark = (hex, k) => '#' + new T.Color(hex).multiplyScalar(k).getHexString();

function shapes(ch, kit) {
  const sk = ch.skin, { shirt, shorts, trim } = kit, lip = dark(sk, .55), side = (x, z) => Math.abs(z) > 4.4 && Math.abs(x) < .8;
  const torso = [part(lathe(TORSO, RAD * 3), (x, y, z) => y > 16.1 || (y > 10.6 && Math.abs(z) > 5.1 - (y - 10.6) * .12) ? sk : (y > 15.5 ? trim : side(x, z) ? trim : shirt), { s: [.68, 1, 1] }), part(new T.CylinderGeometry(2.15, 2.6, 4.5, RAD), sk, { p: [.2, 18, 0] })];
  for (const z of [-1, 1]) torso.push(part(orb(2.65), sk, { p: [-.4, 13.9, z * 6.2], s: [.86, .92, .95] }));
  const hips = [part(lathe([[-6, 4.6], [-3, 6.2], [0, 6.1], [2.6, 5.5]]), (x, y, z) => y > 1.7 ? trim : side(x, z) ? trim : shorts, { s: [.76, 1, 1] })];
  const jaw = v => { if (v.y < 0) { const k = -v.y / 4; v.z *= 1 - k * .26; v.x += k * .5; } };
  const head = [part(orb(3.9, RAD * 1.3 | 0), sk, { p: [0, 5.2, 0], s: [.98, 1.22, .86], warp: jaw }),
    part(orb(.8, 8), sk, { p: [3.85, 4.75, 0], s: [1, 1.05, .95] }), part(rod(.42, 1.2), sk, { p: [3.75, 5.6, 0], r: [0, 0, .18] }),
    part(orb(1, 8), lip, { p: [3.35, 2.85, 0], s: [.5, .32, 1.25] })];
  for (const z of [-1, 1]) head.push(part(orb(.8, 9), '#fbfaf5', { p: [3.2, 5.5, z * 1.55], s: [.5, .6, 1.05] }), part(orb(.6, 8), '#160c0c', { p: [3.55, 5.5, z * 1.35], s: [.4, 1.05, .85] }),
    part(rod(.4, 1.5), '#1c1210', { p: [3.5, 6.75, z * 1.45], r: [Math.PI / 2 + z * .12, 0, 0] }), part(orb(1, 8), dark(sk, .9), { p: [-.2, 5, z * 3.35], s: [.7, 1.1, .4] }));
  if (ch.hair === 0 || ch.hair === 5 || ch.speed < 62) head.push(part(new T.SphereGeometry(3.98, RAD, RAD, 0, Math.PI * 2, 2.25, .9), '#1a1110', { p: [.12, 5.2, 0], s: [.99, 1.22, .86], warp: jaw }));
  head.push(...hairParts(ch));
  const buff = .86 + ch.dunk / 420, armU = [part(lathe([[-9.4, 1.55], [-7, 1.8], [-4.5, 2.15], [-1.5, 2.4], [.6, 2.05], [2, .3]]), sk, { s: [buff, 1, buff] })];
  const hand = (z, open) => { const o = [part(orb(1.55, 10), sk, { p: [.1, -9.9, 0], s: [.62, 1.15, .95] })]; for (let i = 0; i < 4; i++) o.push(part(rod(.36, 1.9), sk, { p: [.25, -12.3 + Math.abs(i - 1.4) * .25, (i - 1.5) * .76], r: [(i - 1.5) * -open, 0, .16] })); o.push(part(rod(.42, 1.4), sk, { p: [.7, -10.3, z * -1.55], r: [z * .75, 0, .3] })); return o; };
  const armL = z => [part(lathe([[-9, 1.05], [-7.5, 1.12], [-4.5, 1.55], [-2, 1.85], [0, 1.55], [1.2, .3]]), sk, { s: [buff, 1, buff] }), part(new T.CylinderGeometry(1.4, 1.4, 1.7, RAD), z > 0 ? trim : sk, { p: [0, -7.4, 0], s: [z > 0 ? 1 : .7, 1, z > 0 ? 1 : .7] }), ...hand(z, .12)];
  const thigh = [part(lathe([[-13, 2.15], [-10, 2.5], [-6, 3.3], [0, 3.6]]), sk), part(lathe([[-11.6, 4.8], [-10.6, 4.8], [-6, 4.4], [0, 3.9], [2.4, 2.2]]), (x, y, z) => y < -10.4 ? trim : Math.abs(z) > 3.6 && Math.abs(x) < .8 ? trim : shorts, { s: [.95, 1, .9] })];
  const shin = [part(lathe([[-12.3, 1.2], [-9.5, 1.35], [-5.5, 1.95], [-3, 2.2], [0, 1.95], [1.6, .4]]), sk, { warp: v => { v.x -= Math.max(0, 1 - Math.abs(v.y + 4) / 5) * .55; } }), part(lathe([[-12.4, 1.65], [-9, 1.6], [-7.6, 1.72], [-7.4, 1.4]]), (x, y) => y > -8.6 && y < -8 ? trim : '#f6f6f6')];
  const sole = v => { v.z *= 1 + (v.x > 1 ? .12 : -.06); };
  const foot = [part(new T.SphereGeometry(1, RAD, RAD >> 1, 0, Math.PI * 2, 0, Math.PI / 2), ch.shoe, { p: [1.6, -1.6, 0], s: [4.7, 3, 2.15], warp: sole }), part(new T.CylinderGeometry(1.95, 2.25, 3, RAD), ch.shoe, { p: [-.7, -.1, 0], s: [1.1, 1, .88] }),
    part(new T.CylinderGeometry(1, 1, .85, RAD), '#ffffff', { p: [1.6, -1.8, 0], s: [4.9, 1, 2.3], warp: sole }), part(rod(.32, 2.2), trim, { p: [1.2, .1, 1.72], r: [0, 0, -.75] }), part(rod(.32, 2.2), trim, { p: [1.2, .1, -1.72], r: [0, 0, -.75] })];
  return { hips, torso, head, armUL: armU, armUR: armU, armLL: armL(-1), armLR: armL(1), thighL: thigh, thighR: thigh, shinL: shin, shinR: shin, footL: foot, footR: foot };
}
const ramp = new T.DataTexture(new Uint8Array([95, 95, 168, 255, 255]), 5, 1, T.RedFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
export const cel = (o = {}) => new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...o });
const mat = cel();
// Outline: the back faces, swollen along the normals and pushed away so they only show around the silhouette.
export const ink = new T.MeshBasicMaterial({ color: '#1a0f1c', side: T.BackSide, fog: false, toneMapped: false });
ink.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * .5;').replace('#include <project_vertex>', `#include <project_vertex>
  vec4 far = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - 5., 1.); gl_Position.z = far.z / far.w * gl_Position.w;`); };
function numberTex(n, col) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'); c.font = '900 104px Impact, "Arial Black", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 9; c.strokeStyle = '#fff'; c.lineWidth = 16; c.strokeText(n, 64, 70); c.fillStyle = col; c.fillText(n, 64, 70);
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function makeRig(ch, team, detail = 20, kit = KIT[team]) {
  RAD = detail; const root = new T.Group(), bone = {}, parts = shapes(ch, kit);
  for (const k in parts) { const m = new T.Mesh(merge(parts[k]), mat); m.castShadow = true; m.receiveShadow = false; if (detail > 12) m.add(new T.Mesh(m.geometry, ink)); if (/thigh|shin/.test(k)) m.scale.y = LEG / 12.5; root.add(bone[k] = m); }
  if (detail > 12) {
    const tex = numberTex(String((ch.handle * 7 + ch.dunk) % 90 + 1), kit.num), m = new T.MeshBasicMaterial({ map: tex, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
    const band = curve(TORSO, 40).filter(v => v.y > 4.6 && v.y < 12.2).map(v => new T.Vector2(v.x + .13, v.y));
    for (const [a, w] of [[Math.PI / 2, 1.25], [-Math.PI / 2, 1.35]]) { const g = new T.LatheGeometry(band, 14, a - w / 2, w); g.scale(.7, 1, 1); bone.torso.add(new T.Mesh(g, m)); }
    root.userData.free = () => { tex.dispose(); m.dispose(); };
  }
  root.scale.setScalar(ch.h);
  return { root, bone, ch, pose: null, yaw: null, hand: [V(), V()] };
}
export function freeRig(r) { r.root.removeFromParent(); r.root.traverse(o => o.geometry?.dispose()); r.root.userData.free?.(); }

// ---------- posing ----------
const X = V(), Y = V(), Z = V(), M = new T.Matrix4(), a = V(), b = V(), d = V(), q = V();
function lay(m, from, to, front) { Y.subVectors(from, to).normalize(); X.copy(front).addScaledVector(Y, -front.dot(Y)).normalize(); Z.crossVectors(X, Y); m.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); m.position.copy(from); }
function limb(up, low, root, target, l1, l2, pole, flip) { // returns the end point
  d.subVectors(target, root); const L = clamp(d.length(), 4, l1 + l2 - .08); d.normalize();
  const cs = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sn = Math.sqrt(1 - cs * cs);
  q.copy(pole).addScaledVector(d, -pole.dot(d)); if (q.lengthSq() < .001) q.set(0, 0, 1); q.normalize();
  const mid = a.copy(root).addScaledVector(d, l1 * cs).addScaledVector(q, l1 * sn).clone(), end = b.copy(root).addScaledVector(d, L).clone(), front = q.clone().multiplyScalar(flip);
  lay(up, root, mid, front); lay(low, mid, end, front); return end;
}
const base = () => ({ hx: 0, hy: 24.5, hz: 0, pit: .12, twi: 0, rol: 0, hp: 0, ht: 0, lx: 0, ly: 0, lz: -4.6, rx: 0, ry: 0, rz: 4.6, lp: 0, rp: 0, ax: 4, ay: 23, az: -9.5, bx: 4, by: 23, bz: 9.5 });

function want(p, has, w, rig) {
  const P = base(), s = p.state, t = w.t, sp = Math.hypot(p.vx, p.vy * PX), go = clamp(sp / 75, 0, 1), ph = p.run / 27 * Math.PI / 2, guard = !has && w.defend;
  const feet = (lx, lz, rx, rz) => { P.lx = lx; P.lz = lz; P.rx = rx; P.rz = rz; };
  const breathe = Math.sin(t * 3.2 + p.i * 2);
  if (guard) { P.hy = 20 + breathe * .4; P.pit = .42; P.hp = -.3; feet(1, -8.5, 0, 8.5); Object.assign(P, { ax: 8, ay: 27 + breathe, az: -17, bx: 9, by: 25 - breathe, bz: 17 }); }
  else if (has) { P.hy = 21.5; P.pit = .32; P.hp = -.22; feet(3.5, -6, -3, 6); Object.assign(P, { ax: 10, ay: 27, az: -9 }); }
  else P.hy += breathe * .25;
  if (go > .08) { // running gait: half the cycle on the ground, half swinging through
    const foot = o => { const k = ((ph + o) / (Math.PI * 2) % 1 + 1) % 1, g = k < .5; const u = g ? k * 2 : k * 2 - 1; return g ? [lerp(12, -13, u), 0, u > .7 ? -(u - .7) * 2.4 : 0] : [lerp(-13, 12, ease(u)), Math.sin(u * Math.PI) * (12 - u * 4), lerp(-1, .25, u)]; };
    const [fl, fr] = [foot(0), foot(Math.PI)], sw = Math.cos(ph), m = (k, v) => { P[k] = lerp(P[k], v, go); };
    m('lx', fl[0]); m('ly', fl[1]); m('lp', fl[2]); m('rx', fr[0]); m('ry', fr[1]); m('rp', fr[2]); m('lz', -3.2); m('rz', 3.2);
    m('hy', (guard ? 21 : 23) + Math.abs(Math.sin(ph)) * 1.7); m('pit', has ? .36 : .3); m('hp', -.2); m('twi', sw * .24);
    if (!guard) { m('ax', 2 - sw * 10); m('ay', 27 + Math.abs(sw) * 3); m('az', -8.5); m('bx', 2 + sw * 10); m('by', 27 + Math.abs(sw) * 3); m('bz', 8.5); }
  }
  if (has && (s === 'free' || s === 'reach')) { P.bx = 9; P.by = Math.max(18.5, 8 + Math.abs(Math.sin(t * 9)) * 22); P.bz = 9; }
  if (s === 'windup') { const k = ease(clamp(p.t / .32, 0, 1)); Object.assign(P, { hy: lerp(19, 25.5, k), pit: lerp(.3, .02, k), hp: -.15, twi: -.1, ax: lerp(9, 5, k), ay: lerp(28, 48, k), az: -3, bx: lerp(9, 3.5, k), by: lerp(27, 48.5, k), bz: 3.4 }); feet(1, -4.5, 3, 4.5); }
  else if (s === 'air') {
    const block = w.jumping; P.hy = 26; P.pit = block ? -.05 : .04; P.lx = -4; P.ly = 2; P.lp = -.7; P.rx = -1; P.ry = .5; P.rp = -.6; P.hp = -.35;
    block ? Object.assign(P, { ax: 5, ay: 54, az: -7, bx: 7, by: 58, bz: 5 }) : Object.assign(P, { ax: 6, ay: 45, az: -6, bx: 9, by: 54, bz: 5 });
  } else if (s === 'dunk') {
    const k = p.t / p.dur, u = ease(clamp((k - .55) / .45, 0, 1)), z = p.ch.slam;
    Object.assign(P, { hy: 25, pit: lerp(-.12, .3, u), twi: lerp(.55, -.2, u), lx: -9, ly: 9, lp: -1.1, rx: 5, ry: 10, rp: -.5, hp: -.3, ax: 9, ay: 38, az: -11, bx: lerp(-9, 13, u), by: lerp(52, 55, u), bz: 8 });
    if (z === 1) Object.assign(P, { ax: lerp(-6, 13, u), ay: 54, az: -4, bz: 4, twi: 0, lx: -6, rx: -4 });
    if (z === 2) { const c = Math.PI * (.6 + clamp(k * 1.25, 0, 1) * 2); P.bx = Math.cos(c) * -14 + 1; P.by = 40 + Math.sin(c) * -17; if (k > .8) { P.bx = 13; P.by = 55; } }
  } else if (s === 'hang') { const c = Math.sin(p.t * 11) * 5; Object.assign(P, { hy: 25, pit: -.1, lx: 3 + c, ly: 5, rx: 5 + c, ry: 7, lp: -.6, rp: -.6, ax: 6, ay: 40, az: -12, hp: .2 }); rig.root.worldToLocal(q.set(w.rim.x, w.rim.y + 1, 2)); P.bx = q.x - 2; P.by = q.y + 1; P.bz = q.z; }
  else if (s === 'trick') {
    const c = p.t / p.dur * Math.PI * 2, L = Math.sin(c); Object.assign(P, { hy: 18, pit: .5, rol: L * .2, twi: L * .45, hp: -.4, hz: L * 3 }); feet(5, -9, -5, 9); P.ry = Math.max(0, -L) * 4; P.ly = Math.max(0, L) * 4;
    const y = 17 + Math.abs(Math.cos(c)) * 5; p.ch.trick === 2 ? Object.assign(P, { ax: -9, ay: y, az: -6, bx: -9, by: y, bz: 7 }) : Object.assign(P, { ax: 9, ay: y, az: -8 + L * 5, bx: 9, by: y, bz: 8 + L * 5 });
  } else if (s === 'reach') { const k = Math.sin(clamp(p.t / p.dur, 0, 1) * Math.PI); Object.assign(P, { hy: 19, pit: .55 + k * .2, twi: k * .5, hp: -.45 }); feet(11, -5, -9, 6); if (!has) Object.assign(P, { ax: -4, ay: 27, az: -15, bx: 10 + k * 13, by: 24, bz: 5 - k * 5 }); }
  else if (s === 'down') { const up = clamp((p.t - p.dur + .35) / .35, 0, 1); if (up === 0) Object.assign(P, { hx: -6, hy: 5.5, pit: -.75, hp: .55, lx: 15, ly: .5, lz: -7, rx: 9, ry: 0, rz: 8, lp: .8, rp: 0, ax: -17, ay: 3, az: -11, bx: -17, by: 3, bz: 11, ht: Math.sin(t * 6) * .4 }); else P.hy = lerp(14, 23, up); }
  else if (w.idle !== undefined && !w.cheer) { // bystanders
    const i = w.idle; feet(1, -5, 0, 5);
    if (i === 0 || i === 5) Object.assign(P, { hy: 12, hx: -5, pit: .35, lx: 8, lz: -6, rx: 9, rz: 6, ax: 9, ay: 16, az: -5, bx: 9, by: 16, bz: 5, ht: i ? .5 : -.3 }); // sitting
    if (i === 1) Object.assign(P, { rol: .18, twi: .5, ax: 7, ay: 48, az: -13, bx: 9, by: 26, bz: 13, rx: 4, rz: 8 }); // dancing
    if (i === 2) Object.assign(P, { ax: 11, ay: 42, az: -2, bx: 11, by: 42, bz: 2 }); // filming
    if (i === 3) Object.assign(P, { ax: 7, ay: 30, az: 4, bx: 7.5, by: 31, bz: -4, pit: -.04 }); // arms folded
    if (i === 4) Object.assign(P, { twi: .7, ht: .6, ax: 2, ay: 22, az: -10, bx: 12, by: 33, bz: 4 }); // talking
    if (i === 6) Object.assign(P, { ax: 5, ay: 24, az: -9, bx: 6, by: 53, bz: 9 }); // one hand up
    if (i === 7) Object.assign(P, { ax: 1, ay: 24.5, az: -8, bx: 1, by: 24.5, bz: 8, pit: 0 }); // hands on hips
  } else if (w.cheer && !has) { const j = Math.abs(Math.sin(t * 7 + p.i)); Object.assign(P, { hy: 24.5 + j, ax: 5, ay: 46 + j * 5, az: -12, bx: 7, by: 48 + j * 5, bz: 11, hp: .25, pit: -.05 }); }
  if (s !== 'down') { P.hy += LIFT; P.ay += LIFT; if (s !== 'hang' && !(has && (s === 'free' || s === 'reach'))) P.by += LIFT; }
  return P;
}

export function poseRig(rig, p, has, w, dt) { // dt 0 snaps straight to the pose
  const { root, bone, ch } = rig, s = p.state;
  root.position.set(p.x, p.z, (p.y - 52) * PX);
  let yaw = p.face > 0 ? 0 : Math.PI; const sp = Math.hypot(p.vx, p.vy * PX);
  if (w.look && !has && s !== 'dunk' && s !== 'hang' && (w.defend || sp < 22)) yaw = Math.atan2(-(w.look.z - root.position.z), w.look.x - p.x);
  else if (s === 'free' && sp > 22) yaw = Math.atan2(-p.vy * PX, p.vx);
  if (w.rim && (s === 'windup' || s === 'dunk' || s === 'hang')) yaw = Math.atan2(root.position.z, w.rim.x - p.x);
  if (w.yaw !== undefined) yaw = w.yaw;
  if (rig.yaw === null || !dt) rig.yaw = yaw; else rig.yaw += Math.atan2(Math.sin(yaw - rig.yaw), Math.cos(yaw - rig.yaw)) * Math.min(1, dt * 13);
  let spin = 0; if (s === 'dunk' && ch.slam === 3) spin = -ease(clamp(p.t / p.dur, 0, 1)) * Math.PI * 2; if (s === 'trick' && ch.trick === 1) spin = ease(clamp(p.t / p.dur, 0, 1)) * Math.PI * 2;
  root.rotation.y = rig.yaw + spin; root.updateMatrixWorld();
  const P = want(p, has, w, rig); if (!rig.pose || !dt) rig.pose = P; else { const k = 1 - Math.exp(-dt * (s === 'dunk' || s === 'hang' ? 26 : 19)); for (const i in P) rig.pose[i] += (P[i] - rig.pose[i]) * k; }
  const o = rig.pose, hip = V(o.hx, o.hy, o.hz);
  bone.hips.position.copy(hip); bone.hips.rotation.set(o.rol * .5, -o.twi * .5, -o.pit * .35, 'YXZ');
  bone.torso.position.set(o.hx, o.hy + 1.5, o.hz); bone.torso.rotation.set(o.rol, o.twi, -o.pit, 'YXZ'); bone.torso.updateMatrix();
  const on = (x, y, z) => V(x, y, z).applyMatrix4(bone.torso.matrix);
  bone.head.position.copy(on(.4, 17.4, 0)); bone.head.scale.setScalar(.8); bone.head.rotation.set(0, o.ht + o.twi * .3, -o.pit - o.hp, 'YXZ');
  for (const [n, z, fx, fy, fz, pitch] of [['L', -3.3, o.lx, o.ly, o.lz, o.lp], ['R', 3.3, o.rx, o.ry, o.rz, o.rp]]) {
    const end = limb(bone['thigh' + n], bone['shin' + n], hip.clone().add(V(0, -1.5, z)), V(fx, 2.2 + fy, fz), LEG, LEG - .1, V(1, .12, z * .06), 1), f = bone['foot' + n]; f.position.copy(end); f.rotation.set(0, -z * .05, pitch); if (pitch < 0 && fy < 1) f.position.y += -pitch * 1.6;
  }
  for (const [i, n, z, x, y, zz] of [[0, 'L', -1, o.ax, o.ay, o.az], [1, 'R', 1, o.bx, o.by, o.bz]]) {
    const sh = on(-.3, 13.6, z * 6.6), low = bone['armL' + n], end = limb(bone['armU' + n], low, sh, V(x, y, zz), 9, 8.6, y > 40 ? V(.5, -.2, z * 1) : V(-.75, -.75, z * .55), -1);
    rig.hand[i].copy(end).addScaledVector(V(0, -1, 0).applyQuaternion(low.quaternion), 3.4);
  }
  root.updateMatrixWorld(true);
}
export function heldBall(rig, p, t, out) { // where the ball sits in this pose, in world space
  const s = p.state, [l, r] = rig.hand;
  if (s === 'windup') out.copy(l).lerp(r, .5).add(q.set(1, 2.2, 0));
  else if (s === 'dunk') p.ch.slam === 1 ? out.copy(l).lerp(r, .5).add(q.set(.5, 2.5, 0)) : out.copy(r).add(q.set(1.2, 2.2, 0));
  else if (s === 'trick') { const c = p.t / p.dur * Math.PI * 2; out.set(p.ch.trick === 2 ? -9 : 10, 4 + Math.abs(Math.cos(c)) * 11, Math.cos(c) * 9); }
  else out.set(10, BALL_R + Math.abs(Math.sin(t * 9)) * 17, 9.2);
  return rig.root.localToWorld(out);
}
