/* ==========================================================================
   蚂蚁帝国 · audio.js
   WebAudio 实时合成：音效 + 生成式环境音乐 + 雨声，无需任何音频文件
   ========================================================================== */
(function () {
  const AE = window.AE, U = AE.U;
  let ac = null, master, sfxBus, musicBus, ambBus, delay, noiseBuf, rainGain = null, rainSrc = null;
  const vol = { master: 0.8, music: 0.5, sfx: 0.8 };
  const lastPlay = {};

  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = vol.master * 0.6; master.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(comp);
    musicBus = ac.createGain(); musicBus.gain.value = vol.music * 0.55; musicBus.connect(comp);
    ambBus = ac.createGain(); ambBus.gain.value = 0.6; ambBus.connect(comp);
    // 音乐用的回声
    delay = ac.createDelay(1.5); delay.delayTime.value = 0.42;
    const fb = ac.createGain(); fb.gain.value = 0.38;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(musicBus);
    // 噪声缓冲
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ac;
  }

  function throttle(name, ms) {
    const now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < ms) return true;
    lastPlay[name] = now; return false;
  }

  function tone(freq, dur, type = 'sine', v = 0.5, slide = null, bus = null, when = 0, attack = 0.008) {
    if (!ensure()) return;
    const t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
    return g;
  }

  function noise(dur, v, filterType, freq, q = 1, when = 0, bus = null) {
    if (!ensure()) return;
    const t = ac.currentTime + when;
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = U.rand(0.8, 1.2);
    const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || sfxBus);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /* ----------------------------- 生成式音乐 ----------------------------- */
  // 小调五声音阶（D 小调）；白天明亮、夜晚低沉、战斗紧张
  const SCALE = [0, 3, 5, 7, 10];
  const music = { on: false, mood: 'day', step: 0, timer: null, chordIdx: 0 };
  const PROG = { day: [[0, 7, 15], [-4, 3, 12], [-7, 0, 8], [-2, 5, 14]], night: [[0, 3, 10], [-5, 3, 7], [-4, 0, 7], [-7, -2, 5]], war: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 5]] };
  function midi(n) { return 293.66 * Math.pow(2, n / 12); }

  function pad(notes, dur) {
    for (const n of notes) {
      for (const det of [-6, 6]) {
        const t = ac.currentTime;
        const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
        o.type = 'triangle'; o.frequency.value = midi(n - 12); o.detune.value = det;
        f.type = 'lowpass'; f.frequency.value = music.mood === 'war' ? 1400 : 700;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.05, t + dur * 0.35);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(f); f.connect(g); g.connect(musicBus);
        o.start(t); o.stop(t + dur + 0.1);
      }
    }
  }
  function pluck(n, v = 0.12) {
    const t = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = midi(n);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g); g.connect(musicBus); g.connect(delay);
    o.start(t); o.stop(t + 1.5);
  }
  function musicTick() {
    if (!ac || !music.on || vol.music <= 0) return;
    const prog = PROG[music.mood] || PROG.day;
    const beat = music.step % 16;
    if (beat === 0) { music.chordIdx = (music.chordIdx + 1) % prog.length; pad(prog[music.chordIdx], 5.2); }
    const density = music.mood === 'war' ? 0.75 : music.mood === 'night' ? 0.22 : 0.38;
    if (Math.random() < density && beat % 2 === 0) {
      const root = prog[music.chordIdx][0];
      const deg = SCALE[Math.floor(Math.random() * SCALE.length)];
      const oct = music.mood === 'night' ? 0 : U.pick([0, 12, 12]);
      pluck(root + deg + oct, music.mood === 'war' ? 0.09 : 0.11);
    }
    if (music.mood === 'war' && beat % 4 === 0) {
      noise(0.18, 0.18, 'lowpass', 160, 1, 0, musicBus);
      tone(55, 0.25, 'sine', 0.25, 40, musicBus);
    }
    music.step++;
  }

  const A = AE.Audio = {
    unlock() { ensure(); if (!music.timer) { music.timer = setInterval(musicTick, 330); } music.on = true; },
    setVolume(k, v) {
      vol[k] = v;
      if (!ac) return;
      if (k === 'master') master.gain.value = v * 0.6;
      if (k === 'music') musicBus.gain.value = v * 0.55;
      if (k === 'sfx') sfxBus.gain.value = v;
    },
    get volumes() { return vol; },
    setMood(m) { music.mood = m; },
    setRain(intensity) {
      if (!ensure()) return;
      if (!rainSrc) {
        rainSrc = ac.createBufferSource(); rainSrc.buffer = noiseBuf; rainSrc.loop = true;
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.4;
        rainGain = ac.createGain(); rainGain.gain.value = 0;
        rainSrc.connect(f); f.connect(rainGain); rainGain.connect(ambBus);
        rainSrc.start();
      }
      rainGain.gain.setTargetAtTime(intensity * 0.22, ac.currentTime, 0.8);
    },
    click() { tone(880, 0.05, 'triangle', 0.18, 1200); },
    hover() { if (throttle('hover', 60)) return; tone(1400, 0.025, 'sine', 0.05); },
    error() { tone(220, 0.12, 'square', 0.12, 180); tone(180, 0.15, 'square', 0.1, 140, null, 0.08); },
    dig() { if (throttle('dig', 70)) return; noise(0.09, 0.22, 'lowpass', U.rand(500, 900), 1.5); },
    dug() { if (throttle('dug', 90)) return; noise(0.16, 0.3, 'lowpass', 380, 1); tone(110, 0.12, 'sine', 0.2, 70); },
    pickup() { if (throttle('pick', 80)) return; tone(U.rand(900, 1100), 0.06, 'sine', 0.12, 1500); },
    deposit() { if (throttle('dep', 90)) return; tone(660, 0.07, 'triangle', 0.12, 990); },
    lay() { tone(520, 0.2, 'sine', 0.2, 780); },
    hatch() { tone(600, 0.1, 'triangle', 0.22, 900); tone(900, 0.14, 'triangle', 0.18, 1350, null, 0.08); },
    hit() { if (throttle('hit', 45)) return; noise(0.06, 0.25, 'bandpass', U.rand(1500, 2600), 2); tone(U.rand(160, 220), 0.06, 'square', 0.08, 90); },
    bigHit() { noise(0.2, 0.4, 'lowpass', 600, 1); tone(90, 0.25, 'sine', 0.35, 45); },
    die() { if (throttle('die', 80)) return; tone(300, 0.2, 'sawtooth', 0.08, 120); },
    acid() { if (throttle('acid', 90)) return; noise(0.16, 0.18, 'highpass', 3000, 0.7); },
    alarm() { for (let i = 0; i < 3; i++) { tone(440, 0.22, 'sawtooth', 0.12, 415, null, i * 0.32); tone(330, 0.22, 'sawtooth', 0.1, 311, null, i * 0.32); } },
    dawn() { [0, 4, 7, 12].forEach((n, i) => tone(midi(n), 0.6, 'triangle', 0.14, null, null, i * 0.12, 0.05)); },
    card() { [7, 12, 19].forEach((n, i) => tone(midi(n), 0.3, 'triangle', 0.16, null, null, i * 0.06)); },
    objective() { [0, 7, 12, 16].forEach((n, i) => tone(midi(n + 5), 0.35, 'sine', 0.18, null, null, i * 0.09)); },
    win() { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone(midi(n), 0.6, 'triangle', 0.18, null, null, i * 0.13)); },
    lose() { [7, 3, 0, -5].forEach((n, i) => tone(midi(n), 0.7, 'sawtooth', 0.09, null, null, i * 0.3)); },
    thunder() { noise(2.2, 0.5, 'lowpass', 160, 0.7); },
  };
})();
