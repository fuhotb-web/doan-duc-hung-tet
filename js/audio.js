import { DEFAULT_AUDIO_URL } from "./config.js";

export const TRACKS = {
  nammobinhan: {
    name: "Năm Mới Bình An",
    short: "Năm Mới Bình An",
    kind: "bell-pad",
    tempo: 620,
    melody: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25],
    chords: [
      [261.63, 329.63, 392.0],
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [196.0, 246.94, 293.66],
    ],
  },
  tetbinhan: {
    name: "Tết Bình An",
    short: "Tết Bình An",
    kind: "musicbox",
    tempo: 540,
    melody: [659.25, 783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25],
    bass: [130.81, 146.83, 164.81, 196.0],
  },
  xuanremix: {
    name: "Xuân Remix (EDM Tết)",
    short: "Xuân Remix",
    kind: "edm",
    tempo: 238, // ~126 BPM 8th-note groove
    melody: [523.25, 0, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 0, 783.99, 1046.5, 880.0, 783.99, 659.25, 0],
    bass: [65.41, 65.41, 73.42, 73.42, 87.31, 87.31, 98.0, 98.0],
  },
  giaothuaremix: {
    name: "Giao Thừa Remix (Vinahouse)",
    short: "Giao Thừa Remix",
    kind: "vinahouse",
    tempo: 224, // ~134 BPM 8th-note bounce
    melody: [783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 783.99, 0, 1046.5, 987.77, 880.0, 783.99, 659.25, 587.33, 659.25, 783.99],
    bass: [110.0, 110.0, 87.31, 87.31, 98.0, 98.0, 65.41, 65.41],
  },
  zither: {
    name: "Khúc Xuân Đàn Tranh",
    short: "Đàn tranh",
    kind: "zither",
    tempo: 720,
    notes: [523.25, 587.33, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25],
  },
  lofi: {
    name: "Đêm Giao Thừa Lo-fi",
    short: "Lo-fi xuân",
    kind: "lofi",
    tempo: 1380,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
  },
  flute: {
    name: "Sáo Trúc Bình An",
    short: "Sáo trúc",
    kind: "flute",
    tempo: 1120,
    notes: [392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 329.63],
  },
};

export const TRACK_ORDER = [
  "custom",
  "nammobinhan",
  "tetbinhan",
  "xuanremix",
  "giaothuaremix",
  "zither",
  "lofi",
  "flute",
];

export function createAudioEngine({ showToast, pulseBranches }) {
  let audioCtx = null;
  let masterGain = null;
  let analyser = null;
  let freqData = null;
  let mediaSrcConnected = false;
  let vizRaf = null;
  let noiseBuf = null;
  let musicTimer = null;
  let mIdx = 0;
  let musicVol = 0.7;
  let sfxVol = 0.55;
  let audioOn = false;
  let userPausedAudio = false;
  let userSwitchedTrack = false;
  let currentTrack = "custom";
  let vinylNode = null;
  let vinylGain = null;
  let unlockBound = false;

  const customAudioEl = new Audio(DEFAULT_AUDIO_URL);
  customAudioEl.loop = true;
  customAudioEl.preload = "auto";
  customAudioEl.dataset.label = "ptalove";
  customAudioEl.setAttribute("data-src-url", DEFAULT_AUDIO_URL);

  function ensureAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      freqData = new Uint8Array(analyser.frequencyBinCount);
      masterGain.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    if (!noiseBuf && audioCtx) {
      const len = Math.floor(audioCtx.sampleRate * 0.25);
      noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (!vizRaf) startVisualizerLoop();
    return audioCtx;
  }

  function getOutNode() {
    return masterGain || (audioCtx && audioCtx.destination);
  }

  function connectCustomMediaToAnalyser() {
    if (mediaSrcConnected || !audioCtx || !masterGain) return;
    try {
      const srcUrl = customAudioEl.getAttribute("data-src-url") || customAudioEl.src || "";
      const isCrossOrigin = /^https?:\/\//i.test(srcUrl) && !srcUrl.startsWith(window.location.origin);
      if (isCrossOrigin) return;
      const srcNode = audioCtx.createMediaElementSource(customAudioEl);
      srcNode.connect(masterGain);
      mediaSrcConnected = true;
    } catch {}
  }

  function startVisualizerLoop() {
    const loop = () => {
      vizRaf = requestAnimationFrame(loop);
      const bars = document.querySelectorAll("#eq-bars .eq-bar");
      const avatarWrap = document.querySelector(".hero-avatar-wrap");
      if (!audioOn || !analyser || !freqData) {
        bars.forEach((b) => { b.style.height = ""; });
        if (avatarWrap) avatarWrap.style.boxShadow = "";
        return;
      }
      analyser.getByteFrequencyData(freqData);
      let energy = 0;
      for (let i = 0; i < 6; i++) energy += freqData[i] || 0;
      energy = energy / (6 * 255);

      const useFallback = energy < 0.01 && currentTrack === "custom";
      if (useFallback) {
        const t = performance.now() / 180;
        bars.forEach((b, i) => {
          const h = 5 + Math.abs(Math.sin(t + i * 0.9)) * 10;
          b.style.height = `${h.toFixed(1)}px`;
        });
        if (avatarWrap) avatarWrap.style.boxShadow = "";
        return;
      }

      bars.forEach((b, i) => {
        const val = (freqData[i * 2 + 1] || freqData[i] || 0) / 255;
        const h = Math.max(4, Math.min(16, 4 + val * 14));
        b.style.height = `${h.toFixed(1)}px`;
      });
      if (avatarWrap) {
        const glow = Math.round(36 + energy * 48);
        const alpha = (0.38 + energy * 0.48).toFixed(2);
        avatarWrap.style.boxShadow = `0 0 ${glow}px rgba(251, 191, 36, ${alpha}), 0 14px 32px rgba(0, 0, 0, 0.5)`;
      }
    };
    vizRaf = requestAnimationFrame(loop);
  }

  function stopVinylNoise() {
    try {
      if (vinylNode) {
        vinylNode.stop();
        vinylNode.disconnect();
      }
    } catch {}
    vinylNode = null;
    vinylGain = null;
  }

  function startVinylNoise() {
    stopVinylNoise();
    const ctxA = ensureAudioCtx();
    const bufSize = ctxA.sampleRate * 2;
    const buf = ctxA.createBuffer(1, bufSize, ctxA.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = Math.random() > 0.996 ? (Math.random() - 0.5) * 0.45 : (Math.random() - 0.5) * 0.014;
    }
    vinylNode = ctxA.createBufferSource();
    vinylNode.buffer = buf;
    vinylNode.loop = true;
    vinylGain = ctxA.createGain();
    vinylGain.gain.value = 0.08 * musicVol;
    vinylNode.connect(vinylGain);
    vinylGain.connect(getOutNode());
    vinylNode.start();
  }

  function playKick(volScale = 0.22, startFreq = 150) {
    if (!audioCtx || musicVol <= 0.01) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(startFreq, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(volScale * musicVol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g);
    g.connect(getOutNode());
    o.start(t);
    o.stop(t + 0.19);
  }

  function playHat(volScale = 0.045, decay = 0.045) {
    if (!audioCtx || !noiseBuf || musicVol <= 0.01) return;
    const t = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    const hp = audioCtx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 6800;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(volScale * musicVol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(hp);
    hp.connect(g);
    g.connect(getOutNode());
    src.start(t);
    src.stop(t + decay + 0.01);
  }

  function playClap(volScale = 0.08) {
    if (!audioCtx || !noiseBuf || musicVol <= 0.01) return;
    const t = audioCtx.currentTime;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = audioCtx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1800;
    bp.Q.value = 1.2;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(volScale * musicVol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(getOutNode());
    src.start(t);
    src.stop(t + 0.12);
  }

  function playSynthBass(freq, volScale = 0.09, dur = 0.18) {
    if (!audioCtx || musicVol <= 0.01 || !freq) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const flt = audioCtx.createBiquadFilter();
    const g = audioCtx.createGain();
    o.type = "sawtooth";
    o.frequency.value = freq;
    flt.type = "lowpass";
    flt.frequency.setValueAtTime(420, t);
    flt.frequency.exponentialRampToValueAtTime(160, t + dur);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volScale * musicVol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(flt);
    flt.connect(g);
    g.connect(getOutNode());
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function playLead(freq, volScale = 0.055, dur = 0.19, type = "sawtooth") {
    if (!audioCtx || musicVol <= 0.01 || !freq) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const flt = audioCtx.createBiquadFilter();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    flt.type = "lowpass";
    flt.frequency.value = 2600;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volScale * musicVol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(flt);
    flt.connect(g);
    g.connect(getOutNode());
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  function playBell(freq, volScale = 0.06, dur = 1.05) {
    if (!audioCtx || musicVol <= 0.01 || !freq) return;
    const t = audioCtx.currentTime;
    const o1 = audioCtx.createOscillator();
    const o2 = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o1.type = "sine";
    o2.type = "triangle";
    o1.frequency.value = freq;
    o2.frequency.value = freq * 2;
    const g2 = audioCtx.createGain();
    g2.gain.value = 0.22;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(volScale * musicVol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(getOutNode());
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  function playPluck(freq) {
    if (!audioCtx || musicVol <= 0.01) return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.001, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.075 * musicVol, audioCtx.currentTime + 0.022);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 1.05);
    osc.connect(gain);
    gain.connect(getOutNode());
    osc.start();
    osc.stop(audioCtx.currentTime + 1.1);
    if (pulseBranches) pulseBranches(null, 2);
  }

  function playLofiChord(freqs, volScale = 0.026, dur = 1.32) {
    if (!audioCtx || musicVol <= 0.01) return;
    const t = audioCtx.currentTime;
    freqs.forEach((f) => {
      const osc = audioCtx.createOscillator();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      filter.type = "lowpass";
      filter.frequency.value = 950;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(volScale * musicVol, t + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(getOutNode());
      osc.start(t);
      osc.stop(t + dur + 0.05);
    });
    if (pulseBranches) pulseBranches(null, 1);
  }

  function playFlute(freq) {
    if (!audioCtx || musicVol <= 0.01) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    lfo.frequency.value = 5.2;
    lfoGain.gain.value = 3.2;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.058 * musicVol, t + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.08);
    osc.connect(gain);
    gain.connect(getOutNode());
    osc.start(t);
    lfo.start(t);
    osc.stop(t + 1.12);
    lfo.stop(t + 1.12);
    if (pulseBranches) pulseBranches(null, 1);
  }

  function playUiSfx(kind) {
    if (!audioCtx || sfxVol <= 0.01) return;
    const t = audioCtx.currentTime;
    if (kind === "tab") {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(420, t);
      o.frequency.exponentialRampToValueAtTime(240, t + 0.045);
      g.gain.setValueAtTime(0.032 * sfxVol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(t);
      o.stop(t + 0.06);
    } else if (kind === "lixi") {
      [784, 1046.5, 1318.5].forEach((f, i) => {
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0.001, t + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.055 * sfxVol, t + i * 0.055 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, t + i * 0.055 + 0.52);
        o.connect(g);
        g.connect(audioCtx.destination);
        o.start(t + i * 0.055);
        o.stop(t + i * 0.055 + 0.55);
      });
    } else if (kind === "boom") {
      const len = Math.floor(audioCtx.sampleRate * 0.28);
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.06));
      const src = audioCtx.createBufferSource();
      src.buffer = buf;
      const flt = audioCtx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.value = 340;
      const g = audioCtx.createGain();
      g.gain.value = 0.14 * sfxVol;
      src.connect(flt);
      flt.connect(g);
      g.connect(audioCtx.destination);
      src.start(t);
    }
  }

  function stopMusicEngine() {
    clearInterval(musicTimer);
    musicTimer = null;
    stopVinylNoise();
    customAudioEl.pause();
  }

  function stepTrack(tr) {
    if (tr.kind === "bell-pad") {
      const note = tr.melody[mIdx % tr.melody.length];
      playBell(note, 0.058, 1.25);
      if (mIdx % 4 === 0) {
        playLofiChord(tr.chords[Math.floor(mIdx / 4) % tr.chords.length], 0.024, 2.4);
      }
    } else if (tr.kind === "musicbox") {
      const note = tr.melody[mIdx % tr.melody.length];
      playBell(note, 0.052, 0.95);
      if (mIdx % 4 === 0) {
        const b = tr.bass[Math.floor(mIdx / 4) % tr.bass.length];
        playBell(b * 2, 0.028, 1.4);
        if (pulseBranches) pulseBranches(null, 1);
      }
    } else if (tr.kind === "edm") {
      const step = mIdx % 16;
      if (step % 2 === 0) {
        playKick(0.24, 155);
        if (pulseBranches && step % 4 === 0) pulseBranches(null, 2);
      } else {
        playHat(0.05, 0.05);
      }
      if (step % 4 === 2) playClap(0.075);
      if (step % 2 === 1) {
        playSynthBass(tr.bass[Math.floor(step / 2) % tr.bass.length], 0.1, 0.2);
      }
      const note = tr.melody[step];
      if (note) playLead(note, 0.048, 0.19, "triangle");
    } else if (tr.kind === "vinahouse") {
      const step = mIdx % 16;
      if (step % 2 === 0) {
        playKick(0.28, 175);
        if (pulseBranches && step % 4 === 0) pulseBranches(null, 3);
      } else {
        playHat(0.06, 0.055);
        playSynthBass(tr.bass[Math.floor(step / 2) % tr.bass.length], 0.125, 0.18);
      }
      if (step % 4 === 2) playClap(0.09);
      const note = tr.melody[step];
      if (note) playLead(note, 0.044, 0.16, "sawtooth");
    } else if (tr.kind === "zither") {
      playPluck(tr.notes[mIdx % tr.notes.length]);
    } else if (tr.kind === "lofi") {
      playLofiChord(tr.chords[mIdx % tr.chords.length]);
    } else if (tr.kind === "flute") {
      playFlute(tr.notes[mIdx % tr.notes.length]);
    }
    mIdx++;
  }

  function startMusicEngine() {
    stopMusicEngine();
    ensureAudioCtx();
    if (currentTrack === "custom") {
      connectCustomMediaToAnalyser();
      customAudioEl.volume = musicVol;
      customAudioEl.play().catch(() => {});
      return;
    }
    const tr = TRACKS[currentTrack] || TRACKS.nammobinhan;
    mIdx = 0;
    if (tr.kind === "lofi") startVinylNoise();
    stepTrack(tr);
    musicTimer = setInterval(() => stepTrack(tr), tr.tempo);
  }

  let displayTitleOverride = "";

  function getTrackLabel() {
    if (displayTitleOverride && currentTrack === "custom") return displayTitleOverride;
    if (currentTrack === "custom") return customAudioEl.dataset.label || "Nhạc nền";
    return (TRACKS[currentTrack] && TRACKS[currentTrack].name) || "Năm Mới Bình An";
  }

  function syncAudioUI() {
    const capsule = document.getElementById("audio-capsule");
    const icon = document.getElementById("audio-icon");
    const title = document.getElementById("track-title");
    if (capsule) capsule.classList.toggle("playing", audioOn);
    if (icon) icon.setAttribute("data-lucide", audioOn ? "pause" : "play");
    if (title) title.textContent = getTrackLabel();
    document.querySelectorAll(".track-chip[data-track]").forEach((c) => {
      c.classList.toggle("is-active", c.dataset.track === currentTrack);
    });
    if (window.lucide) window.lucide.createIcons();
  }

  function setTrack(trackKey, { fromUser = true, autoPlay = true } = {}) {
    const valid = TRACK_ORDER.includes(trackKey) ? trackKey : "custom";
    currentTrack = valid;
    if (fromUser) userSwitchedTrack = true;
    if (autoPlay && audioOn) startMusicEngine();
    syncAudioUI();
  }

  function applyDefaultAudioConfig({ audioUrl, audioTitle, defaultTrack }) {
    const nextUrl = audioUrl || DEFAULT_AUDIO_URL;
    const nextLabel = audioTitle || (audioUrl ? "Nhạc xuân" : "ptalove");
    const isSame = customAudioEl.getAttribute("data-src-url") === nextUrl;
    if (!isSame && !customAudioEl.dataset.blobUrl) {
      const wasPlayingCustom = audioOn && currentTrack === "custom";
      customAudioEl.src = nextUrl;
      customAudioEl.setAttribute("data-src-url", nextUrl);
      customAudioEl.load();
      if (wasPlayingCustom) customAudioEl.play().catch(() => {});
    }
    if (!customAudioEl.dataset.blobUrl) {
      customAudioEl.dataset.label = nextLabel;
      displayTitleOverride = audioTitle || "";
    }

    if (!userSwitchedTrack && defaultTrack && TRACK_ORDER.includes(defaultTrack)) {
      const changed = currentTrack !== defaultTrack;
      currentTrack = defaultTrack;
      if (changed && audioOn) startMusicEngine();
    }
    syncAudioUI();
  }

  function bindAutoplayUnlock(onBlocked) {
    if (onBlocked) onBlocked();
    if (unlockBound) return;
    unlockBound = true;
    const events = ["pointerdown", "touchstart", "click", "keydown"];
    const unlock = () => {
      if (userPausedAudio || audioOn) {
        events.forEach((ev) => window.removeEventListener(ev, unlock, true));
        unlockBound = false;
        return;
      }
      unlockAndPlay();
      if (audioOn) {
        events.forEach((ev) => window.removeEventListener(ev, unlock, true));
        unlockBound = false;
      }
    };
    events.forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  }

  function unlockAndPlay() {
    userPausedAudio = false;
    if (currentTrack === "custom") {
      customAudioEl.volume = musicVol;
      ensureAudioCtx();
      connectCustomMediaToAnalyser();
      customAudioEl.play().then(() => {
        audioOn = true;
        syncAudioUI();
      }).catch(() => {});
    } else {
      audioOn = true;
      startMusicEngine();
      syncAudioUI();
    }
  }

  function tryAutoplay({ onStarted, onBlocked } = {}) {
    if (userPausedAudio) return;
    if (audioOn) {
      if (onStarted) onStarted();
      return;
    }
    if (currentTrack === "custom") {
      customAudioEl.volume = musicVol;
      const p = customAudioEl.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          audioOn = true;
          syncAudioUI();
          if (onStarted) onStarted();
        }).catch(() => {
          bindAutoplayUnlock(onBlocked);
        });
      } else {
        bindAutoplayUnlock(onBlocked);
      }
    } else {
      ensureAudioCtx();
      if (audioCtx && audioCtx.state === "running") {
        audioOn = true;
        startMusicEngine();
        syncAudioUI();
        if (onStarted) onStarted();
      } else {
        bindAutoplayUnlock(onBlocked);
      }
    }
  }

  function playCustomTetAudio() {
    customAudioEl.volume = musicVol;
    const p = customAudioEl.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        audioOn = true;
        syncAudioUI();
      }).catch(() => {
        audioOn = false;
        syncAudioUI();
        showToast("Chạm nút Phát để nghe nhạc vừa tải");
      });
    }
  }

  function previewTrack(trackKey) {
    currentTrack = TRACK_ORDER.includes(trackKey) ? trackKey : "custom";
    userSwitchedTrack = true;
    userPausedAudio = false;
    audioOn = true;
    startMusicEngine();
    syncAudioUI();
    showToast(`♪ Đang nghe thử: ${getTrackLabel()}`);
  }

  function bindUI() {
    const mixerPopover = document.getElementById("mixer-popover");

    document.getElementById("btn-audio").addEventListener("click", () => {
      audioOn = !audioOn;
      if (audioOn) {
        userPausedAudio = false;
        startMusicEngine();
        showToast(`♪ ${getTrackLabel()}`);
      } else {
        userPausedAudio = true;
        stopMusicEngine();
        showToast("Đã tạm dừng nhạc");
      }
      syncAudioUI();
    });

    document.getElementById("btn-next-track").addEventListener("click", () => {
      const idx = TRACK_ORDER.indexOf(currentTrack);
      currentTrack = TRACK_ORDER[(idx + 1) % TRACK_ORDER.length];
      userSwitchedTrack = true;
      if (audioOn) startMusicEngine();
      syncAudioUI();
      showToast(`♪ ${getTrackLabel()}`);
    });

    document.getElementById("btn-mixer").addEventListener("click", () => {
      mixerPopover.classList.toggle("is-open");
      if (window.lucide) window.lucide.createIcons();
    });

    document.getElementById("btn-mixer-close").addEventListener("click", () => {
      mixerPopover.classList.remove("is-open");
    });

    document.querySelectorAll(".track-chip[data-track]").forEach((chip) => {
      chip.addEventListener("click", () => {
        currentTrack = chip.dataset.track;
        userSwitchedTrack = true;
        audioOn = true;
        userPausedAudio = false;
        startMusicEngine();
        syncAudioUI();
        showToast(`♪ ${getTrackLabel()}`);
      });
    });

    document.getElementById("btn-upload-mp3").addEventListener("click", () => {
      ensureAudioCtx();
      const input = document.getElementById("mp3-input");
      input.value = "";
      input.click();
    });

    document.getElementById("mp3-input").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (customAudioEl.dataset.blobUrl) URL.revokeObjectURL(customAudioEl.dataset.blobUrl);
      stopMusicEngine();
      const blobUrl = URL.createObjectURL(file);
      customAudioEl.src = blobUrl;
      customAudioEl.dataset.blobUrl = blobUrl;
      customAudioEl.dataset.label = file.name.replace(/\.[^.]+$/, "");
      customAudioEl.currentTime = 0;
      customAudioEl.load();
      currentTrack = "custom";
      userSwitchedTrack = true;
      audioOn = true;
      userPausedAudio = false;
      syncAudioUI();
      mixerPopover.classList.remove("is-open");
      if (customAudioEl.readyState >= 2) playCustomTetAudio();
      else {
        customAudioEl.addEventListener("canplay", playCustomTetAudio, { once: true });
        playCustomTetAudio();
      }
      showToast(`♪ Đang phát: ${customAudioEl.dataset.label}`);
    });

    document.getElementById("rng-music").addEventListener("input", (e) => {
      musicVol = Number(e.target.value) / 100;
      document.getElementById("lbl-music-vol").textContent = `${e.target.value}%`;
      customAudioEl.volume = musicVol;
      if (vinylGain) vinylGain.gain.value = 0.08 * musicVol;
    });

    document.getElementById("rng-sfx").addEventListener("input", (e) => {
      sfxVol = Number(e.target.value) / 100;
      document.getElementById("lbl-sfx-vol").textContent = `${e.target.value}%`;
    });

    syncAudioUI();
  }

  return {
    bindUI,
    tryAutoplay,
    unlockAndPlay,
    ensureAudioCtx,
    playUiSfx,
    setTrack,
    previewTrack,
    applyDefaultAudioConfig,
    isPlaying: () => audioOn,
  };
}
