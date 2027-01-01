const FW_SCHEMES = [
  ["#fffef2", "#fde047", "#f59e0b", "#fb923c"],
  ["#fff1f2", "#fda4af", "#fb7185", "#fde047"],
  ["#fef9c3", "#fde047", "#38bdf8", "#a5f3fc"],
  ["#fff7ed", "#fdba74", "#ef4444", "#fde047"],
];

export function createEffectsEngine({ onBoomSfx, isAudioPlaying }) {
  const canvas = document.getElementById("tet-canvas");
  const ctx = canvas.getContext("2d");
  const branchTL = document.querySelector(".branch-tl");
  const branchTR = document.querySelector(".branch-tr");
  const lanternL = document.querySelector(".lantern-l");
  const lanternR = document.querySelector(".lantern-r");
  const skyAura = document.querySelector(".sky-aura");
  const photoBg = document.getElementById("photo-bg");

  let fxOn = true;
  let blossoms = [], skyLanterns = [], wishLanterns = [], embers = [], rockets = [], sparks = [], burstFlashes = [], cursorDust = [];
  let vw = window.innerWidth, vh = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let tickNum = 0;
  let beatToggle = false;
  let pxTarget = 0, pyTarget = 0, pxCur = 0, pyCur = 0;
  let lastDustAt = 0;

  function resize() {
    vw = window.innerWidth;
    vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    canvas.style.width = `${vw}px`;
    canvas.style.height = `${vh}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initScene() {
    blossoms = Array.from({ length: 24 }, () => ({
      x: Math.random() * vw,
      y: Math.random() * vh,
      vx: -0.35 + Math.random() * 0.7,
      vy: 0.55 + Math.random() * 0.85,
      size: 5 + Math.random() * 5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.032,
      phase: Math.random() * Math.PI * 2,
      isMai: Math.random() > 0.42,
    }));
    skyLanterns = Array.from({ length: 7 }, () => ({
      x: Math.random() * vw,
      y: Math.random() * vh,
      vy: -(0.22 + Math.random() * 0.28),
      size: 7 + Math.random() * 7,
      phase: Math.random() * Math.PI * 2,
    }));
    embers = Array.from({ length: 24 }, () => ({
      x: Math.random() * vw,
      y: Math.random() * vh,
      vy: -(0.25 + Math.random() * 0.5),
      r: 1 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function launchRocket(tx, ty, shape = null) {
    if (!fxOn) return;
    const scheme = shape === "heart"
      ? ["#fff1f2", "#fb7185", "#f43f5e", "#fda4af"]
      : shape === "mai"
        ? ["#fffef2", "#fef08a", "#facc15", "#f59e0b"]
        : FW_SCHEMES[Math.floor(Math.random() * FW_SCHEMES.length)];
    rockets.push({
      x: tx + (Math.random() - 0.5) * 44,
      y: vh + 12,
      px: tx,
      py: vh + 12,
      tx,
      ty,
      vy: -11.5 - Math.random() * 2.5,
      color: scheme[1],
      scheme,
      shape,
    });
  }

  function spawnShapedBurst(cx, cy, shape, scheme = null) {
    if (!fxOn) return;
    const palette = scheme || (shape === "heart"
      ? ["#fff1f2", "#fb7185", "#f43f5e", "#fde047"]
      : ["#fffef2", "#fef08a", "#facc15", "#f59e0b"]);
    burstFlashes.push({ x: cx, y: cy, r: 8, maxR: 84, life: 1, color: palette[1] });
    const count = shape === "heart" ? 56 : 60;
    for (let i = 0; i < count; i++) {
      const t = (Math.PI * 2 * i) / count;
      let vx = 0, vy = 0;
      if (shape === "heart") {
        // Parametric heart curve
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        vx = hx * 0.25;
        vy = hy * 0.25;
      } else {
        // 5-petal Hoa Mai flower curve
        const rPetal = 1.6 + 2.4 * Math.abs(Math.cos(2.5 * t));
        vx = Math.cos(t) * rPetal;
        vy = Math.sin(t) * rPetal;
      }
      sparks.push({
        x: cx, y: cy, px: cx, py: cy,
        vx: vx * (0.94 + Math.random() * 0.12),
        vy: vy * (0.94 + Math.random() * 0.12),
        life: 1,
        decay: 0.0078 + Math.random() * 0.0035,
        r: 2.8 + Math.random() * 1.3,
        color: palette[i % palette.length],
      });
    }
    if (shape === "mai") {
      // Warm amber flower center
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        sparks.push({
          x: cx, y: cy, px: cx, py: cy,
          vx: Math.cos(a) * 0.9,
          vy: Math.sin(a) * 0.9,
          life: 1,
          decay: 0.011,
          r: 2.5,
          color: "#ea580c",
        });
      }
    }
    if (sparks.length > 460) sparks.splice(0, sparks.length - 460);
  }

  function launchSpecialSalvo() {
    if (!fxOn) return;
    launchRocket(vw * 0.34, vh * 0.24, "heart");
    setTimeout(() => launchRocket(vw * 0.66, vh * 0.22, "mai"), 260);
  }

  function launchWishLantern(senderName) {
    if (!fxOn) return;
    const clean = String(senderName || "Khách xuân").trim().slice(0, 18);
    wishLanterns.push({
      x: vw * (0.14 + Math.random() * 0.72),
      y: vh + 32,
      vy: -(0.62 + Math.random() * 0.28),
      phase: Math.random() * Math.PI * 2,
      label: clean,
      alpha: 0,
    });
    if (wishLanterns.length > 8) wishLanterns.shift();
  }

  function spawnBurst(cx, cy, count = 48, scheme = null) {
    if (!fxOn) return;
    const palette = scheme || FW_SCHEMES[Math.floor(Math.random() * FW_SCHEMES.length)];
    burstFlashes.push({ x: cx, y: cy, r: 8, maxR: 72 + Math.random() * 28, life: 1, color: palette[1] });
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.12;
      const spd = 2.6 + Math.random() * 3.8;
      sparks.push({
        x: cx, y: cy, px: cx, py: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        decay: 0.0085 + Math.random() * 0.0065,
        r: 2.6 + Math.random() * 1.9,
        color: palette[Math.floor(Math.random() * palette.length)],
      });
    }
    const innerCount = Math.round(count * 0.42);
    for (let i = 0; i < innerCount; i++) {
      const ang = (Math.PI * 2 * i) / innerCount + Math.random() * 0.2;
      const spd = 1.1 + Math.random() * 1.8;
      sparks.push({
        x: cx, y: cy, px: cx, py: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 1,
        decay: 0.011 + Math.random() * 0.007,
        r: 2.2 + Math.random() * 1.4,
        color: palette[0],
      });
    }
    if (sparks.length > 420) sparks.splice(0, sparks.length - 420);
  }

  function drawFlower(x, y, size, rot, color, core) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(0, -size * 0.65, size * 0.42, size * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function shedPetalsFromBranch(side, count = 4) {
    if (!fxOn) return;
    const startX = side === "left" ? Math.min(vw * 0.32, 180) : vw - Math.min(vw * 0.32, 180);
    const startY = 36 + Math.random() * 58;
    for (let i = 0; i < count; i++) {
      blossoms.push({
        x: startX + (Math.random() - 0.5) * 90,
        y: startY + (Math.random() - 0.5) * 35,
        vx: (side === "left" ? 0.5 : -0.5) + (Math.random() - 0.5) * 1.4,
        vy: 1.15 + Math.random() * 1.35,
        size: 4.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.06,
        phase: Math.random() * Math.PI * 2,
        isMai: Math.random() > 0.42,
        temp: true,
      });
    }
    if (blossoms.length > 52) blossoms.splice(24, blossoms.length - 52);
  }

  function pulseBranches(forceSide = null, petalCount = 3) {
    if (!fxOn) return;
    beatToggle = !beatToggle;
    const shakeL = forceSide === "left" || forceSide === "both" || (!forceSide && beatToggle);
    const shakeR = forceSide === "right" || forceSide === "both" || (!forceSide && !beatToggle);
    if (branchTL && shakeL) {
      branchTL.classList.remove("beat-l");
      void branchTL.offsetWidth;
      branchTL.classList.add("beat-l");
      shedPetalsFromBranch("left", petalCount);
    }
    if (branchTR && shakeR) {
      branchTR.classList.remove("beat-r");
      void branchTR.offsetWidth;
      branchTR.classList.add("beat-r");
      shedPetalsFromBranch("right", petalCount);
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    if (!fxOn || document.hidden) return;
    tickNum++;
    const w = vw, h = vh;
    ctx.clearRect(0, 0, w, h);

    if (tickNum % 58 === 0) {
      const rShape = Math.random() < 0.16 ? "heart" : Math.random() < 0.32 ? "mai" : null;
      launchRocket(w * (0.12 + Math.random() * 0.76), h * (0.1 + Math.random() * 0.3), rShape);
      if (Math.random() > 0.58) {
        setTimeout(() => launchRocket(w * (0.12 + Math.random() * 0.76), h * (0.12 + Math.random() * 0.28)), 220);
      }
    }

    for (const l of skyLanterns) {
      l.phase += 0.015;
      l.y += l.vy;
      l.x += Math.sin(l.phase) * 0.28;
      if (l.y < -30) { l.y = h + 28; l.x = Math.random() * w; }
      const glow = 0.28 + Math.sin(l.phase * 2) * 0.08;
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.fillStyle = `rgba(251, 146, 60, ${glow.toFixed(2)})`;
      ctx.beginPath();
      ctx.roundRect(-l.size * 0.55, -l.size * 0.7, l.size * 1.1, l.size * 1.4, 4);
      ctx.fill();
      ctx.fillStyle = `rgba(254, 240, 138, ${(glow + 0.16).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, l.size * 0.22, l.size * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating Wish Sky Lanterns (carrying sender name in realtime!)
    for (let i = wishLanterns.length - 1; i >= 0; i--) {
      const wl = wishLanterns[i];
      wl.phase += 0.018;
      wl.y += wl.vy;
      wl.x += Math.sin(wl.phase) * 0.42;
      if (wl.y > h - 100) wl.alpha = Math.min(1, wl.alpha + 0.03);
      else if (wl.y < 80) wl.alpha = Math.max(0, wl.alpha - 0.025);
      else wl.alpha = Math.min(1, wl.alpha + 0.02);
      if (wl.y < -60) { wishLanterns.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = wl.alpha;
      ctx.translate(wl.x, wl.y);
      const lg = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
      lg.addColorStop(0, "rgba(254, 240, 138, 0.75)");
      lg.addColorStop(0.55, "rgba(251, 146, 60, 0.42)");
      lg.addColorStop(1, "rgba(251, 146, 60, 0)");
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(234, 88, 12, 0.88)";
      ctx.beginPath();
      ctx.roundRect(-10, -13, 20, 24, 6);
      ctx.fill();
      ctx.fillStyle = "rgba(254, 249, 195, 0.92)";
      ctx.beginPath();
      ctx.arc(0, 4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "600 10.5px 'Be Vietnam Pro', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(254, 243, 199, 0.95)";
      ctx.fillText(wl.label, 0, 24);
      ctx.restore();
    }

    for (const em of embers) {
      em.phase += 0.03;
      em.y += em.vy;
      em.x += Math.sin(em.phase) * 0.3;
      if (em.y < -10) { em.y = h + 10; em.x = Math.random() * w; }
      const a = 0.22 + (Math.sin(em.phase * 1.4) * 0.5 + 0.5) * 0.58;
      ctx.fillStyle = `rgba(253, 224, 71, ${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(em.x, em.y, em.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const b of blossoms) {
      b.phase += 0.022;
      b.x += b.vx + Math.sin(b.phase) * 0.52;
      b.y += b.vy;
      b.rot += b.vrot;
      if (b.y > h + 24) {
        if (b.temp) { b.y = h + 999; continue; }
        b.y = -24;
        b.x = Math.random() * w;
      }
      if (b.x > w + 24) b.x = -24;
      if (b.x < -24) b.x = w + 24;
      if (b.isMai) drawFlower(b.x, b.y, b.size, b.rot, "rgba(253,224,71,0.8)", "#b45309");
      else drawFlower(b.x, b.y, b.size * 0.92, b.rot, "rgba(251,207,232,0.84)", "#be185d");
    }

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    for (let i = rockets.length - 1; i >= 0; i--) {
      const rk = rockets[i];
      rk.px = rk.x; rk.py = rk.y;
      rk.x += (rk.tx - rk.x) * 0.085;
      rk.y += rk.vy;
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = rk.color || "#fde047";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(rk.px, rk.py + 12);
      ctx.lineTo(rk.x, rk.y);
      ctx.stroke();
      ctx.fillStyle = "#fffef2";
      ctx.beginPath();
      ctx.arc(rk.x, rk.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (rk.y <= rk.ty) {
        if (rk.shape) spawnShapedBurst(rk.tx, rk.ty, rk.shape, rk.scheme);
        else spawnBurst(rk.tx, rk.ty, 52, rk.scheme);
        rockets.splice(i, 1);
      }
    }

    for (let i = burstFlashes.length - 1; i >= 0; i--) {
      const bf = burstFlashes[i];
      bf.r += (bf.maxR - bf.r) * 0.14;
      bf.life -= 0.036;
      if (bf.life <= 0) { burstFlashes.splice(i, 1); continue; }
      const grad = ctx.createRadialGradient(bf.x, bf.y, 0, bf.x, bf.y, bf.r);
      grad.addColorStop(0, `rgba(255, 254, 240, ${(bf.life * 0.72).toFixed(2)})`);
      grad.addColorStop(0.4, `rgba(253, 224, 71, ${(bf.life * 0.34).toFixed(2)})`);
      grad.addColorStop(1, "rgba(253, 224, 71, 0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bf.x, bf.y, bf.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = bf.life * 0.45;
      ctx.strokeStyle = bf.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bf.x, bf.y, bf.r * 0.92, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.lineCap = "round";
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.px = s.x; s.py = s.y;
      s.x += s.vx; s.y += s.vy;
      s.vx *= 0.968; s.vy = s.vy * 0.968 + 0.048;
      s.life -= s.decay;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, s.life * 1.15);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1.1, s.r * s.life);
      ctx.beginPath();
      ctx.moveTo(s.px, s.py);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.restore();

    for (let i = cursorDust.length - 1; i >= 0; i--) {
      const d = cursorDust[i];
      d.x += d.vx; d.y += d.vy;
      d.life -= 0.026;
      if (d.life <= 0) { cursorDust.splice(i, 1); continue; }
      ctx.globalAlpha = d.life * 0.85;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r * d.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function start() {
    resize();
    initScene();
    window.addEventListener("resize", resize);

    document.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button, a, input, textarea, .modal-sheet, .mixer-popover")) return;
      if (e.clientY < window.innerHeight * 0.85) {
        if (onBoomSfx) onBoomSfx();
        launchRocket(e.clientX, e.clientY);
      }
    });

    window.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      pxTarget = (e.clientX / Math.max(vw, 1) - 0.5) * 2;
      pyTarget = (e.clientY / Math.max(vh, 1) - 0.5) * 2;
      const now = performance.now();
      if (fxOn && now - lastDustAt > 28 && cursorDust.length < 28) {
        lastDustAt = now;
        cursorDust.push({
          x: e.clientX,
          y: e.clientY,
          vx: (Math.random() - 0.5) * 0.5,
          vy: -0.35 - Math.random() * 0.45,
          r: 1.8 + Math.random() * 1.8,
          life: 1,
          color: Math.random() > 0.35 ? "#fde68a" : "#fb923c",
        });
      }
    }, { passive: true });

    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduceMotion) {
      const parallaxLoop = () => {
        pxCur += (pxTarget - pxCur) * 0.06;
        pyCur += (pyTarget - pyCur) * 0.06;
        if (photoBg) photoBg.style.transform = `scale(1.05) translate3d(${(pxCur * -10).toFixed(1)}px, ${(pyCur * -7).toFixed(1)}px, 0)`;
        if (skyAura) skyAura.style.transform = `translate3d(${(pxCur * -14).toFixed(1)}px, ${(pyCur * -10).toFixed(1)}px, 0)`;
        if (branchTL) branchTL.style.transform = `translate3d(${(pxCur * 8).toFixed(1)}px, ${(pyCur * 6).toFixed(1)}px, 0)`;
        if (branchTR) branchTR.style.transform = `scaleX(-1) translate3d(${(pxCur * -8).toFixed(1)}px, ${(pyCur * 6).toFixed(1)}px, 0)`;
        if (lanternL) lanternL.style.marginLeft = `${(pxCur * 12).toFixed(1)}px`;
        if (lanternR) lanternR.style.marginRight = `${(pxCur * -12).toFixed(1)}px`;
        requestAnimationFrame(parallaxLoop);
      };
      parallaxLoop();
    }

    if (branchTL) branchTL.addEventListener("click", () => pulseBranches("left", 7));
    if (branchTR) branchTR.addEventListener("click", () => pulseBranches("right", 7));
    setInterval(() => {
      if (fxOn && !(isAudioPlaying && isAudioPlaying())) pulseBranches(null, 2);
    }, 2100);

    animate();

    setTimeout(() => launchRocket(vw * 0.24, vh * 0.22), 180);
    setTimeout(() => launchRocket(vw * 0.76, vh * 0.2), 420);
    setTimeout(() => launchRocket(vw * 0.5, vh * 0.16), 720);
  }

  function toggleFx() {
    fxOn = !fxOn;
    document.body.classList.toggle("fx-paused", !fxOn);
    return fxOn;
  }

  return {
    start,
    toggleFx,
    launchRocket,
    launchSpecialSalvo,
    launchWishLantern,
    spawnBurst,
    pulseBranches,
    isFxOn: () => fxOn,
  };
}
