import { DEFAULT_AUDIO_URL } from "./config.js";

export const BUILTIN_TRACK = {
  key: "nammobinhan",
  name: "Năm Mới Bình An",
  kind: "bell-pad",
  tempo: 620,
  melody: [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25],
  chords: [
    [261.63, 329.63, 392.0],
    [220.0, 261.63, 329.63],
    [174.61, 220.0, 261.63],
    [196.0, 246.94, 293.66],
  ],
};

export const VISUALIZER_STYLES = [
  { key: "bars",   label: "Cột sóng (5 cột)" },
  { key: "mirror", label: "Sóng đối xứng" },
  { key: "wave",   label: "Sóng mềm (Line)" },
  { key: "dots",   label: "Hạt ánh sáng" },
  { key: "pulse",  label: "Hào quang avatar" },
];

export function createAudioEngine({ showToast, pulseBranches }) {
  let audioCtx = null;
  let masterGain = null;
  let analyser = null;
  let freqData = null;
  let timeData = null;
  let mediaSrcConnected = false;
  let vizRaf = null;
  let musicTimer = null;
  let mIdx = 0;
  let musicVol = 0.7;
  let sfxVol = 0.55;
  let audioOn = false;
  let userPausedAudio = false;
  let userSwitchedTrack = false;
  let unlockBound = false;

  // Dynamic playlist: built-in "Năm Mới Bình An" + admin tracks from Supabase
  let savedTracks = []; // [{ id, title, url }]
  let currentTrack = "nammobinhan"; // "nammobinhan" | "track:<id>" | "local"
  let visualizerStyle = "bars";

  const customAudioEl = new Audio(DEFAULT_AUDIO_URL);
  customAudioEl.loop = true;
  customAudioEl.preload = "auto";
  customAudioEl.crossOrigin = "anonymous";
  customAudioEl.dataset.label = "ptalove";
  customAudioEl.setAttribute("data-src-url", DEFAULT_AUDIO_URL);

  function getPlaylistOrder() {
    const order = ["nammobinhan"];
    for (const t of savedTracks) {
      order.push(`track:${t.id}`);
    }
    if (customAudioEl.dataset.blobUrl) order.push("local");
    return order;
  }

  function findSavedTrack(key) {
    if (!key || !key.startsWith("track:")) return null;
    const id = key.slice(6);
    return savedTracks.find((t) => String(t.id) === String(id)) || null;
  }

  function ensureAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;
      freqData = new Uint8Array(analyser.frequencyBinCount);
      timeData = new Uint8Array(analyser.fftSize);
      masterGain.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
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
      if (isCrossOrigin && !customAudioEl.crossOrigin) return;
      const srcNode = audioCtx.createMediaElementSource(customAudioEl);
      srcNode.connect(masterGain);
      mediaSrcConnected = true;
    } catch {}
  }

  function drawWaveCanvas(canvas, energy, useFallback) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.beginPath();
    ctx.lineWidth = 2.4;
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#fde68a");
    grad.addColorStop(0.5, "#fef9c3");
    grad.addColorStop(1, "#f59e0b");
    ctx.strokeStyle = grad;

    const mid = h / 2;
    if (useFallback || !timeData) {
      const t = performance.now() / 160;
      const amp = audioOn ? (4 + energy * 10) : 2;
      for (let x = 0; x <= w; x += 2) {
        const y = mid + Math.sin(x * 0.22 + t) * amp * Math.sin((x / w) * Math.PI);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    } else {
      analyser.getByteTimeDomainData(timeData);
      const step = w / (timeData.length - 1);
      for (let i = 0; i < timeData.length; i++) {
        const v = (timeData[i] - 128) / 128;
        const x = i * step;
        const y = mid + v * (h * 0.44);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  }

  function startVisualizerLoop() {
    const loop = () => {
      vizRaf = requestAnimationFrame(loop);
      const barsWrap = document.getElementById("eq-bars");
      const waveCanvas = document.getElementById("eq-wave");
      const bars = document.querySelectorAll("#eq-bars .eq-bar");
      const avatarWrap = document.querySelector(".hero-avatar-wrap");

      if (barsWrap) barsWrap.dataset.style = visualizerStyle;
      if (waveCanvas) waveCanvas.classList.toggle("hidden", visualizerStyle !== "wave");
      if (barsWrap) barsWrap.classList.toggle("hidden", visualizerStyle === "wave");

      if (!audioOn) {
        bars.forEach((b) => { b.style.height = ""; b.style.transform = ""; b.style.opacity = ""; });
        if (waveCanvas) drawWaveCanvas(waveCanvas, 0, true);
        if (avatarWrap) avatarWrap.style.boxShadow = "";
        return;
      }

      let energy = 0;
      if (analyser && freqData) {
        analyser.getByteFrequencyData(freqData);
        for (let i = 0; i < 6; i++) energy += freqData[i] || 0;
        energy = energy / (6 * 255);
      }

      const isMedia = currentTrack !== "nammobinhan";
      const useFallback = energy < 0.01 && isMedia;
      const t = performance.now() / 160;
      if (useFallback) energy = 0.25 + 0.2 * Math.abs(Math.sin(t));

      if (visualizerStyle === "wave") {
        drawWaveCanvas(waveCanvas, energy, useFallback);
      } else {
        bars.forEach((b, i) => {
          const val = useFallback
            ? (0.28 + 0.65 * Math.abs(Math.sin(t + i * 0.85)))
            : ((freqData && freqData[i * 2 + 1]) || (freqData && freqData[i]) || 0) / 255;

          if (visualizerStyle === "dots") {
            const sc = 0.75 + val * 0.9;
            b.style.height = "6px";
            b.style.transform = `scale(${sc.toFixed(2)})`;
            b.style.opacity = (0.5 + val * 0.5).toFixed(2);
          } else if (visualizerStyle === "mirror") {
            const h = Math.max(4, Math.min(18, 4 + val * 14));
            b.style.height = `${h.toFixed(1)}px`;
            b.style.transform = "";
            b.style.opacity = "1";
          } else if (visualizerStyle === "pulse") {
            const h = Math.max(4, Math.min(10, 4 + val * 6));
            b.style.height = `${h.toFixed(1)}px`;
            b.style.transform = "";
            b.style.opacity = (0.45 + val * 0.45).toFixed(2);
          } else {
            // classic bars
            const h = Math.max(4, Math.min(16, 4 + val * 14));
            b.style.height = `${h.toFixed(1)}px`;
            b.style.transform = "";
            b.style.opacity = "1";
          }
        });
      }

      if (avatarWrap) {
        const boost = visualizerStyle === "pulse" ? 80 : 48;
        const glow = Math.round(36 + energy * boost);
        const alpha = (0.38 + energy * (visualizerStyle === "pulse" ? 0.58 : 0.42)).toFixed(2);
        avatarWrap.style.boxShadow = `0 0 ${glow}px rgba(251, 191, 36, ${alpha}), 0 14px 32px rgba(0, 0, 0, 0.5)`;
      }
    };
    vizRaf = requestAnimationFrame(loop);
  }

  function playBell(freq, volScale = 0.06, dur = 1.05) {
    if (!audioCtx || musicVol <= 0.01 || !freq) return;
    const t = audioCtx.currentTime;
    const o1 = audioCtx.createOscillator();
    const o2 = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    const g2 = audioCtx.createGain();
    o1.type = "sine";
    o2.type = "triangle";
    o1.frequency.value = freq;
    o2.frequency.value = freq * 2;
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

  function playPadChord(freqs, volScale = 0.024, dur = 2.4) {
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
      g.connect(getOutNode());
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
        g.connect(getOutNode());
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
      g.connect(getOutNode());
      src.start(t);
    }
  }

  function stopMusicEngine() {
    clearInterval(musicTimer);
    musicTimer = null;
    customAudioEl.pause();
  }

  function loadMediaUrl(url, label) {
    const nextUrl = url || DEFAULT_AUDIO_URL;
    const prevUrl = customAudioEl.getAttribute("data-src-url") || "";
    customAudioEl.dataset.label = label || "Nhạc xuân";
    if (prevUrl !== nextUrl) {
      customAudioEl.src = nextUrl;
      customAudioEl.setAttribute("data-src-url", nextUrl);
      customAudioEl.load();
    }
  }

  function startMusicEngine() {
    stopMusicEngine();
    ensureAudioCtx();
    if (currentTrack === "nammobinhan") {
      mIdx = 0;
      const step = () => {
        const note = BUILTIN_TRACK.melody[mIdx % BUILTIN_TRACK.melody.length];
        playBell(note, 0.058, 1.25);
        if (mIdx % 4 === 0) {
          playPadChord(BUILTIN_TRACK.chords[Math.floor(mIdx / 4) % BUILTIN_TRACK.chords.length], 0.024, 2.4);
        }
        mIdx++;
      };
      step();
      musicTimer = setInterval(step, BUILTIN_TRACK.tempo);
      return;
    }

    if (currentTrack === "local" && customAudioEl.dataset.blobUrl) {
      connectCustomMediaToAnalyser();
      customAudioEl.volume = musicVol;
      customAudioEl.play().catch(() => {});
      return;
    }

    const found = findSavedTrack(currentTrack);
    if (found) {
      loadMediaUrl(found.url, found.title);
      connectCustomMediaToAnalyser();
      customAudioEl.volume = musicVol;
      customAudioEl.play().catch(() => {});
      return;
    }

    // Fallback to built-in Năm Mới Bình An
    currentTrack = "nammobinhan";
    startMusicEngine();
  }

  function getTrackLabel() {
    if (currentTrack === "nammobinhan") return BUILTIN_TRACK.name;
    if (currentTrack === "local") return customAudioEl.dataset.label || "Nhạc từ máy";
    const found = findSavedTrack(currentTrack);
    if (found) return found.title;
    return BUILTIN_TRACK.name;
  }

  function renderMixerTracks() {
    const grid = document.getElementById("mixer-track-list");
    if (!grid) return;
    const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const items = [
      { key: "nammobinhan", label: BUILTIN_TRACK.name },
      ...savedTracks.map((t) => ({ key: `track:${t.id}`, label: t.title })),
    ];
    if (customAudioEl.dataset.blobUrl) {
      items.push({ key: "local", label: customAudioEl.dataset.label || "Nhạc từ máy" });
    }
    grid.innerHTML = items.map((it) => `
      <button type="button" class="track-chip truncate ${it.key === currentTrack ? "is-active" : ""}" data-track="${esc(it.key)}" title="${esc(it.label)}">${esc(it.label)}</button>
    `).join("");
  }

  function syncAudioUI() {
    const capsule = document.getElementById("audio-capsule");
    const icon = document.getElementById("audio-icon");
    const title = document.getElementById("track-title");
    if (capsule) capsule.classList.toggle("playing", audioOn);
    if (icon) icon.setAttribute("data-lucide", audioOn ? "pause" : "play");
    if (title) title.textContent = getTrackLabel();
    renderMixerTracks();
    const barsWrap = document.getElementById("eq-bars");
    if (barsWrap) barsWrap.dataset.style = visualizerStyle;
    if (window.lucide) window.lucide.createIcons();
  }

  function setVisualizerStyle(style) {
    const valid = VISUALIZER_STYLES.some((s) => s.key === style) ? style : "bars";
    visualizerStyle = valid;
    syncAudioUI();
  }

  function setPlaylist(tracksList, { defaultTrack } = {}) {
    savedTracks = Array.isArray(tracksList) ? tracksList : [];
    const order = getPlaylistOrder();

    if (!userSwitchedTrack && defaultTrack && order.includes(defaultTrack)) {
      const changed = currentTrack !== defaultTrack;
      currentTrack = defaultTrack;
      if (changed && audioOn) startMusicEngine();
    } else if (!order.includes(currentTrack)) {
      currentTrack = savedTracks.length ? `track:${savedTracks[0].id}` : "nammobinhan";
      if (audioOn) startMusicEngine();
    }
    syncAudioUI();
  }

  function setTrack(trackKey, { fromUser = true, autoPlay = true } = {}) {
    const order = getPlaylistOrder();
    currentTrack = order.includes(trackKey) ? trackKey : "nammobinhan";
    if (fromUser) userSwitchedTrack = true;
    if (autoPlay && audioOn) startMusicEngine();
    syncAudioUI();
  }

  function previewTrack(trackKey) {
    const order = getPlaylistOrder();
    currentTrack = order.includes(trackKey) ? trackKey : "nammobinhan";
    userSwitchedTrack = true;
    userPausedAudio = false;
    audioOn = true;
    startMusicEngine();
    syncAudioUI();
    showToast(`♪ Đang phát: ${getTrackLabel()}`);
  }

  function unlockAndPlay() {
    userPausedAudio = false;
    audioOn = true;
    startMusicEngine();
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
      events.forEach((ev) => window.removeEventListener(ev, unlock, true));
      unlockBound = false;
    };
    events.forEach((ev) => window.addEventListener(ev, unlock, { capture: true, passive: true }));
  }

  function tryAutoplay({ onStarted, onBlocked } = {}) {
    if (userPausedAudio) return;
    if (audioOn) {
      if (onStarted) onStarted();
      return;
    }
    if (currentTrack === "nammobinhan") {
      ensureAudioCtx();
      if (audioCtx && audioCtx.state === "running") {
        audioOn = true;
        startMusicEngine();
        syncAudioUI();
        if (onStarted) onStarted();
      } else {
        bindAutoplayUnlock(onBlocked);
      }
      return;
    }

    const found = findSavedTrack(currentTrack);
    if (found) loadMediaUrl(found.url, found.title);
    customAudioEl.volume = musicVol;
    const p = customAudioEl.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        audioOn = true;
        syncAudioUI();
        if (onStarted) onStarted();
      }).catch(() => bindAutoplayUnlock(onBlocked));
    } else {
      bindAutoplayUnlock(onBlocked);
    }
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
      const order = getPlaylistOrder();
      const idx = order.indexOf(currentTrack);
      currentTrack = order[(idx + 1) % order.length];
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

    const listWrap = document.getElementById("mixer-track-list");
    if (listWrap) {
      listWrap.addEventListener("click", (e) => {
        const chip = e.target.closest("[data-track]");
        if (!chip) return;
        currentTrack = chip.dataset.track;
        userSwitchedTrack = true;
        audioOn = true;
        userPausedAudio = false;
        startMusicEngine();
        syncAudioUI();
        showToast(`♪ ${getTrackLabel()}`);
      });
    }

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
      customAudioEl.setAttribute("data-src-url", blobUrl);
      customAudioEl.dataset.blobUrl = blobUrl;
      customAudioEl.dataset.label = file.name.replace(/\.[^.]+$/, "");
      customAudioEl.currentTime = 0;
      customAudioEl.load();
      currentTrack = "local";
      userSwitchedTrack = true;
      audioOn = true;
      userPausedAudio = false;
      syncAudioUI();
      mixerPopover.classList.remove("is-open");
      customAudioEl.volume = musicVol;
      customAudioEl.play().catch(() => showToast("Chạm nút Phát để nghe nhạc vừa tải"));
      showToast(`♪ Đang phát: ${customAudioEl.dataset.label}`);
    });

    document.getElementById("rng-music").addEventListener("input", (e) => {
      musicVol = Number(e.target.value) / 100;
      document.getElementById("lbl-music-vol").textContent = `${e.target.value}%`;
      customAudioEl.volume = musicVol;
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
    setPlaylist,
    setTrack,
    previewTrack,
    setVisualizerStyle,
    getVisualizerStyle: () => visualizerStyle,
    isPlaying: () => audioOn,
  };
}
