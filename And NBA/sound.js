// Original beat and effects, all synthesised.
let ac, out, noise, timer, beat = 0, next = 0;
export const sound = { on: localStorage.getItem('deuces-mute') !== '1' };
export function wake() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = sound.on ? .5 : 0; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate / 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
export function toggle() { sound.on = !sound.on; localStorage.setItem('deuces-mute', sound.on ? '0' : '1'); if (out) out.gain.value = sound.on ? .5 : 0; }
function tone(at, f0, f1, len, vol, type = 'square') { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); o.connect(g).connect(out); o.start(at); o.stop(at + len); }
function hiss(at, freq, len, vol) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + len); s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + len); }
const BASS = [41, 0, 0, 41, 0, 49, 0, 0, 55, 0, 0, 49, 0, 0, 37, 0];
export function music(on) {
  clearInterval(timer); if (!on || !ac) return; next = ac.currentTime + .05;
  timer = setInterval(() => {
    if (next < ac.currentTime - .5) next = ac.currentTime; // the tab was asleep
    while (next < ac.currentTime + .2) {
      const s = beat % 16, bar = beat >> 4 & 3;
      if (s === 0 || s === 7 || s === 10) tone(next, 130, 42, .16, .5, 'sine');
      if (s === 4 || s === 12) hiss(next, 1700, .13, .35);
      if (s % 2 === 0) hiss(next, 8000, .03, .12);
      if (BASS[s]) tone(next, BASS[s] * (bar === 3 ? 1.19 : 1) * 2, BASS[s] * 2, .17, .13, 'triangle');
      if (bar % 2 && s % 6 === 2) tone(next, [330, 392, 294][s % 3], 290, .09, .03);
      beat++; next += .163;
    }
  }, 60);
}
export function sfx(type) {
  if (!ac) return; const t = ac.currentTime;
  if (type === 'bounce') tone(t, 170, 70, .07, .16, 'sine');
  else if (type === 'pass' || type === 'shoot' || type === 'jump') hiss(t, 1100, .1, .12);
  else if (type === 'swish' || type === 'deep') { hiss(t, 4200, .25, .4); hiss(t + .1, 900, .4, .25); }
  else if (type === 'dunk') { tone(t, 150, 32, .4, .7, 'sawtooth'); hiss(t, 900, .5, .5); }
  else if (type === 'clang' || type === 'airball') { tone(t, 540, 500, .18, .14, 'triangle'); tone(t, 823, 800, .12, .1, 'triangle'); }
  else if (type === 'whistle' || type === 'violation' || type === 'end') { tone(t, 2100, 2200, .22, .08); }
  else if (type === 'steal' || type === 'block' || type === 'shove' || type === 'ankles') { hiss(t, 500, .16, .6); tone(t, 210, 80, .15, .3); }
  else if (type === 'lit' || type === 'perfect') [440, 554, 659].forEach((f, i) => tone(t + i * .06, f, f, .12, .1));
}
