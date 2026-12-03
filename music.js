// Generative ambient score (Web Audio). Soft pads + sparse piano, darker in "dark" rooms.
window.Music = (function () {
  let ctx, master, musicBus, sfxBus, reverb, padFilter, started = false, mood = 'warm', vol = 0.55, muted = false;
  let chordIdx = 0, timers = [];
  const song = document.getElementById('song') || new Audio('audio/fade-into-you.mp3'); song.loop = true;
  const playSong = () => { if (!song.paused) return; const p = song.play(); if (p) p.catch(() => {}); };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => { if (started && !muted) playSong(); }, { capture: true }));
  const N = n => 440 * Math.pow(2, (n - 69) / 12);
  const MOODS = {
    warm: { chords: [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]], scale: [74, 76, 78, 81, 83, 86, 88], cutoff: 1500 },
    cold: { chords: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62], [40, 47, 52, 55, 59]], scale: [69, 71, 72, 76, 79, 81, 84], cutoff: 1100 },
    dark: { chords: [[38, 45, 50, 53], [37, 44, 49, 52], [34, 41, 46, 50], [36, 43, 48, 51]], scale: [62, 63, 65, 68, 70], cutoff: 520 }
  };
  function impulse(sec, decay) {
    const len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return b;
  }
  function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(5, 2.6);
    const wet = ctx.createGain(); wet.gain.value = 0.75; reverb.connect(wet).connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 1;
    padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 1500; padFilter.Q.value = 0.4;
    musicBus.connect(padFilter); padFilter.connect(master); padFilter.connect(reverb);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master); sfxBus.connect(reverb);
  }
  function pad() {
    const m = MOODS[mood], ch = m.chords[chordIdx++ % m.chords.length], t = ctx.currentTime, dur = 9.5;
    ch.forEach((n, i) => {
      [-6, 6].forEach(det => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = i === 0 ? 'sine' : 'triangle'; o.frequency.value = N(n); o.detune.value = det + (Math.random() * 4 - 2);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((i === 0 ? 0.05 : 0.022), t + 3.2);
        g.gain.setValueAtTime((i === 0 ? 0.05 : 0.022), t + dur - 3); g.gain.linearRampToValueAtTime(0, t + dur + 1.5);
        o.connect(g).connect(musicBus); o.start(t); o.stop(t + dur + 2);
      });
    });
    timers.push(setTimeout(pad, (dur - 1.5) * 1000));
  }
  function note(n, vel = 0.12, when = 0) {
    const t = ctx.currentTime + when, f = N(n), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 1.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + 4.5);
    [[1, 1], [2, 0.35], [3, 0.12], [4.02, 0.05]].forEach(([h, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * h; og.gain.value = a;
      o.connect(og).connect(lp); o.start(t); o.stop(t + 5);
    });
    lp.connect(g); g.connect(musicBus);
  }
  function melody() {
    const s = MOODS[mood].scale, n = s[Math.floor(Math.random() * s.length)];
    note(n, mood === 'dark' ? 0.07 : 0.1);
    if (Math.random() < 0.35) note(n - 12, 0.06, 0.02);
    if (Math.random() < 0.25) note(s[Math.floor(Math.random() * s.length)], 0.07, 0.45);
    const gap = mood === 'dark' ? 3200 + Math.random() * 3500 : 1400 + Math.random() * 2600;
    timers.push(setTimeout(melody, gap));
  }
  function applyVol() { song.volume = muted ? 0 : Math.min(1, vol * (mood === 'dark' ? 0.55 : 1)); if (!ctx) return; master.gain.cancelScheduledValues(ctx.currentTime); master.gain.linearRampToValueAtTime(muted ? 0 : vol, ctx.currentTime + 1.2); }
  return {
    start() { playSong(); if (started) { ctx && ctx.resume(); return; } started = true; applyVol(); try { init(); ctx.resume(); applyVol(); } catch (e) {} },
    song,
    setMood(m) {
      if (!MOODS[m] || m === mood) return; mood = m; chordIdx = 0; applyVol();
      if (ctx) padFilter.frequency.linearRampToValueAtTime(MOODS[m].cutoff, ctx.currentTime + 3);
    },
    setVolume(v) { vol = v; applyVol(); },
    toggleMute() { muted = !muted; applyVol(); if (!muted) playSong(); return muted; },
    whoosh(dark) {
      if (!ctx) return; const t = ctx.currentTime, len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b;
      f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(dark ? 150 : 300, t); f.frequency.exponentialRampToValueAtTime(dark ? 500 : 1400, t + 0.9); f.frequency.exponentialRampToValueAtTime(200, t + 1.8);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(dark ? 0.35 : 0.2, t + 0.7); g.gain.linearRampToValueAtTime(0, t + 1.9);
      s.connect(f).connect(g).connect(sfxBus); s.start(t);
      if (dark) { const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.value = 41; og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(0.18, t + 0.6); og.gain.linearRampToValueAtTime(0, t + 3); o.connect(og).connect(sfxBus); o.start(t); o.stop(t + 3.2); }
    },
    chime() {}
  };
})();
