import { fetchGameScores, submitGameScore } from "./supabase-client.js";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createLixiGame({ playUiSfx, getPlayerName, onSaveName, showToast }) {
  const modal = document.getElementById("game-modal");
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  const scoreEl = document.getElementById("game-score");
  const timeEl = document.getElementById("game-time");
  const startBtn = document.getElementById("btn-start-game");
  const nameInput = document.getElementById("game-player-name");
  const lbEl = document.getElementById("game-leaderboard");

  let running = false;
  let score = 0;
  let timeLeft = 15;
  let rafId = null;
  let timerId = null;
  let items = [];
  let spawnTick = 0;
  let scores = [];

  function renderLeaderboard() {
    if (!lbEl) return;
    if (!scores.length) {
      lbEl.innerHTML = `<p class="text-[11px] text-amber-100/55 text-center py-2">Chưa có điểm nào — chơi ngay để lên Top 1!</p>`;
      return;
    }
    lbEl.innerHTML = scores.slice(0, 8).map((s, idx) => `
      <div class="spin-row" style="padding:5px 9px;font-size:11px;">
        <span class="truncate text-amber-100"><b>#${idx + 1}</b> ${escapeHtml(s.player_name)}</span>
        <span class="prize-chip ${idx === 0 ? "jackpot" : ""}">${Number(s.score) || 0} đ</span>
      </div>
    `).join("");
  }

  async function loadScores() {
    try {
      scores = await fetchGameScores(15);
      renderLeaderboard();
    } catch {}
  }

  function drawBg() {
    const w = canvas.width;
    const h = canvas.height;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#3b070c");
    g.addColorStop(1, "#1e0306");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle hint text if idle
    if (!running) {
      ctx.fillStyle = "rgba(254, 240, 138, 0.78)";
      ctx.font = "600 16px 'Be Vietnam Pro', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(score > 0 ? `Hoàn thành! Điểm của bạn: ${score}` : "Chạm lì xì đỏ/vàng (+1/+3) · Né pháo đen (-2)", w / 2, h / 2);
    }
  }

  function drawItem(it) {
    ctx.save();
    ctx.translate(it.x, it.y);
    ctx.rotate(it.rot);
    if (it.kind === "bad") {
      // Firecracker / bomb
      ctx.fillStyle = "#1f2937";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, it.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(0, -it.r - 2, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const gold = it.kind === "gold";
      ctx.fillStyle = gold ? "#f59e0b" : "#dc2626";
      ctx.strokeStyle = gold ? "#fef9c3" : "#fde047";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-16, -22, 32, 44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = gold ? "#450a0a" : "#fde047";
      ctx.font = "700 14px 'Cormorant Garamond', Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(gold ? "+3" : "福", 0, 2);
    }
    ctx.restore();
  }

  function spawnItem() {
    const roll = Math.random();
    const kind = roll < 0.2 ? "bad" : roll < 0.42 ? "gold" : "red";
    items.push({
      x: 28 + Math.random() * (canvas.width - 56),
      y: -28,
      vy: 2.2 + Math.random() * 2.2 + (15 - timeLeft) * 0.14,
      r: 18,
      rot: (Math.random() - 0.5) * 0.4,
      kind,
    });
  }

  function loop() {
    if (!running) return;
    rafId = requestAnimationFrame(loop);
    drawBg();
    spawnTick++;
    if (spawnTick % 24 === 0) spawnItem();
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.y += it.vy;
      drawItem(it);
      if (it.y > canvas.height + 36) items.splice(i, 1);
    }
  }

  async function finishGame() {
    running = false;
    cancelAnimationFrame(rafId);
    clearInterval(timerId);
    items = [];
    drawBg();
    startBtn.disabled = false;
    startBtn.textContent = "Chơi lại (15s)";
    if (playUiSfx) playUiSfx("lixi");

    const name = (nameInput?.value || (getPlayerName && getPlayerName()) || "Khách xuân").trim() || "Khách xuân";
    if (onSaveName && name !== "Khách xuân") onSaveName(name);
    if (score > 0) {
      try {
        await submitGameScore(name, score);
        await loadScores();
        if (showToast) showToast(`Đã lưu ${score} điểm lên Bảng xếp hạng!`);
      } catch {}
    }
  }

  function startGame() {
    if (running) return;
    running = true;
    score = 0;
    timeLeft = 15;
    items = [];
    spawnTick = 0;
    scoreEl.textContent = "0";
    timeEl.textContent = "15s";
    startBtn.disabled = true;
    startBtn.textContent = "Đang chơi...";
    spawnItem();
    loop();
    timerId = setInterval(() => {
      timeLeft--;
      timeEl.textContent = `${Math.max(0, timeLeft)}s`;
      if (timeLeft <= 0) finishGame();
    }, 1000);
  }

  function handlePointer(e) {
    if (!running) return;
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * sx;
    const py = (e.clientY - rect.top) * sy;

    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      const hitDist = Math.hypot(px - it.x, py - it.y);
      if (hitDist <= 34) {
        if (it.kind === "bad") {
          score = Math.max(0, score - 2);
          if (playUiSfx) playUiSfx("boom");
        } else if (it.kind === "gold") {
          score += 3;
          if (playUiSfx) playUiSfx("lixi");
        } else {
          score += 1;
          if (playUiSfx) playUiSfx("tab");
        }
        scoreEl.textContent = String(score);
        items.splice(i, 1);
        break;
      }
    }
  }

  function bind() {
    if (!modal || !canvas) return;
    const openBtn = document.getElementById("btn-open-game");
    if (openBtn) {
      openBtn.addEventListener("click", () => {
        if (nameInput && !nameInput.value && getPlayerName) nameInput.value = getPlayerName();
        drawBg();
        loadScores();
        modal.classList.remove("hidden");
      });
    }
    startBtn.addEventListener("click", startGame);
    canvas.addEventListener("pointerdown", handlePointer);
  }

  return { bind, loadScores };
}
