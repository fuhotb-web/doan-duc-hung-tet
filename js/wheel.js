import { WHEEL_PRIZES } from "./config.js";
import { rollLixiOnline } from "./supabase-client.js";

const TOTAL_WEIGHT = WHEEL_PRIZES.reduce((sum, p) => sum + p.weight, 0);
const SLICE_ANGLE = (Math.PI * 2) / WHEEL_PRIZES.length;

export function createLuckyWheel({ ensureAudioCtx, playUiSfx, spawnBurst, getVisitorName, onSpinSaved, canSpin, onSpinComplete }) {
  const wheelCanvas = document.getElementById("lucky-wheel-canvas");
  const wctx = wheelCanvas.getContext("2d");
  const spinBtn = document.getElementById("btn-spin-wheel");
  const pointerSvg = document.getElementById("wheel-pointer-svg");
  const wheelResult = document.getElementById("wish-result");

  let wheelAngle = 0;
  let wheelSpinning = false;
  let lastSliceIdx = -1;
  let bulbPhase = 0;

  function drawLuckyWheel(angleRad) {
    const size = wheelCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.42;
    wctx.clearRect(0, 0, size, size);

    const outerGrad = wctx.createLinearGradient(0, 0, size, size);
    outerGrad.addColorStop(0, "#fef9c3");
    outerGrad.addColorStop(0.28, "#d97706");
    outerGrad.addColorStop(0.55, "#fde68a");
    outerGrad.addColorStop(0.82, "#92400e");
    outerGrad.addColorStop(1, "#fef08a");
    wctx.beginPath();
    wctx.arc(cx, cy, r + 32, 0, Math.PI * 2);
    wctx.fillStyle = outerGrad;
    wctx.fill();

    wctx.beginPath();
    wctx.arc(cx, cy, r + 24, 0, Math.PI * 2);
    wctx.fillStyle = "#350509";
    wctx.fill();

    wctx.beginPath();
    wctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    wctx.strokeStyle = "rgba(253, 224, 71, 0.78)";
    wctx.lineWidth = 3;
    wctx.stroke();

    WHEEL_PRIZES.forEach((p, i) => {
      const a0 = angleRad + i * SLICE_ANGLE;
      const a1 = a0 + SLICE_ANGLE;
      const mid = a0 + SLICE_ANGLE / 2;
      const gx = cx + Math.cos(mid) * r * 0.65;
      const gy = cy + Math.sin(mid) * r * 0.65;
      const segGrad = wctx.createRadialGradient(cx, cy, r * 0.14, gx, gy, r * 0.92);
      segGrad.addColorStop(0, p.c2);
      segGrad.addColorStop(0.58, p.c1);
      segGrad.addColorStop(1, p.c2);

      wctx.beginPath();
      wctx.moveTo(cx, cy);
      wctx.arc(cx, cy, r, a0, a1);
      wctx.closePath();
      wctx.fillStyle = segGrad;
      wctx.fill();

      wctx.lineWidth = 3;
      wctx.strokeStyle = "rgba(254, 240, 138, 0.72)";
      wctx.stroke();

      const dx = cx + Math.cos(mid) * (r - 22);
      const dy = cy + Math.sin(mid) * (r - 22);
      wctx.save();
      wctx.translate(dx, dy);
      wctx.rotate(mid + Math.PI / 4);
      wctx.fillStyle = "rgba(254, 240, 138, 0.85)";
      wctx.fillRect(-5, -5, 10, 10);
      wctx.restore();

      wctx.save();
      wctx.translate(cx, cy);
      wctx.rotate(mid);
      wctx.textAlign = "right";
      wctx.textBaseline = "middle";
      wctx.shadowColor = "rgba(0,0,0,0.6)";
      wctx.shadowBlur = 10;
      wctx.fillStyle = p.text;
      wctx.font = p.label === "100k"
        ? "700 46px 'Cormorant Garamond', Georgia, serif"
        : "700 54px 'Cormorant Garamond', Georgia, serif";
      wctx.fillText(p.label, r - 48, -10);
      wctx.font = "600 18px 'Be Vietnam Pro', sans-serif";
      wctx.fillStyle = "rgba(254, 243, 199, 0.84)";
      wctx.fillText(p.sub, r - 48, 22);
      wctx.restore();
    });

    const sheen = wctx.createLinearGradient(cx, cy - r, cx, cy + r);
    sheen.addColorStop(0, "rgba(255,255,255,0.16)");
    sheen.addColorStop(0.45, "rgba(255,255,255,0.03)");
    sheen.addColorStop(1, "rgba(0,0,0,0.18)");
    wctx.beginPath();
    wctx.arc(cx, cy, r, 0, Math.PI * 2);
    wctx.fillStyle = sheen;
    wctx.fill();

    const bulbCount = 16;
    for (let i = 0; i < bulbCount; i++) {
      const ba = (i * Math.PI * 2) / bulbCount;
      const bx = cx + Math.cos(ba) * (r + 14.5);
      const by = cy + Math.sin(ba) * (r + 14.5);
      const lit = (i + bulbPhase) % 2 === 0;
      wctx.beginPath();
      wctx.arc(bx, by, lit ? 5.6 : 4.2, 0, Math.PI * 2);
      wctx.fillStyle = lit ? "#fffbeb" : "#a16207";
      wctx.shadowColor = lit ? "#fde047" : "transparent";
      wctx.shadowBlur = lit ? 14 : 0;
      wctx.fill();
    }
    wctx.shadowBlur = 0;
  }

  function pickLocalWeightedIndex() {
    let roll = Math.random() * TOTAL_WEIGHT;
    for (let i = 0; i < WHEEL_PRIZES.length; i++) {
      roll -= WHEEL_PRIZES[i].weight;
      if (roll <= 0) return i;
    }
    return 0;
  }

  async function spin() {
    if (wheelSpinning) return;
    if (canSpin && !canSpin()) return;
    wheelSpinning = true;
    spinBtn.disabled = true;
    wheelResult.textContent = "Đang quay đón lộc đầu năm...";
    if (ensureAudioCtx) ensureAudioCtx();

    let winIdx = -1;
    let onlineRecord = null;
    try {
      const visitorName = getVisitorName ? getVisitorName() : "Khách xuân";
      onlineRecord = await rollLixiOnline(visitorName);
      if (onlineRecord && typeof onlineRecord.slice_index === "number") {
        winIdx = onlineRecord.slice_index;
      }
    } catch {
      winIdx = pickLocalWeightedIndex();
    }
    if (winIdx < 0 || winIdx >= WHEEL_PRIZES.length) winIdx = pickLocalWeightedIndex();

    const targetSliceCenter = (winIdx + 0.5) * SLICE_ANGLE;
    const desiredMod = (-Math.PI / 2 - targetSliceCenter) % (Math.PI * 2);
    const currentMod = wheelAngle % (Math.PI * 2);
    const deltaMod = (desiredMod - currentMod + Math.PI * 2) % (Math.PI * 2);
    const jitter = (Math.random() - 0.5) * (SLICE_ANGLE * 0.42);
    const totalDelta = Math.PI * 2 * (5 + Math.floor(Math.random() * 2)) + deltaMod + jitter;

    const startAngle = wheelAngle;
    const duration = 4200;
    const t0 = performance.now();
    lastSliceIdx = -1;

    function step(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3.4);
      wheelAngle = startAngle + totalDelta * eased;
      if (Math.floor(now / 90) !== bulbPhase) bulbPhase = Math.floor(now / 90);
      drawLuckyWheel(wheelAngle);

      const norm = ((-Math.PI / 2 - wheelAngle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const curSlice = Math.floor(norm / SLICE_ANGLE);
      if (curSlice !== lastSliceIdx) {
        lastSliceIdx = curSlice;
        if (playUiSfx) playUiSfx("tab");
        if (pointerSvg) {
          pointerSvg.classList.add("tick");
          setTimeout(() => pointerSvg.classList.remove("tick"), 75);
        }
      }

      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        wheelSpinning = false;
        spinBtn.disabled = false;
        const prize = WHEEL_PRIZES[winIdx];
        wheelResult.innerHTML = prize.label === "100k"
          ? `Đại lộc! Chúc mừng trúng <span class="text-amber-300 font-bold ml-1">${prize.label}</span>`
          : `Chúc mừng nhận lộc <span class="text-amber-300 font-bold ml-1">${prize.label}</span>`;
        const rect = wheelCanvas.getBoundingClientRect();
        if (playUiSfx) playUiSfx("lixi");
        if (spawnBurst) {
          spawnBurst(rect.left + rect.width / 2, rect.top + rect.height / 2, prize.label === "100k" ? 48 : 28);
        }
        if (onlineRecord && onSpinSaved) onSpinSaved(onlineRecord);
        if (onSpinComplete) onSpinComplete(prize, onlineRecord);
      }
    }

    requestAnimationFrame(step);
  }

  function start() {
    drawLuckyWheel(wheelAngle);
    setInterval(() => {
      if (!wheelSpinning) {
        bulbPhase = (bulbPhase + 1) % 2;
        drawLuckyWheel(wheelAngle);
      }
    }, 680);

    spinBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      spin();
    });
    const stage = document.getElementById("wheel-stage");
    stage.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });
    stage.addEventListener("mousedown", (e) => e.stopPropagation());
  }

  return { start };
}
