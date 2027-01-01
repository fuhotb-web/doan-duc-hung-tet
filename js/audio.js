import { DEFAULT_AUDIO_URL } from "./config.js";

const TRACKS = {
  zither: {
    name: "Khúc Xuân Đàn Tranh",
    tempo: 720,
    notes: [523.25, 587.33, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25],
  },
  lofi: {
    name: "Đêm Giao Thừa Lo-fi",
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
    tempo: 1120,
    notes: [392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 329.63],
  },
};
const TRACK_ORDER = ["custom", "zither", "lofi", "flute"];

export function createAudioEngine({ showToast, pulseBranches }) {
  let audioCtx = null;
  let musicTimer = null;
  let mIdx = 0;
  let musicVol = 0.7;
  let sfxVol = 0.55;
  let audioOn = false;
  let userPausedAudio = false;
  let currentTrack = "custom";
  let vinylNode = null;
  let vinylGain = null;

  const customAudioEl = new Audio(DEFAULT_AUDIO_URL);
  customAudioEl.loop = true;
  customAudioEl.preload = "auto";
  customAudioEl.dataset.label = "ptalove";

  function ensureAudioCtx() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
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
    vinylGain.connect(ctxA.destination);
    vinylNode.start();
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
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 1.1);
    if (pulseBranches) pulseBranches(null, 2);
  }

  function playLofiChord(freqs) {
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
      gain.gain.linearRampToValueAtTime(0.026 * musicVol, t + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 1.32);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 1.36);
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
    gain.connect(audioCtx.destination);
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

  function startMusicEngine() {
    stopMusicEngine();
    ensureAudioCtx();
    if (currentTrack === "custom") {
      customAudioEl.volume = musicVol;
      customAudioEl.play().catch(() => {});
      return;
    }
    const tr = TRACKS[currentTrack];
    mIdx = 0;
    if (currentTrack === "zither") {
      playPluck(tr.notes[0]);
      musicTimer = setInterval(() => {
        mIdx = (mIdx + 1) % tr.notes.length;
        playPluck(tr.notes[mIdx]);
      }, tr.tempo);
    } else if (currentTrack === "lofi") {
      startVinylNoise();
      playLofiChord(tr.chords[0]);
      musicTimer = setInterval(() => {
        mIdx = (mIdx + 1) % tr.chords.length;
        playLofiChord(tr.chords[mIdx]);
      }, tr.tempo);
    } else if (currentTrack === "flute") {
      playFlute(tr.notes[0]);
      musicTimer = setInterval(() => {
        mIdx = (mIdx + 1) % tr.notes.length;
        playFlute(tr.notes[mIdx]);
      }, tr.tempo);
    }
  }

  function getTrackLabel() {
    return currentTrack === "custom" ? (customAudioEl.dataset.label || "Nhạc nền") : TRACKS[currentTrack].name;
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

  function setCustomAudioSource(url, label) {
    if (!url) return;
    const isSame = customAudioEl.getAttribute("data-src-url") === url;
    if (isSame) {
      if (label) customAudioEl.dataset.label = label;
      syncAudioUI();
      return;
    }
    const wasPlaying = audioOn && currentTrack === "custom";
    customAudioEl.src = url;
    customAudioEl.setAttribute("data-src-url", url);
    customAudioEl.dataset.label = label || "Nhạc nền";
    customAudioEl.load();
    if (wasPlaying) customAudioEl.play().catch(() => {});
    syncAudioUI();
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

  function tryAutoplay() {
    if (userPausedAudio || audioOn) return;
    customAudioEl.volume = musicVol;
    customAudioEl.play().then(() => {
      audioOn = true;
      currentTrack = "custom";
      syncAudioUI();
    }).catch(() => {
      const unlock = () => {
        if (userPausedAudio || audioOn) return;
        customAudioEl.volume = musicVol;
        customAudioEl.play().then(() => {
          audioOn = true;
          currentTrack = "custom";
          syncAudioUI();
        }).catch(() => {});
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
      };
      window.addEventListener("pointerdown", unlock, { once: true });
      window.addEventListener("keydown", unlock, { once: true });
    });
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
    ensureAudioCtx,
    playUiSfx,
    setCustomAudioSource,
    isPlaying: () => audioOn,
  };
}
