/* MERCY sounds and music. There are no sound files: the browser makes every sound itself (Web Audio),
   so the game stays small and loads fast. Sounds start after your first tap, because browsers only allow sound after a tap.
   MercySound.play('coin') plays a sound effect; MercySound.mood('nomercy') switches the music to the No Mercy tune. */
(function (root) {
  'use strict';
  const KEY = 'mercy-sound';
  const prefs = Object.assign({ sfx: true, music: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) { } };
  const AC = root.AudioContext || root.webkitAudioContext;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const MUSIC_VOL = 0.55;

  // ---------- the mixer: sound effects and music go into one gentle limiter, so nothing is ever too loud
  function mixer(c) {
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 6; lim.attack.value = 0.002; lim.release.value = 0.25;
    const master = c.createGain(); master.gain.value = 0.9;
    lim.connect(master); master.connect(c.destination);
    const sfx = c.createGain(); sfx.gain.value = 1; sfx.connect(lim);
    const music = c.createGain(); music.gain.value = 0; music.connect(lim);
    const noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return { c, sfx, music, noise };
  }
  // one note: o = { type, f, f2 (slide to), glide, t, d (length), v (volume), a (attack), hold, detune, filter: { type, f, f2, d, q }, vib: { rate, depth }, bus }
  function tone(A, o) {
    const c = A.c, t = o.t, d = o.d, a = o.a != null ? o.a : 0.005;
    const osc = c.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || d));
    if (o.detune) osc.detune.value = o.detune;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v, t + a);
    if (o.hold) g.gain.setValueAtTime(o.v, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let node = osc;
    if (o.filter) {
      const f = c.createBiquadFilter(); f.type = o.filter.type || 'lowpass';
      f.frequency.setValueAtTime(o.filter.f, t);
      if (o.filter.f2) f.frequency.exponentialRampToValueAtTime(o.filter.f2, t + (o.filter.d || d));
      if (o.filter.q) f.Q.value = o.filter.q;
      node.connect(f); node = f;
    }
    node.connect(g); g.connect(o.bus || A.sfx);
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib.rate; lg.gain.value = o.vib.depth; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + d + 0.05); }
    osc.start(t); osc.stop(t + d + 0.05);
  }
  // a burst of noise through a filter: o = { t, d, v, a, type, f, f2, fd, q, bus }
  function noise(A, o) {
    const c = A.c, src = c.createBufferSource(); src.buffer = A.noise; src.loop = true;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f || 1000, o.t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, o.t + (o.fd || o.d));
    f.Q.value = o.q || 1;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, o.t); g.gain.exponentialRampToValueAtTime(o.v, o.t + (o.a || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.d);
    src.connect(f); f.connect(g); g.connect(o.bus || A.sfx);
    src.start(o.t, Math.random() * 0.5); src.stop(o.t + o.d + 0.05);
  }
  function brass(A, m, t, len, v, bus) { // a trumpet-like note
    v = v || 0.06;
    tone(A, { type: 'sawtooth', f: mtof(m), t, d: len + 0.18, v, a: 0.025, hold: Math.max(0, len - 0.06), filter: { type: 'lowpass', f: 500, f2: 3200, d: 0.07, q: 1 }, bus });
    tone(A, { type: 'sawtooth', f: mtof(m), t, d: len + 0.18, v: v * 0.6, a: 0.03, hold: Math.max(0, len - 0.06), detune: 9, filter: { type: 'lowpass', f: 500, f2: 2500, d: 0.09 }, bus });
  }

  // ---------- sound effects
  const SFX = {
    tap(A, t) { tone(A, { type: 'triangle', f: 1150, f2: 900, t, d: 0.06, v: 0.1 }); },
    select(A, t) { tone(A, { type: 'triangle', f: 1500, t, d: 0.05, v: 0.08 }); noise(A, { t, d: 0.04, v: 0.05, type: 'highpass', f: 5000 }); },
    card(A, t) { // a card slapped down on the table
      noise(A, { t, d: 0.14, v: 0.4, type: 'bandpass', f: 2600, f2: 700, q: 0.8 });
      tone(A, { type: 'sine', f: 160, f2: 70, t, d: 0.12, v: 0.28 });
    },
    deal(A, t, n) { n = Math.max(2, Math.min(n || 6, 12)); for (let i = 0; i < n; i++) noise(A, { t: t + i * 0.055, d: 0.05, v: 0.16, type: 'bandpass', f: 3000 + Math.random() * 900, q: 1.2 }); },
    hop(A, t, i) { const f = 430 + (i || 0) * 28; tone(A, { type: 'sine', f: f * 1.5, f2: f, t, d: 0.09, v: 0.2 }); noise(A, { t, d: 0.03, v: 0.06, type: 'highpass', f: 3000 }); },
    coin(A, t, k) {
      k = k || 1;
      tone(A, { type: 'square', f: 988 * k, t, d: 0.08, v: 0.055, filter: { type: 'lowpass', f: 4000 } });
      tone(A, { type: 'square', f: 1319 * k, t: t + 0.07, d: 0.35, v: 0.055, filter: { type: 'lowpass', f: 5000 } });
      tone(A, { type: 'sine', f: 2637 * k, t: t + 0.07, d: 0.3, v: 0.035 });
    },
    coins(A, t, n) { n = n || 14; for (let i = 0; i < n; i++) SFX.coin(A, t + i * 0.075 + Math.random() * 0.04, [1, 1.122, 1.26, 1.335][i % 4]); },
    blue(A, t) { // whoosh up
      tone(A, { type: 'sine', f: 280, f2: 1400, glide: 0.45, t, d: 0.55, v: 0.15, vib: { rate: 14, depth: 25 } });
      [0, 1, 2, 3].forEach(i => tone(A, { type: 'triangle', f: mtof(79 + i * 4), t: t + 0.12 + i * 0.07, d: 0.3, v: 0.045 }));
    },
    red(A, t) { // whoosh down
      tone(A, { type: 'sine', f: 1100, f2: 220, glide: 0.5, t, d: 0.6, v: 0.15, vib: { rate: 11, depth: 30 } });
      tone(A, { type: 'sawtooth', f: 220, f2: 110, t, d: 0.5, v: 0.035, filter: { type: 'lowpass', f: 800 } });
    },
    black(A, t) { // sucked back to START
      tone(A, { type: 'sine', f: 95, f2: 38, t, d: 0.9, v: 0.4 });
      noise(A, { t, d: 0.8, v: 0.16, type: 'lowpass', f: 900, f2: 120 });
      tone(A, { type: 'sawtooth', f: 400, f2: 60, t, d: 0.7, v: 0.045, filter: { type: 'lowpass', f: 1200, f2: 200 } });
    },
    prison(A, t) { // prison bars: a metal clang
      [1, 2.76, 5.4, 8.93].forEach((r, i) => tone(A, { type: 'sine', f: 196 * r, t, d: 1.1 - i * 0.22, v: 0.14 / (i + 1), a: 0.002 }));
      noise(A, { t, d: 0.08, v: 0.14, type: 'highpass', f: 2500 });
      tone(A, { type: 'sine', f: 110, f2: 60, t, d: 0.3, v: 0.22 });
    },
    swap(A, t) {
      noise(A, { t, d: 0.45, v: 0.22, type: 'bandpass', f: 400, f2: 3200, q: 2, a: 0.15 });
      tone(A, { type: 'sine', f: 420, f2: 840, t, d: 0.35, v: 0.1 }); tone(A, { type: 'sine', f: 840, f2: 420, t, d: 0.35, v: 0.1 });
    },
    setback(A, t) {
      tone(A, { type: 'sine', f: 320, f2: 110, t, d: 0.32, v: 0.2 });
      noise(A, { t, d: 0.12, v: 0.1, type: 'lowpass', f: 600 });
      tone(A, { type: 'triangle', f: 196, f2: 147, t: t + 0.12, d: 0.3, v: 0.07 });
    },
    escape(A, t) { [67, 71, 74, 79, 83].forEach((m, i) => tone(A, { type: 'triangle', f: mtof(m), t: t + i * 0.06, d: 0.25, v: 0.09 })); noise(A, { t, d: 0.25, v: 0.04, type: 'highpass', f: 6000 }); },
    revive(A, t) { [72, 76, 79, 84, 88, 91].forEach((m, i) => { tone(A, { type: 'sine', f: mtof(m), t: t + i * 0.07, d: 0.7, v: 0.06 }); tone(A, { type: 'sine', f: mtof(m + 12), t: t + i * 0.07, d: 0.4, v: 0.018 }); }); },
    interrupt(A, t) { for (let i = 0; i < 3; i++) { tone(A, { type: 'square', f: 880, t: t + i * 0.16, d: 0.07, v: 0.08, filter: { type: 'lowpass', f: 3000 } }); tone(A, { type: 'square', f: 660, t: t + i * 0.16 + 0.08, d: 0.07, v: 0.08, filter: { type: 'lowpass', f: 3000 } }); } },
    mercy(A, t) { // "MERCY!": a big golden chord with a sparkle
      [60, 64, 67, 72, 76].forEach(m => tone(A, { type: 'sawtooth', f: mtof(m), t, d: 1.6, v: 0.04, a: 0.03, hold: 0.3, filter: { type: 'lowpass', f: 700, f2: 3500, d: 0.4 }, detune: (Math.random() - 0.5) * 12 }));
      [84, 88, 91].forEach((m, i) => tone(A, { type: 'sine', f: mtof(m), t: t + 0.05 + i * 0.05, d: 1.4, v: 0.045 }));
      noise(A, { t, d: 1.2, v: 0.05, type: 'highpass', f: 7000 });
      tone(A, { type: 'sine', f: 65, f2: 55, t, d: 0.6, v: 0.22 });
    },
    nomercy(A, t) { // "NO MERCY!": a dark brass hit and two drum booms
      [36, 48, 51, 54, 57].forEach(m => tone(A, { type: 'sawtooth', f: mtof(m), t, d: 1.5, v: 0.055, a: 0.015, hold: 0.25, filter: { type: 'lowpass', f: 300, f2: 1800, d: 0.15 }, detune: (Math.random() - 0.5) * 16 }));
      tone(A, { type: 'sine', f: 90, f2: 45, t, d: 1.0, v: 0.45 });
      noise(A, { t, d: 0.6, v: 0.2, type: 'lowpass', f: 1500, f2: 100 });
      tone(A, { type: 'sine', f: 70, f2: 40, t: t + 0.32, d: 0.7, v: 0.32 });
    },
    flip(A, t) { // the board turning over, then a gong
      noise(A, { t, d: 0.9, v: 0.15, type: 'bandpass', f: 200, f2: 4000, q: 1.5, a: 0.4 });
      [1, 2.4, 3.9].forEach((r, i) => tone(A, { type: 'sine', f: 110 * r, t: t + 0.45, d: 1.6, v: 0.11 / (i + 1) }));
    },
    turn(A, t) { tone(A, { type: 'sine', f: mtof(76), t, d: 0.5, v: 0.1 }); tone(A, { type: 'sine', f: mtof(81), t: t + 0.12, d: 0.7, v: 0.1 }); },
    win(A, t) { // a fanfare, then a shower of coins
      [[67, 0, 0.12], [72, 0.13, 0.12], [76, 0.26, 0.12], [79, 0.39, 0.28], [76, 0.7, 0.12], [79, 0.83, 0.12], [84, 0.96, 1.1]].forEach(([m, d0, len]) => brass(A, m, t + d0, len, 0.05));
      [48, 55, 60, 64].forEach(m => tone(A, { type: 'triangle', f: mtof(m), t: t + 0.96, d: 1.6, v: 0.05, a: 0.05, hold: 0.6 }));
      SFX.coins(A, t + 1.1, 12);
    },
    levelup(A, t) { // climbing notes, then a shimmering chord
      [72, 76, 79, 84, 88, 91, 96].forEach((m, i) => { tone(A, { type: 'triangle', f: mtof(m), t: t + i * 0.065, d: 0.3, v: 0.07 }); tone(A, { type: 'square', f: mtof(m), t: t + i * 0.065, d: 0.12, v: 0.015, filter: { type: 'lowpass', f: 3000 } }); });
      [72, 76, 79, 84].forEach(m => tone(A, { type: 'sine', f: mtof(m), t: t + 0.5, d: 1.5, v: 0.05, a: 0.02, vib: { rate: 6, depth: 4 } }));
      noise(A, { t, d: 0.6, v: 0.06, type: 'bandpass', f: 800, f2: 6000, q: 1, a: 0.3 });
      brass(A, 84, t + 0.5, 0.7, 0.04);
    },
    leveldown(A, t) { // a sad trombone: wah wah wah waaah
      [[55, 0, 0.32], [54, 0.36, 0.32], [53, 0.72, 0.32], [52, 1.08, 1.0]].forEach(([m, d0, len], i) =>
        tone(A, { type: 'sawtooth', f: mtof(m), t: t + d0, d: len + 0.15, v: 0.07, a: 0.04, hold: len - 0.1, filter: { type: 'lowpass', f: 900, f2: 500, d: len, q: 2 }, vib: i === 3 ? { rate: 5, depth: 6 } : null }));
    },
    error(A, t) { tone(A, { type: 'square', f: 150, t, d: 0.15, v: 0.08, filter: { type: 'lowpass', f: 900 } }); }
  };

  // ---------- music: a short loop that changes with the side of the board.
  // Mercy: warm, in D major. No Mercy: darker and faster, in D minor, with a drum.
  const MOODS = {
    mercy: { bpm: 84, chords: [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]], bass: [38, 35, 31, 33], pad: 'triangle', cut: 1600 },
    nomercy: { bpm: 96, chords: [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]], bass: [38, 34, 31, 33], pad: 'sawtooth', cut: 700, drum: true }
  };
  function bar(A, moodName, n, t0) { // schedule one bar of music starting at t0 -> bar length in seconds
    const M = MOODS[moodName] || MOODS.mercy, beat = 60 / M.bpm, s16 = beat / 4, ch = M.chords[n % 4], bass = M.bass[n % 4], bus = A.music;
    ch.forEach(m => { // pad chord for the whole bar
      tone(A, { type: M.pad, f: mtof(m - 12), t: t0, d: beat * 4.2, v: 0.03, a: 0.5, hold: beat * 2.6, filter: { type: 'lowpass', f: M.cut }, detune: -6, bus });
      tone(A, { type: M.pad, f: mtof(m - 12), t: t0, d: beat * 4.2, v: 0.03, a: 0.5, hold: beat * 2.6, filter: { type: 'lowpass', f: M.cut }, detune: 6, bus });
    });
    const bassSteps = M.drum ? [0, 6, 8, 14] : [0, 8];
    bassSteps.forEach(k => { tone(A, { type: 'sine', f: mtof(bass), t: t0 + k * s16, d: s16 * 5, v: 0.13, a: 0.01, bus }); tone(A, { type: 'triangle', f: mtof(bass + 12), t: t0 + k * s16, d: s16 * 3, v: 0.03, bus }); });
    const arp = [0, 1, 2, 1, 2, 0, 1, 2];
    for (let k = 0; k < 8; k++) { // gentle notes on every half beat
      if (M.drum && (k === 3 || k === 7)) continue;
      const m = ch[arp[k]] + 12 + (k === 4 ? 12 : 0);
      tone(A, { type: 'triangle', f: mtof(m), t: t0 + k * 2 * s16, d: s16 * 3, v: 0.022, a: 0.008, bus });
    }
    if (n % 2 === 0) tone(A, { type: 'sine', f: mtof(ch[2] + 24), t: t0, d: beat * 3, v: 0.016, bus }); // a soft bell
    if (M.drum) {
      [0, 8].forEach(k => tone(A, { type: 'sine', f: 95, f2: 42, t: t0 + k * s16, d: 0.32, v: 0.16, bus }));
      [4, 12].forEach(k => noise(A, { t: t0 + k * s16, d: 0.12, v: 0.035, type: 'bandpass', f: 1800, q: 0.7, bus }));
      for (let k = 2; k < 16; k += 4) noise(A, { t: t0 + k * s16, d: 0.04, v: 0.015, type: 'highpass', f: 7000, bus });
    }
    return beat * 4;
  }

  // ---------- running it live
  let A = null, unlocked = false, mood = 'mercy', mBar = 0, mNext = 0, mTimer = 0, playing = false;
  const last = {};
  function ensure() {
    if (A || !AC) return A;
    try { A = mixer(new AC()); } catch (e) { A = null; }
    return A;
  }
  function musicOn() {
    if (!A || playing || !prefs.music || !unlocked) return;
    playing = true;
    const c = A.c, g = A.music.gain;
    g.cancelScheduledValues(c.currentTime); g.setValueAtTime(g.value, c.currentTime); g.linearRampToValueAtTime(MUSIC_VOL, c.currentTime + 2);
    mNext = Math.max(mNext, c.currentTime + 0.1);
    const pump = () => { if (!playing) return; while (mNext < c.currentTime + 1.2) { mNext += bar(A, mood, mBar++, mNext); } };
    pump(); mTimer = setInterval(pump, 250);
  }
  function musicOff() {
    if (!A || !playing) return;
    playing = false; clearInterval(mTimer);
    const c = A.c, g = A.music.gain;
    g.cancelScheduledValues(c.currentTime); g.setValueAtTime(g.value, c.currentTime); g.linearRampToValueAtTime(0, c.currentTime + 0.4);
  }
  function unlock() {
    if (!ensure()) return;
    if (A.c.state === 'suspended') { try { A.c.resume(); } catch (e) { } }
    unlocked = true;
    if (prefs.music) musicOn();
  }
  ['pointerdown', 'keydown', 'touchend'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!A) return;
    try { if (document.hidden) A.c.suspend(); else if (unlocked) A.c.resume(); } catch (e) { }
  });

  const api = {
    play(name, arg) {
      if (!prefs.sfx || !SFX[name] || !ensure() || !unlocked) return;
      const now = performance.now(); if (last[name] && now - last[name] < 35) return; last[name] = now;
      try { SFX[name](A, A.c.currentTime + 0.01, arg); } catch (e) { }
    },
    mood(m) { if (MOODS[m]) mood = m; },
    sfx: () => prefs.sfx, music: () => prefs.music,
    muted: () => !prefs.sfx && !prefs.music,
    setSfx(on) { prefs.sfx = !!on; save(); },
    setMusic(on) { prefs.music = !!on; save(); if (on) { unlock(); musicOn(); } else musicOff(); },
    toggleMute() { // the speaker button: everything off, or back on
      if (api.muted()) { const b = prefs.before || { sfx: true, music: true }; prefs.sfx = b.sfx; prefs.music = b.music; if (!prefs.sfx && !prefs.music) prefs.sfx = prefs.music = true; }
      else { prefs.before = { sfx: prefs.sfx, music: prefs.music }; prefs.sfx = false; prefs.music = false; }
      save(); if (prefs.music) { unlock(); musicOn(); } else musicOff();
      return !api.muted();
    },
    unlock,
    // for testing: make a sound (or some bars of music) without playing it -> AudioBuffer
    render(name, arg, secs) {
      const OC = root.OfflineAudioContext || root.webkitOfflineAudioContext;
      const oc = new OC(2, Math.ceil(44100 * (secs || 2)), 44100), B = mixer(oc);
      if (name === 'music') { B.music.gain.value = MUSIC_VOL; let t = 0.05; for (let i = 0; i < (arg && arg.bars || 4); i++) t += bar(B, (arg && arg.mood) || 'mercy', i, t); }
      else SFX[name](B, 0.01, arg);
      return oc.startRendering();
    },
    names: Object.keys(SFX)
  };
  root.MercySound = api;
})(this);
