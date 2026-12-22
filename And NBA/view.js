// Camera, effects and the bridge from match state to 3D.
import * as T from 'three';
import { RIM, RIM_Z } from './sim.js';
import { PX, BALL_R, ink, cel, makeRig, freeRig, poseRig, heldBall } from './rig.js';
import { buildCourt, halo } from './courts.js';
const Zof = y => (y - 52) * PX;

function ballMesh() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d'); c.fillStyle = '#d9621f'; c.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 9000; i++) { c.fillStyle = i % 2 ? 'rgba(90,30,0,.25)' : 'rgba(255,190,120,.2)'; c.fillRect(Math.random() * 512, Math.random() * 256, 2, 2); }
  c.strokeStyle = '#1d0f0a'; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 128); c.lineTo(512, 128); for (const x of [0, 256, 512]) { c.moveTo(x, 0); c.lineTo(x, 256); } c.stroke(); for (const x of [128, 384]) { c.beginPath(); c.ellipse(x, 128, 62, 92, 0, 0, 7); c.stroke(); }
  const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; const m = new T.Mesh(new T.SphereGeometry(BALL_R, 28, 20), cel({ map: t, vertexColors: false })); m.castShadow = true; m.add(new T.Mesh(m.geometry, ink)); return m;
}
export function createView(cv) {
  const R = new T.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NeutralToneMapping;
  // the scene is drawn small, then stretched to chunky pixels with a limited palette
  const small = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, uniforms: { map: { value: small.texture } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `
    uniform sampler2D map; varying vec2 v;
    void main(){ gl_FragColor = vec4(texture2D(map, v).rgb, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 c = gl_FragColor.rgb; float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.22); c = (c - .5) * 1.08 + .5;
      vec2 p = mod(floor(gl_FragCoord.xy), 2.); float d = (p.x * 2. + p.y * 3. - 4. * p.x * p.y) / 4. - .375; // 2x2 dither between palette steps
      gl_FragColor.rgb = clamp(floor(c * 13. + .5 + d * .55) / 13., 0., 1.); }` })), post = new T.Scene(), flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; post.add(quad);
  const paint = (scene, camera) => { R.setRenderTarget(small); R.render(scene, camera); R.setRenderTarget(null); R.render(post, flat); };
  const cam = new T.PerspectiveCamera(27, 1, 5, 4000), courts = [], look = new T.Vector3(300, 40, 0), eye = new T.Vector3(300, 130, 300), tmp = new T.Vector3(), live = new T.Group(), ball = ballMesh(), was = new T.Vector3();
  let W = 1, H = 1, rigs = [], stage = null, now = 0, kick = 0;
  const ring = new T.Mesh(new T.RingGeometry(10.5, 12.6, 40), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthWrite: false, toneMapped: false })); ring.rotation.x = -Math.PI / 2;
  const tip = new T.Mesh(new T.ConeGeometry(3.4, 6, 4), new T.MeshBasicMaterial({ color: '#ffb020', toneMapped: false })); tip.rotation.x = Math.PI;
  // sparks, dust and flames share one pool
  const N = 260, fx = Array.from({ length: N }, () => ({ life: 0 })), pg = new T.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3); let next = 0;
  pg.setAttribute('position', new T.BufferAttribute(pos, 3)); pg.setAttribute('color', new T.BufferAttribute(col, 3)); const pts = new T.Points(pg, new T.PointsMaterial({ size: 9, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); pts.frustumCulled = false;
  const spark = (x, y, z, vx, vy, vz, life, color, g = 0) => { Object.assign(fx[next = (next + 1) % N], { x, y, z, vx, vy, vz, life, max: life, c: new T.Color(color), g }); };
  live.add(ball, ring, tip, pts);
  const size = () => { const h = Math.round(W < H ? H / W * 270 : 330), w = Math.round(h * W / H); R.setPixelRatio(1); R.setSize(w, h, false); small.setSize(w, h); cam.aspect = W / H; cam.updateProjectionMatrix(); };
  const rnd = n => (Math.random() - .5) * n;

  return {
    info: R.info,
    resize(w, h) { W = w; H = h; size(); },
    match(g, k) {
      rigs.forEach(freeRig); rigs = g.players.map(p => { const r = makeRig(p.ch, p.team); live.add(r.root); return r; });
      stage = courts[k] ??= buildCourt(k, R); stage.scene.add(live); R.toneMappingExposure = stage.expo; look.set(300, 40, 0); fx.forEach(f => { f.life = 0; });
    },
    boom(p) { kick = 1; const x = RIM[1 - p.team]; for (let i = 0; i < 46; i++) spark(x + rnd(8), RIM_Z + rnd(5), rnd(10), rnd(130), 20 + Math.random() * 90, rnd(130), .5 + Math.random() * .5, i % 3 ? '#ffb545' : '#ffffff', 190); },
    project(p, h) { tmp.set(p.x, p.z + h, Zof(p.y)).project(cam); return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H }; },
    portrait(ch, team) {
      const s = new T.Scene(), rig = makeRig(ch, team), c = new T.PerspectiveCamera(24, .75, 1, 400), out = document.createElement('canvas'); out.width = 120; out.height = 160;
      s.background = new T.Color(team ? '#ffd257' : '#38b3a6'); s.add(rig.root, new T.HemisphereLight('#ffffff', '#d9a878', 1.9)); for (const [x, y, z, col2, n] of [[60, 80, 70, '#fff1dc', 3.4], [-70, 60, -60, '#ffffff', 1]]) { const l = new T.DirectionalLight(col2, n); l.position.set(x, y, z); s.add(l); }
      poseRig(rig, { ch, i: 0, x: 0, y: 52, z: 0, vx: 0, vy: 0, face: 1, state: 'free', t: 0, run: 0 }, false, { t: 1, yaw: -1.05 }, 0);
      c.position.set(0, 47 * ch.h, 92 * ch.h); c.lookAt(0, 39 * ch.h, 0); const old = R.toneMappingExposure; R.toneMappingExposure = 1; R.setPixelRatio(1); R.setSize(120, 160, false); small.setSize(120, 160); paint(s, c); out.getContext('2d').drawImage(cv, 0, 0); freeRig(rig); R.toneMappingExposure = old; size(); return out.toDataURL();
    },
    draw(s, o) {
      const dt = Math.min(.05, o.dt || 0), b = s.ball, rate = o.replay === null ? 1 : .5; now += dt; kick = Math.max(0, kick - dt * 2.2);
      ball.position.set(b.x, Math.max(BALL_R, b.z), Zof(b.y));
      s.players.forEach((p, i) => {
        const has = b.holder === i, foe = b.holder !== null && s.players[b.holder].team !== p.team;
        poseRig(rigs[i], p, has, { t: s.t, look: ball.position, rim: { x: RIM[1 - p.team], y: RIM_Z }, defend: foe && s.phase !== 'scored', jumping: s.poss !== p.team, cheer: s.phase === 'scored' && s.next !== p.team }, dt * rate);
        if (has) heldBall(rigs[i], p, s.t, ball.position);
        if (p.lit > 0 && dt && Math.random() < .8) { const v = rigs[i].hand[Math.random() * 2 | 0]; tmp.copy(v); rigs[i].root.localToWorld(tmp); spark(tmp.x + rnd(4), tmp.y + rnd(4), tmp.z + rnd(4), rnd(12), 34 + Math.random() * 30, rnd(12), .5, Math.random() < .5 ? '#ff5a1c' : '#ffb42e'); spark(p.x + rnd(14), 4 + Math.random() * 30, Zof(p.y) + rnd(12), 0, 40, 0, .45, '#ff4a12'); }
        if (p.state === 'down' && dt && Math.random() < .25) spark(p.x + rnd(16), 24, Zof(p.y) + rnd(16), rnd(20), 12, rnd(20), .5, '#7fe9ff');
        if (p.z === 0 && Math.hypot(p.vx, p.vy) > 85 && dt && Math.random() < .12) spark(p.x, 1.5, Zof(p.y), -p.vx * .15 + rnd(8), 7, rnd(8), .35, '#4a4650');
      });
      const mv = tmp.copy(ball.position).sub(was); if (mv.length() < 60) { ball.rotation.z -= mv.x / BALL_R * .6; ball.rotation.x += (mv.z + mv.y * .25) / BALL_R * .6; } was.copy(ball.position);
      const me = s.players[o.ctl]; ring.visible = tip.visible = !!me; if (me) { ring.position.set(me.x, .5, Zof(me.y)); ring.material.color.set(me.lit > 0 ? '#ff3a1c' : '#fff'); tip.position.set(me.x, me.z + 64 * me.ch.h + Math.sin(now * 5) * 1.5, Zof(me.y)); }
      fx.forEach((f, i) => { if (f.life > 0) { f.life -= dt; f.vy -= f.g * dt; f.x += f.vx * dt; f.y = Math.max(1, f.y + f.vy * dt); f.z += f.vz * dt; } const k = f.life > 0 ? f.life / f.max : 0; pos[i * 3] = f.x || 0; pos[i * 3 + 1] = k ? f.y : -500; pos[i * 3 + 2] = f.z || 0; if (f.c) { col[i * 3] = f.c.r * k; col[i * 3 + 1] = f.c.g * k; col[i * 3 + 2] = f.c.b * k; } }); pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
      const tan = Math.tan(cam.fov * Math.PI / 360), tall = cam.aspect < 1;
      if (o.replay !== null) { const side = ball.position.x > 300 ? 1 : -1, a = o.replay * .9 - .2; tmp.set(ball.position.x * .8 + RIM[side > 0 ? 1 : 0] * .2, 46, ball.position.z * .5); look.lerp(tmp, o.replay < .03 ? 1 : .12); const d = tall ? 260 : 215; eye.set(look.x - side * Math.sin(a + .5) * d, 34 + o.replay * 26, Math.cos(a + .5) * d); }
      else {
        const d = Math.max(tall ? 0 : 290, 66 / (tan * cam.aspect)), lead = b.holder !== null ? s.players[b.holder].face * 16 : 0, edge = tan * cam.aspect * d; const x = T.MathUtils.clamp(ball.position.x + lead, Math.min(300, edge - 28), Math.max(300, 628 - edge)); look.x += (x - look.x) * Math.min(1, dt * 4.5); look.y = tall ? 52 : 34; look.z = -4;
        eye.set(look.x + (o.demo ? Math.sin(now * .15) * 60 : 0), look.y + d * .33, d * .944 * (1 - kick * .07)); if (kick > 0) eye.y += Math.sin(now * 70) * kick * 2.2;
      }
      cam.position.copy(eye); cam.lookAt(look); stage.update(now, o.hype, o.shake, look.x); paint(stage.scene, cam);
    },
  };
}
