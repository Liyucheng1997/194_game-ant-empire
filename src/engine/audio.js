// 声音：全部实时合成。森林环境声、脚步、撕咬、蚁酸、雨雷，以及随情境变化的生成式配乐（带卷积混响）
const R = (a, b) => a + Math.random() * (b - a);
let ac, master, sfx, mus, amb, rev, noiseB, last = {}, rainG, windG, step = 0, chord = 0, timer;
const vol = { master: 0.8, music: 0.55, sfx: 0.85 };
const N = (n) => 220 * Math.pow(2, n / 12);
function init() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; } ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; master = ac.createGain(); master.gain.value = vol.master; comp.connect(master).connect(ac.destination);
  const bus = (v) => { const g = ac.createGain(); g.gain.value = v; g.connect(comp); return g; }; sfx = bus(vol.sfx); mus = bus(vol.music); amb = bus(vol.sfx * 0.7);
  noiseB = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); { const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const ir = ac.createBuffer(2, ac.sampleRate * 3.2, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / d.length; l += ((Math.random() * 2 - 1) - l) * (0.9 - 0.75 * t); d[i] = l * Math.pow(1 - t, 2.8); } }
  rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.9; rev.connect(rg).connect(mus);
  const loop = (type, f, q) => { const s = ac.createBufferSource(); s.buffer = noiseB; s.loop = true; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(amb); s.start(); return g; };
  windG = loop('lowpass', 420, 0.4); rainG = loop('bandpass', 1900, 0.35);
}
const gate = (k, ms) => { const n = performance.now(); if (last[k] && n - last[k] < ms) return true; last[k] = n; return false; };
function tone(f, d, type, v, to, bus, when = 0, at = 0.006, send = 0) { if (!ac) return; const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(bus ?? sfx); if (send) { const s = ac.createGain(); s.gain.value = send; g.connect(s).connect(rev); } o.start(t); o.stop(t + d + 0.05); }
function nz(d, v, type, f, q = 1, to, when = 0, bus) { if (!ac) return; const t = ac.currentTime + when, s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseB; s.playbackRate.value = R(0.8, 1.25); fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + d); fl.Q.value = q; g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(v, t + 0.005); g.gain.exponentialRampToValueAtTime(1e-4, t + d); s.connect(fl).connect(g).connect(bus ?? sfx); s.start(t, Math.random() * 2); s.stop(t + d + 0.05); }
// 弦乐铺底：三个失谐锯齿 + 缓慢开合的低通
function pad(n, d, v, bright) { const t = ac.currentTime, g = ac.createGain(), f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.setValueAtTime(bright * 0.5, t); f.frequency.linearRampToValueAtTime(bright, t + d * 0.45); f.frequency.linearRampToValueAtTime(bright * 0.45, t + d); g.gain.setValueAtTime(1e-4, t); g.gain.linearRampToValueAtTime(v, t + d * 0.35); g.gain.linearRampToValueAtTime(1e-4, t + d); f.connect(g); g.connect(mus); const s = ac.createGain(); s.gain.value = 0.7; g.connect(s).connect(rev); for (const k of [-7, 0, 6]) { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = N(n); o.detune.value = k + R(-2, 2); o.connect(f); o.start(t); o.stop(t + d + 0.1); } }
// 拨奏：带泛音的木质音色
function pluck(n, v, when = 0) { tone(N(n), 1.7, 'sine', v, null, mus, when, 0.004, 0.8); tone(N(n) * 2.01, 0.6, 'sine', v * 0.35, null, mus, when, 0.003, 0.5); tone(N(n) * 4.1, 0.14, 'triangle', v * 0.18, null, mus, when, 0.002); }
const PROG = { day: [[-12, 0, 7, 11, 14], [-15, -3, 4, 9, 12], [-7, 5, 9, 12, 16], [-5, 7, 11, 14, 17]], night: [[-15, -3, 0, 7, 11], [-19, -7, 0, 4, 9], [-17, -5, 2, 5, 10], [-12, -5, 0, 3, 7]], war: [[-15, -3, 0, 4, 9], [-14, -2, 2, 5, 8], [-15, -3, 0, 4, 9], [-17, -5, -1, 4, 8]], nest: [[-12, 0, 4, 7, 14], [-8, 4, 7, 11, 16], [-10, 2, 5, 9, 12], [-5, 2, 7, 11, 14]] };
const SC = [0, 2, 4, 7, 9, 12, 14, 16, 19];
export const Audio = {
  mood: 'day', night: 0, vol, unlock() { init(); if (!timer) timer = setInterval(() => this.tick(), 300); },
  set(k, v) { vol[k] = v; if (!ac) return; if (k === 'master') master.gain.value = v; if (k === 'music') mus.gain.value = v; if (k === 'sfx') { sfx.gain.value = v; amb.gain.value = v * 0.7; } },
  ambience(rain, wind, inNest) { if (!ac) return; const t = ac.currentTime; rainG.gain.setTargetAtTime(rain * (inNest ? 0.05 : 0.30), t, 0.6); windG.gain.setTargetAtTime((inNest ? 0.10 : 0.10 + wind * 0.16), t, 0.8); },
  tick() {
    if (!ac || ac.state !== 'running') return; const p = PROG[this.mood] ?? PROG.day, b = step % 24, war = this.mood === 'war';
    if (b === 0) { chord = (chord + 1) % 4; const c = p[chord]; pad(c[0], 8.4, 0.045, 260); pad(c[1], 8.2, 0.028, war ? 1300 : 700); pad(c[3], 8.0, 0.020, war ? 1800 : 1000); pad(c[4], 7.6, 0.014, 1300); }
    if (war) { if (b % 4 === 0) { tone(62, 0.42, 'sine', 0.5, 38, mus); nz(0.2, 0.16, 'lowpass', 180, 1, null, 0, mus); } if (b % 4 === 2 || b % 8 === 7) nz(0.09, 0.07, 'bandpass', 900, 3, null, 0, mus); if (b % 2 === 0 && Math.random() < 0.7) pluck(p[chord][1] + (b % 8 ? 0 : 12), 0.05); }
    else if (Math.random() < (this.mood === 'night' ? 0.10 : 0.20)) { const n = p[chord][1] + 12 + SC[Math.random() * SC.length | 0]; pluck(n, R(0.03, 0.075)); if (Math.random() < 0.35) pluck(n + (Math.random() < 0.5 ? 7 : -5), 0.035, 0.3); }
    if (this.mood !== 'nest') { if (this.night > 0.5) { if (Math.random() < 0.35) { const f = R(3900, 4500), v = R(0.004, 0.016); for (let i = 0; i < 4; i++) tone(f, 0.045, 'sine', v, null, amb, i * 0.062); } } else if (Math.random() < 0.05 * (1 - this.night)) { const f = R(2100, 3900), n = 2 + Math.random() * 5 | 0; for (let i = 0; i < n; i++) tone(f * R(0.85, 1.2), R(0.06, 0.16), 'sine', R(0.006, 0.022), f * R(0.7, 1.35), amb, i * R(0.09, 0.17), 0.012, 0.35); } }
    step++;
  },
  step(v = 1) { if (gate('st', 55)) return; nz(0.022, 0.05 * v, 'highpass', R(3200, 6000), 0.7); }, bite() { if (gate('bt', 60)) return; nz(0.05, 0.42, 'bandpass', R(1500, 2600), 1.6); tone(R(150, 220), 0.07, 'square', 0.09, 70); nz(0.10, 0.16, 'highpass', 4200, 0.7, null, 0.02); },
  hit() { if (gate('ht', 70)) return; nz(0.06, 0.16, 'bandpass', R(1800, 3200), 1.4); }, hurt() { if (gate('hu', 140)) return; nz(0.12, 0.45, 'lowpass', 700, 1); tone(120, 0.2, 'sine', 0.35, 55); },
  heavy() { nz(0.4, 0.8, 'lowpass', 260, 0.8); tone(70, 0.55, 'sine', 0.8, 28); }, acid() { if (gate('ac', 90)) return; nz(0.22, 0.17, 'highpass', R(2200, 3200), 0.8, 6500); }, pick() { if (gate('pk', 80)) return; tone(R(700, 820), 0.08, 'triangle', 0.12, 1150); },
  drop() { if (gate('dp', 110)) return; tone(520, 0.10, 'triangle', 0.10, 780); tone(780, 0.13, 'sine', 0.07, 1040, null, 0.05); }, whistle() { if (gate('wh', 260)) return; tone(880, 0.32, 'sine', 0.11, 1480, null, 0, 0.03, 0.6); tone(1320, 0.32, 'sine', 0.05, 2200, null, 0.02, 0.03, 0.4); }, command() { tone(660, 0.12, 'triangle', 0.14, 880, null, 0, 0.005, 0.3); tone(990, 0.16, 'triangle', 0.10, null, null, 0.08, 0.005, 0.3); },
  sense(on) { tone(on ? 180 : 420, 0.9, 'sine', 0.20, on ? 560 : 150, null, 0, 0.05, 0.8); nz(0.8, 0.06, 'bandpass', on ? 500 : 2200, 2, on ? 2600 : 400); }, ui() { tone(1100, 0.04, 'triangle', 0.07, 1300); }, ok() { tone(660, 0.09, 'triangle', 0.13); tone(990, 0.16, 'triangle', 0.11, null, null, 0.07); }, no() { tone(210, 0.14, 'triangle', 0.16, 150); }, dig() { if (gate('dg', 160)) return; nz(0.12, 0.2, 'lowpass', R(400, 800), 1.2); },
  screech() { nz(0.7, 0.35, 'bandpass', 2600, 6, 900); tone(420, 0.7, 'sawtooth', 0.09, 130); }, thunder() { nz(3.0, 0.9, 'lowpass', 150, 0.6, 50); nz(0.3, 0.3, 'lowpass', 900, 0.5); }, alarm() { for (let i = 0; i < 3; i++) { tone(311, 0.3, 'sawtooth', 0.07, 294, null, i * 0.42, 0.03, 0.4); tone(466, 0.3, 'sawtooth', 0.05, 440, null, i * 0.42, 0.03, 0.4); } },
  goal() { [0, 7, 12, 16].forEach((n, i) => pluck(n + 12, 0.14, i * 0.11)); }, dawn() { [0, 4, 7, 11, 14].forEach((n, i) => pluck(n + 7, 0.10, i * 0.2)); }, win() { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => pluck(n + 5, 0.16, i * 0.17)); }, lose() { [7, 3, 0, -5].forEach((n, i) => pluck(n, 0.15, i * 0.45)); },
};
