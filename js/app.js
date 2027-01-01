import {
  DEFAULT_AVATAR_URL,
  DEFAULT_BG_URL,
  DEFAULT_PROFILE,
  DEFAULT_MEMORIES,
  TET_2027_ISO,
  FORTUNES,
} from "./config.js";
import {
  supabase,
  isAdminUser,
  fetchProfile,
  updateProfile,
  fetchMemories,
  createMemory,
  updateMemory,
  deleteMemory,
  fetchWishes,
  submitWish,
  likeWish,
  togglePinWish,
  deleteWish,
  fetchRecentSpins,
  clearAllSpins,
  deleteSpin,
  fetchGameScores,
  clearAllGameScores,
  deleteGameScore,
  fetchTracks,
  createTrack,
  updateTrack,
  deleteTrack,
  incrementVisit,
  changeAdminPassword,
  uploadMediaFile,
  subscribeRealtime,
} from "./supabase-client.js";
import { createEffectsEngine } from "./effects.js";
import { createAudioEngine, BUILTIN_TRACK } from "./audio.js";
import { createLuckyWheel } from "./wheel.js";
import { createLixiGame } from "./game.js";

const VISITOR_NAME_KEY = "tet_visitor_name_v1";
const LIKED_WISHES_KEY = "tet_liked_wishes_v1";
const SPIN_DAY_KEY = "tet_last_spin_day_v1";
const VISIT_SESSION_KEY = "tet_visit_counted_v1";
const MOOD_KEY = "tet_ambient_mood_v1";

const BAD_WORDS = ["dm", "dmm", "đm", "đmm", "vl", "vcl", "đéo", "cc", "clm", "địt", "lồn", "buồi", "cặc", "ngu"];
function containsProfanity(text) {
  const tokens = String(text || "")
    .toLowerCase()
    .replace(/[.,!?;:"'()\[\]{}\-_/+*#@]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return tokens.some((tok) => BAD_WORDS.includes(tok));
}

function sortWishesList() {
  wishes.sort((a, b) => {
    const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
    if (pinDiff !== 0) return pinDiff;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

let moodMode = "auto"; // auto | eve | day
try { moodMode = localStorage.getItem(MOOD_KEY) || "auto"; } catch {}

function applyAmbientMood() {
  document.body.classList.remove("mood-day", "mood-eve");
  const hr = new Date().getHours();
  if (moodMode === "eve") {
    document.body.classList.add("mood-eve");
  } else if (moodMode === "day") {
    document.body.classList.add("mood-day");
  } else {
    if (hr >= 6 && hr < 17) document.body.classList.add("mood-day");
    else if (hr >= 20 || hr < 5) document.body.classList.add("mood-eve");
  }
  const btn = document.getElementById("btn-mood");
  if (btn) btn.classList.toggle("active", moodMode === "eve");
}

let profile = { ...DEFAULT_PROFILE };
let memories = [...DEFAULT_MEMORIES];
let wishes = [];
let recentSpins = [];
let gameScores = [];
let tracks = [];
let currentTab = 0;
let clockOpen = false;
let currentUser = null;
let currentFortune = FORTUNES[0];
let cardTheme = "imperial";
let tetCelebrated = false;
let draftAvatarUrl = "";
let draftAvatarFile = null;
let draftBgFile = null;
let draftNewAudioFile = null;
let draftQrFile = null;
let draftQrUrl = "";

let likedWishIds = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(LIKED_WISHES_KEY) || "[]");
  if (Array.isArray(saved)) likedWishIds = new Set(saved.map(Number));
} catch {}

function saveLikedIds() {
  try { localStorage.setItem(LIKED_WISHES_KEY, JSON.stringify([...likedWishIds].slice(-200))); } catch {}
}

function getSavedVisitorName() {
  try { return (localStorage.getItem(VISITOR_NAME_KEY) || "").trim(); } catch { return ""; }
}

function saveVisitorName(name) {
  try { localStorage.setItem(VISITOR_NAME_KEY, (name || "").trim().slice(0, 40)); } catch {}
}

function safeUrl(u) {
  if (!u) return "#";
  const s = String(u).trim();
  if (/^(https?:\/\/|assets\/|\/)/i.test(s)) return s;
  return "https://" + s;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRelativeTime(iso) {
  if (!iso) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return "vừa xong";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function pad2(n) { return String(n).padStart(2, "0"); }

function showToast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ==================== RENDERING ==================== */
function applyProfile() {
  document.getElementById("ui-name").textContent = profile.name || DEFAULT_PROFILE.name;
  const splashName = document.getElementById("splash-name");
  if (splashName) splashName.textContent = profile.name || DEFAULT_PROFILE.name;
  const splashYear = document.getElementById("splash-year");
  if (splashYear) splashYear.textContent = profile.year_label || DEFAULT_PROFILE.year_label;
  document.getElementById("ui-handle").textContent = profile.handle || DEFAULT_PROFILE.handle;
  document.getElementById("ui-bio").textContent = profile.bio || DEFAULT_PROFILE.bio;
  document.getElementById("ui-year-label").textContent = profile.year_label || DEFAULT_PROFILE.year_label;
  document.getElementById("ui-tagline").textContent = `“${profile.tagline || DEFAULT_PROFILE.tagline}”`;
  document.getElementById("ui-tag-location").innerHTML = `<i class="dot"></i>${escapeHtml(profile.location_tag || DEFAULT_PROFILE.location_tag)}`;
  document.getElementById("ui-tag-mood").innerHTML = `<i class="dot" style="background:#fda4af;"></i>${escapeHtml(profile.mood_tag || DEFAULT_PROFILE.mood_tag)}`;
  document.getElementById("ui-email-text").textContent = profile.email || profile.handle || DEFAULT_PROFILE.email;

  document.getElementById("link-fb").href = safeUrl(profile.fb_url || DEFAULT_PROFILE.fb_url);
  document.getElementById("link-yt").href = safeUrl(profile.yt_url || DEFAULT_PROFILE.yt_url);
  document.getElementById("link-ig").href = safeUrl(profile.tiktok_url || DEFAULT_PROFILE.tiktok_url);

  const avtSrc = profile.avatar_url || DEFAULT_AVATAR_URL;
  const uiAvt = document.getElementById("ui-avatar");
  if (uiAvt) uiAvt.src = avtSrc;
  const pvAvt = document.getElementById("f-avt-preview");
  if (pvAvt && !draftAvatarFile) pvAvt.src = avtSrc;

  const bgSrc = profile.bg_url || DEFAULT_BG_URL;
  const photoBg = document.getElementById("photo-bg");
  if (photoBg) photoBg.style.backgroundImage = `url('${bgSrc.replace(/'/g, "%27")}')`;

  const dim = typeof profile.bg_dim === "number" ? profile.bg_dim : 54;
  const blur = typeof profile.bg_blur === "number" ? profile.bg_blur : 1;
  document.documentElement.style.setProperty("--bg-dim", (dim / 100).toFixed(2));
  document.documentElement.style.setProperty("--bg-blur", `${blur}px`);

  audio.setVisualizerStyle(profile.visualizer_style || "bars");
  audio.setPlaylist(tracks, { defaultTrack: profile.default_track || "nammobinhan" });

  // QR button visibility
  const qrBtn = document.getElementById("btn-open-qr");
  const hasQr = Boolean(profile.qr_url);
  if (qrBtn) qrBtn.classList.toggle("hidden", !hasQr);
  const qrImg = document.getElementById("ui-qr-img");
  if (qrImg) qrImg.src = profile.qr_url || "";
  const qrNote = document.getElementById("ui-qr-note");
  if (qrNote) qrNote.textContent = profile.qr_note || "";

  renderStats();
  updateClock();
  syncBrowserTitle();
}

function renderStats() {
  const visitEl = document.getElementById("stat-visits");
  if (visitEl) {
    const count = Number(profile.visit_count) || 0;
    visitEl.textContent = `👁 ${count.toLocaleString("vi-VN")} lượt ghé`;
  }
  const jpEl = document.getElementById("stat-jackpot");
  if (jpEl) {
    const winner = recentSpins.find((s) => s.prize_label === "100k");
    jpEl.textContent = winner
      ? `🏆 Đại lộc 100k: ${winner.visitor_name}`
      : "🏆 Chưa ai trúng 100k";
  }
}

function updateCountdown() {
  const el = document.getElementById("cd-text");
  if (!el) return;
  const target = new Date(TET_2027_ISO).getTime();
  const diff = target - Date.now();
  if (diff <= 0) {
    el.textContent = "Chúc Mừng Năm Mới Đinh Mùi 2027!";
    if (!tetCelebrated) {
      tetCelebrated = true;
      effects.launchRocket(window.innerWidth * 0.2, window.innerHeight * 0.2);
      effects.launchRocket(window.innerWidth * 0.5, window.innerHeight * 0.14);
      effects.launchRocket(window.innerWidth * 0.8, window.innerHeight * 0.2);
    }
    return;
  }
  const days = Math.floor(diff / 86400000);
  const hrs = Math.floor((diff % 86400000) / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  el.textContent = `Tết Đinh Mùi còn ${days} ngày · ${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}`;
}

function renderFortune(f) {
  currentFortune = f;
  document.getElementById("fortune-badge").textContent = `${f.grade} · Quẻ ${f.number}`;
  document.getElementById("fortune-topic").textContent = f.topic;
  document.getElementById("fortune-verse").textContent = f.verse;
  document.getElementById("fortune-advice").textContent = f.advice;
}

function drawRandomFortune() {
  const next = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];
  renderFortune(next);
  audio.ensureAudioCtx();
  audio.playUiSfx("lixi");
  effects.spawnBurst(window.innerWidth * 0.5, window.innerHeight * 0.35, 32);
}

function downloadFortuneCard() {
  const visitor = (document.getElementById("fortune-visitor-name").value || getSavedVisitorName() || "Bạn hiền").trim();
  if (visitor && visitor !== "Bạn hiền") saveVisitorName(visitor);

  const cv = document.createElement("canvas");
  cv.width = 900;
  cv.height = 1200;
  const cx = cv.getContext("2d");

  const bg = cx.createLinearGradient(0, 0, 0, 1200);
  bg.addColorStop(0, "#7f1d1d");
  bg.addColorStop(0.5, "#4c0519");
  bg.addColorStop(1, "#2a0409");
  cx.fillStyle = bg;
  cx.fillRect(0, 0, 900, 1200);

  cx.strokeStyle = "rgba(253, 224, 71, 0.78)";
  cx.lineWidth = 6;
  cx.strokeRect(36, 36, 828, 1128);
  cx.strokeStyle = "rgba(253, 224, 71, 0.28)";
  cx.lineWidth = 2;
  cx.strokeRect(52, 52, 796, 1096);

  cx.textAlign = "center";
  cx.fillStyle = "#fde68a";
  cx.font = "600 26px 'Be Vietnam Pro', sans-serif";
  cx.fillText("XUÂN ĐINH MÙI · 2027", 450, 145);

  cx.fillStyle = "#fffbeb";
  cx.font = "700 48px 'Cormorant Garamond', Georgia, serif";
  cx.fillText(`${currentFortune.grade} · Quẻ ${currentFortune.number}`, 450, 235);

  cx.fillStyle = "#fcd34d";
  cx.font = "600 26px 'Be Vietnam Pro', sans-serif";
  cx.fillText(`Chủ đề: ${currentFortune.topic}`, 450, 295);

  cx.fillStyle = "rgba(253, 224, 71, 0.45)";
  cx.fillRect(290, 340, 320, 2);

  cx.fillStyle = "#fef3c7";
  cx.font = "700 44px 'Cormorant Garamond', Georgia, serif";
  const verseLines = currentFortune.verse.split("\n");
  verseLines.forEach((line, i) => cx.fillText(line, 450, 460 + i * 74));

  cx.fillStyle = "rgba(255, 250, 240, 0.88)";
  cx.font = "400 26px 'Be Vietnam Pro', sans-serif";
  const words = currentFortune.advice.split(" ");
  let line = "";
  let y = 680;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (cx.measureText(test).width > 680) {
      cx.fillText(line, 450, y);
      line = w;
      y += 42;
    } else {
      line = test;
    }
  }
  if (line) cx.fillText(line, 450, y);

  cx.fillStyle = "rgba(253, 224, 71, 0.45)";
  cx.fillRect(290, 920, 320, 2);

  cx.fillStyle = "#fde68a";
  cx.font = "600 28px 'Be Vietnam Pro', sans-serif";
  cx.fillText(`Dành tặng: ${visitor}`, 450, 995);

  cx.fillStyle = "rgba(255, 250, 240, 0.6)";
  cx.font = "500 20px 'IBM Plex Mono', monospace";
  cx.fillText("fuhotb-web.github.io/doan-duc-hung-tet", 450, 1085);

  const link = document.createElement("a");
  link.download = `que-tet-2027-${currentFortune.number}.png`;
  link.href = cv.toDataURL("image/png");
  link.click();
  showToast("Đã tải ảnh thiệp quẻ đầu năm!");
}

function renderBranchWishes() {
  const wrap = document.getElementById("branch-wishes");
  if (!wrap) return;
  const top = wishes.slice(0, 4);
  const spots = [
    { top: "54px", left: "16%" },
    { top: "78px", left: "26%" },
    { top: "54px", right: "16%" },
    { top: "78px", right: "26%" },
  ];
  wrap.innerHTML = top.map((w, i) => {
    const pos = spots[i];
    const style = pos.left
      ? `top:${pos.top};left:${pos.left};animation-delay:${(-i * 0.7).toFixed(1)}s;`
      : `top:${pos.top};right:${pos.right};animation-delay:${(-i * 0.7).toFixed(1)}s;`;
    return `<button type="button" class="branch-envelope" style="${style}" data-env-wish="${Number(w.id)}" title="Lời chúc từ ${escapeHtml(w.sender_name)}">福</button>`;
  }).join("");
}

function downloadCustomGreetingCard() {
  const toName = (document.getElementById("card-to-name").value || "Bạn hiền").trim();
  const fromName = (document.getElementById("card-from-name").value || profile.name || "ĐOÀN ĐỨC HÙNG").trim();
  const msg = (document.getElementById("card-message").value || "Chúc năm mới Đinh Mùi 2027 An Khang Thịnh Vượng!").trim();
  if (fromName && fromName !== profile.name) saveVisitorName(fromName);

  const palettes = {
    imperial: { c1: "#7f1d1d", c2: "#450a0a", line: "rgba(253,224,71,0.8)", title: "#fef08a", body: "#fffaf0", sub: "#fcd34d" },
    blossom:  { c1: "#831843", c2: "#4a044e", line: "rgba(251,207,232,0.8)", title: "#fbcfe8", body: "#fff1f2", sub: "#fde68a" },
    minimal:  { c1: "#1c1917", c2: "#0c0a09", line: "rgba(245,158,11,0.75)", title: "#fde68a", body: "#fafaf9", sub: "#d6d3d1" },
  };
  const pal = palettes[cardTheme] || palettes.imperial;

  const cv = document.createElement("canvas");
  cv.width = 960;
  cv.height = 1200;
  const cx = cv.getContext("2d");
  const grad = cx.createLinearGradient(0, 0, 0, 1200);
  grad.addColorStop(0, pal.c1);
  grad.addColorStop(1, pal.c2);
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 960, 1200);

  cx.strokeStyle = pal.line;
  cx.lineWidth = 6;
  cx.strokeRect(42, 42, 876, 1116);
  cx.lineWidth = 2;
  cx.strokeRect(58, 58, 844, 1084);

  cx.textAlign = "center";
  cx.fillStyle = pal.sub;
  cx.font = "600 28px 'Be Vietnam Pro', sans-serif";
  cx.fillText("XUÂN ĐINH MÙI · 2027", 480, 170);

  cx.fillStyle = pal.title;
  cx.font = "700 62px 'Cormorant Garamond', Georgia, serif";
  cx.fillText("CHÚC MỪNG NĂM MỚI", 480, 280);

  cx.fillStyle = pal.line;
  cx.fillRect(310, 330, 340, 2);

  cx.fillStyle = pal.sub;
  cx.font = "600 30px 'Be Vietnam Pro', sans-serif";
  cx.fillText(`Thân gửi: ${toName}`, 480, 420);

  cx.fillStyle = pal.body;
  cx.font = "600 38px 'Cormorant Garamond', Georgia, serif";
  const words = msg.split(" ");
  let line = "";
  let y = 560;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (cx.measureText(test).width > 720) {
      cx.fillText(line, 480, y);
      line = w;
      y += 58;
    } else line = test;
  }
  if (line) cx.fillText(line, 480, y);

  cx.fillStyle = pal.line;
  cx.fillRect(310, 900, 340, 2);

  cx.fillStyle = pal.title;
  cx.font = "600 30px 'Be Vietnam Pro', sans-serif";
  cx.fillText(`Người chúc: ${fromName}`, 480, 980);

  cx.fillStyle = "rgba(255,250,240,0.58)";
  cx.font = "500 20px 'IBM Plex Mono', monospace";
  cx.fillText("fuhotb-web.github.io/doan-duc-hung-tet", 480, 1085);

  const a = document.createElement("a");
  a.download = "thiep-chuc-tet-2027.png";
  a.href = cv.toDataURL("image/png");
  a.click();
  showToast("Đã tải ảnh thiệp chúc Tết PNG!");
}

const lixiGame = createLixiGame({
  playUiSfx: (kind) => audio.playUiSfx(kind),
  getPlayerName: () => getSavedVisitorName(),
  onSaveName: (name) => saveVisitorName(name),
  showToast,
});

function renderAdminMemories() {
  const wrap = document.getElementById("admin-memories-list");
  if (!wrap) return;
  wrap.innerHTML = memories.map((m) => `
    <div class="admin-mem-card" data-mem-id="${Number(m.id)}">
      <div class="flex gap-1.5">
        <input type="text" class="tet-input mem-badge" style="width:52px;padding:4px 6px;font-size:11px;" maxlength="8" value="${escapeHtml(m.badge)}" placeholder="01" />
        <select class="tet-input mem-theme" style="width:82px;padding:4px 6px;font-size:11px;">
          <option value="amber" ${m.badge_theme === "amber" ? "selected" : ""} style="color:#1f0407;">Vàng</option>
          <option value="rose" ${m.badge_theme === "rose" ? "selected" : ""} style="color:#1f0407;">Hồng</option>
          <option value="red" ${m.badge_theme === "red" ? "selected" : ""} style="color:#1f0407;">Đỏ</option>
        </select>
        <input type="text" class="tet-input mem-title flex-1" style="padding:4px 7px;font-size:11px;" maxlength="60" value="${escapeHtml(m.title)}" placeholder="Tiêu đề..." />
      </div>
      <input type="text" class="tet-input mem-desc" style="padding:4px 7px;font-size:11px;" maxlength="200" value="${escapeHtml(m.description)}" placeholder="Mô tả..." />
      <div class="flex justify-end gap-1.5">
        <button type="button" class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-300/90 text-[#3b070c]" data-save-mem="${Number(m.id)}">Lưu mốc</button>
        <button type="button" class="px-2 py-0.5 rounded text-[10px] font-semibold text-rose-200 border border-rose-300/35" data-del-mem="${Number(m.id)}">Xóa</button>
      </div>
    </div>
  `).join("");
}

function renderMemories() {
  const list = document.getElementById("story-list");
  if (!list) return;
  const themeClass = {
    amber: "bg-amber-400/18 text-amber-200 border-amber-300/30",
    rose: "bg-rose-400/18 text-rose-200 border-rose-300/30",
    red: "bg-red-500/25 text-amber-100 border-amber-300/30",
  };
  list.innerHTML = memories.map((m) => `
    <div class="story-item">
      <span class="story-node"></span>
      <div class="flex items-center justify-between gap-2">
        <span class="text-[12.5px] font-bold text-amber-100">${escapeHtml(m.title)}</span>
        <span class="text-[9.5px] font-mono-clean px-2 py-0.5 rounded-full border ${themeClass[m.badge_theme] || themeClass.amber}">${escapeHtml(m.badge)}</span>
      </div>
      <p class="text-[11px] text-[#fffaf0]/78 mt-1 leading-snug">${escapeHtml(m.description)}</p>
    </div>
  `).join("");
}

function updateWishCount() {
  const badge = document.getElementById("wish-count-badge");
  if (badge) badge.textContent = String(wishes.length);
}

function renderWishes() {
  updateWishCount();
  renderBranchWishes();
  const container = document.getElementById("wish-list");
  if (!container) return;
  if (!wishes.length) {
    container.innerHTML = `<p class="text-center text-xs text-amber-100/60 py-6">Chưa có lời chúc nào. Hãy là người đầu tiên gửi lời chúc đầu năm nhé!</p>`;
    return;
  }
  const admin = isAdminUser(currentUser);
  sortWishesList();
  container.innerHTML = wishes.map((w) => {
    const liked = likedWishIds.has(Number(w.id));
    const pinned = Boolean(w.is_pinned);
    return `
      <div class="wish-item ${pinned ? "is-pinned" : ""}" data-wish-id="${Number(w.id)}">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            ${pinned ? `<span class="pin-badge">📌 Ghim</span>` : ""}
            <span class="text-xs font-bold text-amber-200">${escapeHtml(w.sender_name)}</span>
            <span class="text-[10px] text-amber-100/45 ml-1.5">${escapeHtml(formatRelativeTime(w.created_at))}</span>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" class="wish-like-btn ${liked ? "liked" : ""}" data-like-id="${Number(w.id)}" title="Thả tim lời chúc">
              <span>${liked ? "♥" : "♡"}</span>
              <span class="like-num">${Number(w.likes) || 0}</span>
            </button>
            ${admin ? `<button type="button" class="px-1.5 py-0.5 rounded text-[10px] text-amber-200/90 hover:bg-amber-400/20" data-pin-wish="${Number(w.id)}" data-pinned="${pinned ? "1" : "0"}">${pinned ? "Bỏ ghim" : "Ghim"}</button>` : ""}
            ${admin ? `<button type="button" class="px-1.5 py-0.5 rounded text-[10px] text-rose-300/80 hover:bg-rose-500/20" data-del-wish="${Number(w.id)}" title="Xóa lời chúc">Xóa</button>` : ""}
          </div>
        </div>
        <p class="text-[12.5px] leading-relaxed text-[#fffaf0]/90 mt-1 break-words">${escapeHtml(w.message)}</p>
      </div>
    `;
  }).join("");
}

function renderSpins() {
  const list = document.getElementById("spin-history-list");
  if (!list) return;
  if (!recentSpins.length) {
    list.innerHTML = `<p class="text-center text-xs text-amber-100/60 py-6">Chưa có lượt quay nào. Hãy thử vận may đầu năm!</p>`;
    return;
  }
  list.innerHTML = recentSpins.map((s) => `
    <div class="spin-row">
      <div class="min-w-0">
        <span class="font-semibold text-amber-100 truncate block">${escapeHtml(s.visitor_name)}</span>
        <span class="text-[10px] text-amber-100/50">${escapeHtml(formatRelativeTime(s.created_at))}</span>
      </div>
      <span class="prize-chip ${s.prize_label === "100k" ? "jackpot" : ""}">${escapeHtml(s.prize_label)}</span>
    </div>
  `).join("");
  renderStats();
}

function setOnlineIndicator(online) {
  const dot = document.getElementById("online-dot");
  if (dot) {
    dot.classList.toggle("connected", online);
    dot.title = online ? "Đã kết nối dữ liệu trực tuyến Supabase" : "Đang chạy chế độ ngoại tuyến";
  }
}

/* ==================== CLOCK ==================== */
function updateClock() {
  const now = new Date();
  const hh = pad2(now.getHours());
  const mm = pad2(now.getMinutes());
  const shortYear = (profile.year_label || "XUÂN ĐINH MÙI · 2027").replace(/\s*·\s*\d+/, "");
  document.getElementById("live-clock").textContent = `${hh}:${mm} · ${shortYear}`;
}

function updateFullscreenClock() {
  const now = new Date();
  document.getElementById("fs-hh").textContent = pad2(now.getHours());
  document.getElementById("fs-mm").textContent = pad2(now.getMinutes());
  document.getElementById("fs-ss").textContent = pad2(now.getSeconds());
}

function syncBrowserTitle() {
  const now = new Date();
  const t = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  const label = profile.name || DEFAULT_PROFILE.name;
  document.title = clockOpen ? `${t} · ${label}` : `${t} · ${label} — Xuân Đinh Mùi 2027`;
}

function openClock() {
  clockOpen = true;
  updateFullscreenClock();
  document.body.classList.add("clock-open");
  document.getElementById("clock-overlay").classList.add("is-open");
  syncBrowserTitle();
}

function closeClock() {
  clockOpen = false;
  document.body.classList.remove("clock-open");
  document.getElementById("clock-overlay").classList.remove("is-open");
  syncBrowserTitle();
}

/* ==================== MODALS & ADMIN AUTH ==================== */
function closeAllModals() {
  document.querySelectorAll(".modal-backdrop").forEach((el) => el.classList.add("hidden"));
  const mixer = document.getElementById("mixer-popover");
  if (mixer) mixer.classList.remove("is-open");
}

function renderAdminTracks() {
  const wrap = document.getElementById("admin-tracks-list");
  if (!wrap) return;
  const activeDef = profile.default_track || "nammobinhan";
  const isBuiltinDef = activeDef === "nammobinhan";
  let html = `
    <div class="admin-track-row ${isBuiltinDef ? "is-default" : ""}">
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <span class="text-xs font-bold text-amber-100">${escapeHtml(BUILTIN_TRACK.name)}</span>
          <span class="text-[9.5px] text-amber-200/70 ml-1">• Mặc định hệ thống</span>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" class="px-2 py-0.5 rounded text-[10px] font-semibold border border-amber-300/35 text-amber-100" data-play-track="nammobinhan">Phát</button>
          <button type="button" class="px-2 py-0.5 rounded text-[10px] font-bold ${isBuiltinDef ? "bg-amber-300 text-[#3b070c]" : "border border-amber-300/45 text-amber-200"}" data-default-track="nammobinhan">${isBuiltinDef ? "Đang mặc định" : "Đặt mặc định"}</button>
        </div>
      </div>
    </div>
  `;

  if (!tracks.length) {
    html += `<p class="text-[11px] text-amber-100/55 text-center py-2">Chưa có bài nhạc nào do bạn thêm. Hãy dán link hoặc tải file ở trên!</p>`;
  } else {
    html += tracks.map((t) => {
      const key = `track:${t.id}`;
      const isDef = activeDef === key;
      return `
        <div class="admin-track-row ${isDef ? "is-default" : ""}" data-track-id="${Number(t.id)}">
          <div class="flex items-center gap-1.5">
            <input type="text" class="tet-input trk-title flex-1" style="padding:4px 7px;font-size:11px;" maxlength="80" value="${escapeHtml(t.title)}" />
            <button type="button" class="px-2 py-1 rounded text-[10px] font-bold bg-amber-300/90 text-[#3b070c]" data-rename-track="${Number(t.id)}">Lưu tên</button>
          </div>
          <p class="text-[9.5px] text-amber-100/50 truncate">${escapeHtml(t.url)}</p>
          <div class="flex items-center justify-end gap-1">
            <button type="button" class="px-2 py-0.5 rounded text-[10px] font-semibold border border-amber-300/35 text-amber-100" data-play-track="${escapeHtml(key)}">Phát</button>
            <button type="button" class="px-2 py-0.5 rounded text-[10px] font-bold ${isDef ? "bg-amber-300 text-[#3b070c]" : "border border-amber-300/45 text-amber-200"}" data-default-track="${escapeHtml(key)}">${isDef ? "Đang mặc định" : "Đặt mặc định"}</button>
            <button type="button" class="px-2 py-0.5 rounded text-[10px] font-semibold text-rose-200 border border-rose-300/35 hover:bg-rose-500/20" data-del-track="${Number(t.id)}">Xóa</button>
          </div>
        </div>
      `;
    }).join("");
  }
  wrap.innerHTML = html;
}

function renderAdminContentLists() {
  const vEl = document.getElementById("adm-stat-visits");
  const wEl = document.getElementById("adm-stat-wishes");
  const sEl = document.getElementById("adm-stat-spins");
  if (vEl) vEl.textContent = (Number(profile.visit_count) || 0).toLocaleString("vi-VN");
  if (wEl) wEl.textContent = String(wishes.length);
  if (sEl) sEl.textContent = String(recentSpins.length);

  const wWrap = document.getElementById("admin-wishes-list");
  if (wWrap) {
    if (!wishes.length) {
      wWrap.innerHTML = `<p class="text-[11px] text-amber-100/55 text-center py-2">Chưa có lời chúc nào.</p>`;
    } else {
      wWrap.innerHTML = wishes.map((w) => `
        <div class="spin-row" style="align-items:flex-start;">
          <div class="min-w-0 flex-1">
            <p class="text-[11px] font-bold text-amber-200">${w.is_pinned ? "📌 " : ""}${escapeHtml(w.sender_name)}</p>
            <p class="text-[10.5px] text-[#fffaf0]/80 break-words">${escapeHtml(w.message)}</p>
          </div>
          <div class="flex flex-col gap-1 shrink-0">
            <button type="button" class="px-1.5 py-0.5 rounded text-[9.5px] border border-amber-300/40 text-amber-200" data-adm-pin="${Number(w.id)}" data-pinned="${w.is_pinned ? "1" : "0"}">${w.is_pinned ? "Bỏ ghim" : "Ghim"}</button>
            <button type="button" class="px-1.5 py-0.5 rounded text-[9.5px] border border-rose-300/35 text-rose-200" data-adm-del-wish="${Number(w.id)}">Xóa</button>
          </div>
        </div>
      `).join("");
    }
  }

  const spWrap = document.getElementById("admin-spins-list");
  if (spWrap) {
    if (!recentSpins.length) {
      spWrap.innerHTML = `<p class="text-[11px] text-amber-100/55 text-center py-2">Chưa có lượt quay nào.</p>`;
    } else {
      spWrap.innerHTML = recentSpins.map((s) => `
        <div class="spin-row" style="padding:5px 9px;font-size:11px;">
          <span class="truncate text-amber-100">${escapeHtml(s.visitor_name)} — <b class="text-amber-300">${escapeHtml(s.prize_label)}</b></span>
          <button type="button" class="px-1.5 py-0.5 rounded text-[9.5px] border border-rose-300/35 text-rose-200 shrink-0" data-adm-del-spin="${Number(s.id)}">Xóa</button>
        </div>
      `).join("");
    }
  }

  const scWrap = document.getElementById("admin-scores-list");
  if (scWrap) {
    if (!gameScores.length) {
      scWrap.innerHTML = `<p class="text-[11px] text-amber-100/55 text-center py-2">Chưa có điểm mini-game.</p>`;
    } else {
      scWrap.innerHTML = gameScores.map((s, idx) => `
        <div class="spin-row" style="padding:5px 9px;font-size:11px;">
          <span class="truncate text-amber-100"><b>#${idx + 1}</b> ${escapeHtml(s.player_name)} — <b class="text-amber-300">${Number(s.score) || 0} đ</b></span>
          <button type="button" class="px-1.5 py-0.5 rounded text-[9.5px] border border-rose-300/35 text-rose-200 shrink-0" data-adm-del-score="${Number(s.id)}">Xóa</button>
        </div>
      `).join("");
    }
  }
}

function populateEditModal() {
  draftAvatarUrl = profile.avatar_url || "";
  draftAvatarFile = null;
  draftBgFile = null;
  draftNewAudioFile = null;
  draftQrFile = null;
  draftQrUrl = profile.qr_url || "";

  document.getElementById("f-name").value = profile.name || DEFAULT_PROFILE.name;
  document.getElementById("f-handle").value = profile.handle || DEFAULT_PROFILE.handle;
  document.getElementById("f-email").value = profile.email || DEFAULT_PROFILE.email;
  document.getElementById("f-year").value = profile.year_label || DEFAULT_PROFILE.year_label;
  document.getElementById("f-tagline").value = profile.tagline || DEFAULT_PROFILE.tagline;
  document.getElementById("f-bio").value = profile.bio || DEFAULT_PROFILE.bio;
  document.getElementById("f-location").value = profile.location_tag || DEFAULT_PROFILE.location_tag;
  document.getElementById("f-mood").value = profile.mood_tag || DEFAULT_PROFILE.mood_tag;
  document.getElementById("f-fb").value = profile.fb_url || DEFAULT_PROFILE.fb_url;
  document.getElementById("f-yt").value = profile.yt_url || DEFAULT_PROFILE.yt_url;
  document.getElementById("f-ig").value = profile.tiktok_url || DEFAULT_PROFILE.tiktok_url;
  document.getElementById("f-avt-preview").src = draftAvatarUrl || DEFAULT_AVATAR_URL;
  document.getElementById("f-avt-url").value = draftAvatarUrl.startsWith("http") ? draftAvatarUrl : "";
  document.getElementById("f-bg-status").textContent = profile.bg_url ? "Ảnh nền tùy chỉnh" : "Ảnh nền gốc";
  document.getElementById("f-bg-dim").value = profile.bg_dim ?? 54;
  document.getElementById("lbl-bg-dim").textContent = `${profile.bg_dim ?? 54}%`;
  document.getElementById("f-bg-blur").value = profile.bg_blur ?? 1;
  document.getElementById("lbl-bg-blur").textContent = `${profile.bg_blur ?? 1}px`;
  document.getElementById("f-visualizer-style").value = profile.visualizer_style || "bars";
  document.getElementById("f-new-audio-status").textContent = "Hỗ trợ MP3, M4A, WAV, OGG tối đa 25 MB";
  document.getElementById("f-qr-url").value = draftQrUrl.startsWith("http") ? draftQrUrl : "";
  document.getElementById("f-qr-note").value = profile.qr_note || "";
  document.getElementById("f-qr-status").textContent = draftQrUrl ? "Đã gắn ảnh QR" : "Chưa gắn mã QR";
  document.getElementById("f-spin-limit").checked = Boolean(profile.spin_limit_daily);
  renderAdminTracks();
  renderAdminMemories();
  renderAdminContentLists();
  document.getElementById("admin-email-badge").textContent = currentUser?.email || "Admin";
}

function openSettings() {
  if (isAdminUser(currentUser)) {
    populateEditModal();
    document.getElementById("edit-modal").classList.remove("hidden");
  } else {
    document.getElementById("auth-error").classList.add("hidden");
    document.getElementById("auth-password").value = "";
    document.getElementById("auth-email").value = currentUser?.email || profile.email || "";
    document.getElementById("auth-modal").classList.remove("hidden");
    setTimeout(() => document.getElementById("auth-password").focus(), 60);
  }
}

/* ==================== CAROUSEL ==================== */
const viewport = document.getElementById("carousel-viewport");
const track = document.getElementById("carousel-track");
const indicator = document.getElementById("tab-indicator");
const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
const panes = Array.from(document.querySelectorAll(".carousel-pane"));
const dots = Array.from(document.querySelectorAll(".pager-dot"));

function setTab(index) {
  currentTab = Math.max(0, Math.min(3, index));
  track.classList.remove("is-dragging");
  track.style.transform = `translate3d(${-currentTab * 25}%, 0, 0)`;
  indicator.style.transform = `translate3d(${currentTab * 100}%, 0, 0)`;
  tabBtns.forEach((b, i) => b.classList.toggle("is-active", i === currentTab));
  panes.forEach((p, i) => p.classList.toggle("is-active", i === currentTab));
  dots.forEach((d, i) => d.classList.toggle("is-active", i === currentTab));
  audio.playUiSfx("tab");
}

function bindCarousel() {
  tabBtns.forEach((btn) => btn.addEventListener("click", () => setTab(Number(btn.dataset.index))));
  dots.forEach((dot) => dot.addEventListener("click", () => setTab(Number(dot.dataset.index))));

  let dragging = false, startX = 0, startY = 0, deltaX = 0, lockedAxis = null;
  function onDragStart(x, y) {
    dragging = true; startX = x; startY = y; deltaX = 0; lockedAxis = null;
    track.classList.add("is-dragging");
    indicator.style.transition = "none";
  }
  function onDragMove(x, y) {
    if (!dragging) return;
    const dx = x - startX, dy = y - startY;
    if (!lockedAxis) {
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) lockedAxis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      else return;
    }
    if (lockedAxis !== "x") return;
    const w = viewport.clientWidth || 360;
    let pct = dx / w;
    if ((currentTab === 0 && pct > 0) || (currentTab === 3 && pct < 0)) pct *= 0.28;
    deltaX = dx;
    track.style.transform = `translate3d(${(-currentTab + pct) * 25}%, 0, 0)`;
    indicator.style.transform = `translate3d(${(currentTab - pct) * 100}%, 0, 0)`;
  }
  function onDragEnd() {
    if (!dragging) return;
    dragging = false;
    indicator.style.transition = "";
    track.classList.remove("is-dragging");
    if (lockedAxis === "x") {
      const threshold = Math.min(72, (viewport.clientWidth || 360) * 0.19);
      if (deltaX < -threshold && currentTab < 3) setTab(currentTab + 1);
      else if (deltaX > threshold && currentTab > 0) setTab(currentTab - 1);
      else setTab(currentTab);
    }
    lockedAxis = null;
    deltaX = 0;
  }

  viewport.addEventListener("touchstart", (e) => {
    if (e.touches.length === 1) onDragStart(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  viewport.addEventListener("touchmove", (e) => {
    if (e.touches.length === 1) onDragMove(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  viewport.addEventListener("touchend", onDragEnd, { passive: true });
  viewport.addEventListener("touchcancel", onDragEnd, { passive: true });
  viewport.addEventListener("mousedown", (e) => {
    if (e.target.closest("a, button, input")) return;
    onDragStart(e.clientX, e.clientY);
  });
  window.addEventListener("mousemove", (e) => onDragMove(e.clientX, e.clientY));
  window.addEventListener("mouseup", onDragEnd);
}

/* ==================== ENGINES ==================== */
const effects = createEffectsEngine({
  onBoomSfx: () => {
    audio.ensureAudioCtx();
    audio.playUiSfx("boom");
  },
  isAudioPlaying: () => audio.isPlaying(),
});

const audio = createAudioEngine({
  showToast,
  pulseBranches: (side, count) => effects.pulseBranches(side, count),
});

const wheel = createLuckyWheel({
  ensureAudioCtx: () => audio.ensureAudioCtx(),
  playUiSfx: (kind) => audio.playUiSfx(kind),
  spawnBurst: (x, y, count) => effects.spawnBurst(x, y, count),
  getVisitorName: () => {
    const inp = document.getElementById("spin-visitor-name");
    const v = (inp?.value || getSavedVisitorName() || "Khách xuân").trim();
    if (v && v !== "Khách xuân") saveVisitorName(v);
    return v;
  },
  onSpinSaved: (record) => {
    if (!recentSpins.some((s) => s.id === record.id)) {
      recentSpins.unshift(record);
      recentSpins = recentSpins.slice(0, 20);
      renderSpins();
    }
  },
  canSpin: () => {
    if (!profile.spin_limit_daily) return true;
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem(SPIN_DAY_KEY) === today) {
        showToast("Hôm nay bạn đã quay rồi — mai quay tiếp nhé!");
        return false;
      }
    } catch {}
    return true;
  },
  onSpinComplete: () => {
    const today = new Date().toISOString().slice(0, 10);
    try { localStorage.setItem(SPIN_DAY_KEY, today); } catch {}
  },
});

/* ==================== DATA SYNC ==================== */
async function reloadTracks() {
  try {
    const tData = await fetchTracks();
    tracks = tData;
    audio.setPlaylist(tracks, { defaultTrack: profile.default_track || "nammobinhan" });
    if (isAdminUser(currentUser)) renderAdminTracks();
  } catch {
    // Fallback gracefully if tracks table hasn't been created yet
    if (!tracks.length) {
      tracks = [{ id: "legacy", title: profile.audio_title || "ptalove", url: profile.audio_url || "assets/ptalove.m4a" }];
      audio.setPlaylist(tracks, { defaultTrack: profile.default_track || "nammobinhan" });
    }
  }
}

async function loadOnlineData() {
  try {
    const [pData, mData, wData, sData, gData] = await Promise.allSettled([
      fetchProfile(),
      fetchMemories(),
      fetchWishes(50),
      fetchRecentSpins(20),
      fetchGameScores(20),
    ]);
    let anyOk = false;
    if (pData.status === "fulfilled" && pData.value) {
      profile = { ...DEFAULT_PROFILE, ...pData.value };
      anyOk = true;
    }
    if (mData.status === "fulfilled" && mData.value.length) {
      memories = mData.value;
      renderMemories();
      anyOk = true;
    }
    if (wData.status === "fulfilled") {
      wishes = wData.value;
      renderWishes();
      anyOk = true;
    }
    if (sData.status === "fulfilled") {
      recentSpins = sData.value;
      renderSpins();
      anyOk = true;
    }
    if (gData.status === "fulfilled") {
      gameScores = gData.value;
    }
    await reloadTracks();
    applyProfile();
    setOnlineIndicator(anyOk);
  } catch {
    setOnlineIndicator(false);
  }
}

/* ==================== UI EVENTS ==================== */
function bindEvents() {
  document.getElementById("btn-clock").addEventListener("click", openClock);
  document.getElementById("clock-overlay").addEventListener("click", closeClock);
  document.getElementById("btn-fx").addEventListener("click", () => {
    const on = effects.toggleFx();
    document.getElementById("btn-fx").classList.toggle("active", on);
    showToast(on ? "Đã bật hiệu ứng nền" : "Đã tắt hiệu ứng nền");
  });
  document.getElementById("btn-special-fw").addEventListener("click", () => {
    audio.ensureAudioCtx();
    audio.playUiSfx("boom");
    effects.launchSpecialSalvo();
    showToast("♥ Pháo hoa trái tim & hoa mai!");
  });
  document.getElementById("btn-mood").addEventListener("click", () => {
    moodMode = moodMode === "auto" ? "eve" : moodMode === "eve" ? "day" : "auto";
    try { localStorage.setItem(MOOD_KEY, moodMode); } catch {}
    applyAmbientMood();
    showToast(
      moodMode === "eve" ? "Chế độ: Đêm giao thừa" :
      moodMode === "day" ? "Chế độ: Nắng xuân dịu" :
      "Chế độ: Tự động theo giờ"
    );
  });
  document.getElementById("btn-edit").addEventListener("click", openSettings);

  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", () => document.getElementById(btn.dataset.close).classList.add("hidden"));
  });
  document.querySelectorAll(".modal-backdrop").forEach((bd) => {
    bd.addEventListener("click", (e) => { if (e.target === bd) bd.classList.add("hidden"); });
  });

  // Copy email pill
  document.getElementById("btn-copy-email").addEventListener("click", () => {
    const mail = (profile.email || profile.handle || DEFAULT_PROFILE.email).trim();
    if (navigator.clipboard) navigator.clipboard.writeText(mail).catch(() => {});
    showToast(`Đã sao chép: ${mail}`);
    audio.ensureAudioCtx();
    audio.playUiSfx("tab");
  });

  // Wishes Modal
  document.getElementById("btn-open-wishes").addEventListener("click", () => {
    const nameInput = document.getElementById("wish-sender");
    if (!nameInput.value) nameInput.value = getSavedVisitorName();
    renderWishes();
    document.getElementById("wishes-modal").classList.remove("hidden");
  });

  document.getElementById("wish-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const sender = document.getElementById("wish-sender").value.trim();
    const msg = document.getElementById("wish-message").value.trim();
    if (!sender || !msg) { showToast("Vui lòng nhập tên và lời chúc"); return; }
    if (containsProfanity(sender) || containsProfanity(msg)) {
      showToast("Hãy dùng lời chúc lịch sự, ấm áp đầu năm nhé!");
      return;
    }
    const btn = document.getElementById("btn-submit-wish");
    btn.disabled = true;
    btn.textContent = "Đang gửi...";
    try {
      const created = await submitWish(sender, msg);
      saveVisitorName(sender);
      if (!wishes.some((w) => w.id === created.id)) {
        wishes.unshift(created);
      }
      renderWishes();
      effects.launchWishLantern(created.sender_name);
      document.getElementById("wish-message").value = "";
      audio.ensureAudioCtx();
      audio.playUiSfx("lixi");
      showToast("Đã thả đèn trời lời chúc năm mới!");
    } catch {
      showToast("Không gửi được lời chúc, thử lại nhé");
    } finally {
      btn.disabled = false;
      btn.textContent = "Gửi lời chúc";
    }
  });

  document.getElementById("wish-list").addEventListener("click", async (e) => {
    const likeBtn = e.target.closest("[data-like-id]");
    if (likeBtn) {
      const id = Number(likeBtn.dataset.likeId);
      if (likedWishIds.has(id)) {
        showToast("Bạn đã thả tim lời chúc này rồi");
        return;
      }
      try {
        const newLikes = await likeWish(id);
        likedWishIds.add(id);
        saveLikedIds();
        const target = wishes.find((w) => Number(w.id) === id);
        if (target) target.likes = newLikes;
        renderWishes();
      } catch {
        showToast("Không thả tim được lúc này");
      }
      return;
    }

    const pinBtn = e.target.closest("[data-pin-wish]");
    if (pinBtn && isAdminUser(currentUser)) {
      const id = Number(pinBtn.dataset.pinWish);
      const nextPinned = pinBtn.dataset.pinned !== "1";
      try {
        const updated = await togglePinWish(id, nextPinned);
        wishes = wishes.map((w) => (Number(w.id) === id ? updated : w));
        renderWishes();
        showToast(nextPinned ? "Đã ghim lời chúc lên đầu!" : "Đã bỏ ghim lời chúc");
      } catch {
        showToast("Không cập nhật được trạng thái ghim");
      }
      return;
    }

    const delBtn = e.target.closest("[data-del-wish]");
    if (delBtn && isAdminUser(currentUser)) {
      const id = Number(delBtn.dataset.delWish);
      try {
        await deleteWish(id);
        wishes = wishes.filter((w) => Number(w.id) !== id);
        renderWishes();
        showToast("Đã xóa lời chúc");
      } catch {
        showToast("Không xóa được lời chúc");
      }
    }
  });

  // Spin History Modal
  const spinNameInput = document.getElementById("spin-visitor-name");
  if (spinNameInput) spinNameInput.value = getSavedVisitorName();
  document.getElementById("btn-open-spins").addEventListener("click", () => {
    renderSpins();
    document.getElementById("spins-modal").classList.remove("hidden");
  });

  // Fortune Slip Modal
  document.getElementById("btn-open-fortune").addEventListener("click", () => {
    const fn = document.getElementById("fortune-visitor-name");
    if (fn && !fn.value) fn.value = getSavedVisitorName();
    document.getElementById("fortune-modal").classList.remove("hidden");
  });
  document.getElementById("btn-draw-fortune").addEventListener("click", drawRandomFortune);
  document.getElementById("btn-download-fortune").addEventListener("click", downloadFortuneCard);

  // QR Modal
  document.getElementById("btn-open-qr").addEventListener("click", () => {
    document.getElementById("qr-modal").classList.remove("hidden");
  });

  // Greeting Card Modal
  document.getElementById("btn-open-card").addEventListener("click", () => {
    const f = document.getElementById("card-from-name");
    if (f && !f.value) f.value = getSavedVisitorName() || profile.name || "";
    document.getElementById("card-modal").classList.remove("hidden");
  });
  document.querySelectorAll("[data-card-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cardTheme = btn.dataset.cardTheme;
      document.querySelectorAll("[data-card-theme]").forEach((b) => b.classList.toggle("is-active", b === btn));
    });
  });
  document.getElementById("btn-download-card").addEventListener("click", downloadCustomGreetingCard);

  // Branch Hanging Wish Envelopes
  document.getElementById("branch-wishes").addEventListener("click", (e) => {
    const env = e.target.closest("[data-env-wish]");
    if (!env) return;
    const id = Number(env.dataset.envWish);
    const w = wishes.find((x) => Number(x.id) === id);
    if (w) {
      audio.ensureAudioCtx();
      audio.playUiSfx("lixi");
      showToast(`${w.sender_name}: “${w.message.slice(0, 68)}${w.message.length > 68 ? "…" : ""}”`);
    }
  });

  // Supabase Admin Auth Sign In
  document.getElementById("auth-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("auth-email").value.trim();
    const password = document.getElementById("auth-password").value;
    const errEl = document.getElementById("auth-error");
    const submitBtn = document.getElementById("btn-auth-submit");
    errEl.classList.add("hidden");
    submitBtn.disabled = true;
    submitBtn.textContent = "Đang đăng nhập...";
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      currentUser = data.user;
      if (!isAdminUser(currentUser)) {
        await supabase.auth.signOut();
        currentUser = null;
        errEl.textContent = "Tài khoản này chưa được cấp quyền admin (app_metadata.role = 'admin').";
        errEl.classList.remove("hidden");
        return;
      }
      document.getElementById("auth-modal").classList.add("hidden");
      populateEditModal();
      document.getElementById("edit-modal").classList.remove("hidden");
      renderWishes();
      showToast("Đã đăng nhập quản trị!");
    } catch {
      errEl.textContent = "Email hoặc mật khẩu chưa đúng.";
      errEl.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Đăng nhập";
    }
  });

  document.getElementById("btn-admin-logout").addEventListener("click", async () => {
    await supabase.auth.signOut();
    currentUser = null;
    document.getElementById("edit-modal").classList.add("hidden");
    renderWishes();
    showToast("Đã đăng xuất");
  });

  // Edit Modal Media Pickers
  document.getElementById("btn-pick-avt").addEventListener("click", () => {
    document.getElementById("f-avt-file").click();
  });
  document.getElementById("btn-reset-avt").addEventListener("click", () => {
    draftAvatarUrl = "";
    draftAvatarFile = null;
    document.getElementById("f-avt-url").value = "";
    document.getElementById("f-avt-preview").src = DEFAULT_AVATAR_URL;
    showToast("Đã chọn lại ảnh đại diện gốc");
  });
  document.getElementById("f-avt-url").addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (/^https?:\/\//i.test(val)) {
      draftAvatarUrl = val;
      draftAvatarFile = null;
      document.getElementById("f-avt-preview").src = val;
    }
  });
  document.getElementById("f-avt-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { showToast("Ảnh tối đa 25 MB"); return; }
    draftAvatarFile = file;
    const reader = new FileReader();
    reader.onload = (ev) => {
      document.getElementById("f-avt-preview").src = ev.target.result;
      document.getElementById("f-avt-url").value = "";
    };
    reader.readAsDataURL(file);
    showToast("Đã chọn ảnh mới — bấm Lưu để tải lên");
  });

  document.getElementById("btn-pick-bg").addEventListener("click", () => {
    document.getElementById("f-bg-file").click();
  });
  document.getElementById("btn-reset-bg").addEventListener("click", () => {
    draftBgFile = null;
    profile.bg_url = "";
    document.getElementById("f-bg-status").textContent = "Ảnh nền gốc";
    document.getElementById("photo-bg").style.backgroundImage = `url('${DEFAULT_BG_URL}')`;
  });
  document.getElementById("f-bg-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { showToast("Ảnh nền tối đa 25 MB"); return; }
    draftBgFile = file;
    document.getElementById("f-bg-status").textContent = file.name;
    showToast("Đã chọn ảnh nền mới — bấm Lưu để tải lên");
  });

  document.getElementById("f-bg-dim").addEventListener("input", (e) => {
    document.getElementById("lbl-bg-dim").textContent = `${e.target.value}%`;
    document.documentElement.style.setProperty("--bg-dim", (Number(e.target.value) / 100).toFixed(2));
  });
  document.getElementById("f-bg-blur").addEventListener("input", (e) => {
    document.getElementById("lbl-bg-blur").textContent = `${e.target.value}px`;
    document.documentElement.style.setProperty("--bg-blur", `${e.target.value}px`);
  });

  // Admin Tabs Switcher
  document.querySelectorAll(".admin-tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.adminTab;
      document.querySelectorAll(".admin-tab-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
      document.querySelectorAll(".admin-pane").forEach((p) => p.classList.toggle("is-active", p.dataset.adminPane === target));
      if (target === "content") renderAdminContentLists();
      if (target === "music") renderAdminTracks();
    });
  });

  // Admin Visualizer Style (live preview + immediate save)
  document.getElementById("f-visualizer-style").addEventListener("change", async (e) => {
    const style = e.target.value;
    audio.setVisualizerStyle(style);
    profile.visualizer_style = style;
    if (isAdminUser(currentUser)) {
      try {
        await updateProfile({ visualizer_style: style });
        showToast("Đã đổi kiểu sóng nhạc!");
      } catch {
        showToast("Đã xem thử (bấm Lưu hoặc chạy SQL để lưu)");
      }
    }
  });

  // Admin Add Track (URL or File Upload) -> persists in public.tracks
  document.getElementById("btn-pick-new-audio").addEventListener("click", () => {
    document.getElementById("f-new-audio-file").value = "";
    document.getElementById("f-new-audio-file").click();
  });
  document.getElementById("f-new-audio-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { showToast("File nhạc tối đa 25 MB"); return; }
    draftNewAudioFile = file;
    const baseName = file.name.replace(/\.[^.]+$/, "").slice(0, 80);
    if (!document.getElementById("f-new-track-title").value.trim()) {
      document.getElementById("f-new-track-title").value = baseName;
    }
    document.getElementById("f-new-track-url").value = "";
    document.getElementById("f-new-audio-status").textContent = `Đã chọn: ${file.name}`;
  });
  document.getElementById("btn-add-track").addEventListener("click", async () => {
    const addBtn = document.getElementById("btn-add-track");
    const titleInput = document.getElementById("f-new-track-title");
    const urlInput = document.getElementById("f-new-track-url");
    let url = urlInput.value.trim();
    const title = titleInput.value.trim() || (draftNewAudioFile ? draftNewAudioFile.name.replace(/\.[^.]+$/, "") : "Nhạc xuân");

    if (!draftNewAudioFile && !/^https?:\/\//i.test(url)) {
      showToast("Hãy dán link nhạc (https://...) hoặc chọn file!");
      return;
    }
    addBtn.disabled = true;
    addBtn.textContent = "Đang lưu...";
    try {
      if (draftNewAudioFile) {
        url = await uploadMediaFile("audio", draftNewAudioFile);
      }
      const created = await createTrack({
        title,
        url,
        sort_order: tracks.length + 1,
      });
      tracks.push(created);
      draftNewAudioFile = null;
      titleInput.value = "";
      urlInput.value = "";
      document.getElementById("f-new-audio-status").textContent = "Đã lưu vào danh sách nhạc!";
      audio.setPlaylist(tracks, { defaultTrack: profile.default_track || "nammobinhan" });
      renderAdminTracks();
      showToast(`Đã thêm “${created.title}” vào list nhạc!`);
    } catch {
      showToast("Chưa lưu được — hãy chạy schema SQL bảng tracks trên Supabase");
    } finally {
      addBtn.disabled = false;
      addBtn.textContent = "+ Lưu vào list nhạc";
    }
  });

  // Admin Tracks List Actions (Play / Set Default / Rename / Delete)
  document.getElementById("admin-tracks-list").addEventListener("click", async (e) => {
    const playBtn = e.target.closest("[data-play-track]");
    if (playBtn) {
      audio.previewTrack(playBtn.dataset.playTrack);
      return;
    }
    const defBtn = e.target.closest("[data-default-track]");
    if (defBtn) {
      const key = defBtn.dataset.defaultTrack;
      try {
        const saved = await updateProfile({ default_track: key });
        profile = { ...DEFAULT_PROFILE, ...saved };
        audio.previewTrack(key);
        renderAdminTracks();
        showToast("Đã đặt làm nhạc nền mặc định!");
      } catch {
        showToast("Không đặt được mặc định — kiểm tra SQL");
      }
      return;
    }
    const renBtn = e.target.closest("[data-rename-track]");
    if (renBtn) {
      const id = Number(renBtn.dataset.renameTrack);
      const row = renBtn.closest(".admin-track-row");
      const newTitle = row.querySelector(".trk-title").value.trim();
      if (!newTitle) return;
      try {
        const updated = await updateTrack(id, { title: newTitle });
        tracks = tracks.map((t) => (Number(t.id) === id ? updated : t));
        audio.setPlaylist(tracks, { defaultTrack: profile.default_track || "nammobinhan" });
        renderAdminTracks();
        showToast("Đã đổi tên bài nhạc!");
      } catch {
        showToast("Không đổi được tên bài nhạc");
      }
      return;
    }
    const delBtn = e.target.closest("[data-del-track]");
    if (delBtn) {
      const id = Number(delBtn.dataset.delTrack);
      if (!confirm("Xóa bài nhạc này khỏi danh sách?")) return;
      try {
        await deleteTrack(id);
        tracks = tracks.filter((t) => Number(t.id) !== id);
        if (profile.default_track === `track:${id}`) {
          await updateProfile({ default_track: "nammobinhan" });
          profile.default_track = "nammobinhan";
        }
        audio.setPlaylist(tracks, { defaultTrack: profile.default_track || "nammobinhan" });
        renderAdminTracks();
        showToast("Đã xóa bài nhạc khỏi list!");
      } catch {
        showToast("Không xóa được bài nhạc");
      }
    }
  });

  // Admin Content Moderation Lists (Wishes / Spins / Scores)
  document.getElementById("admin-wishes-list").addEventListener("click", async (e) => {
    const pinBtn = e.target.closest("[data-adm-pin]");
    if (pinBtn) {
      const id = Number(pinBtn.dataset.admPin);
      const next = pinBtn.dataset.pinned !== "1";
      try {
        const updated = await togglePinWish(id, next);
        wishes = wishes.map((w) => (Number(w.id) === id ? updated : w));
        renderWishes();
        renderAdminContentLists();
        showToast(next ? "Đã ghim lời chúc!" : "Đã bỏ ghim");
      } catch {
        showToast("Không cập nhật được ghim");
      }
      return;
    }
    const delBtn = e.target.closest("[data-adm-del-wish]");
    if (delBtn) {
      const id = Number(delBtn.dataset.admDelWish);
      try {
        await deleteWish(id);
        wishes = wishes.filter((w) => Number(w.id) !== id);
        renderWishes();
        renderAdminContentLists();
        showToast("Đã xóa lời chúc");
      } catch {
        showToast("Không xóa được lời chúc");
      }
    }
  });
  document.getElementById("admin-spins-list").addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-adm-del-spin]");
    if (!delBtn) return;
    const id = Number(delBtn.dataset.admDelSpin);
    try {
      await deleteSpin(id);
      recentSpins = recentSpins.filter((s) => Number(s.id) !== id);
      renderSpins();
      renderAdminContentLists();
      showToast("Đã xóa lượt quay");
    } catch {
      showToast("Không xóa được lượt quay");
    }
  });
  document.getElementById("admin-scores-list").addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-adm-del-score]");
    if (!delBtn) return;
    const id = Number(delBtn.dataset.admDelScore);
    try {
      await deleteGameScore(id);
      gameScores = gameScores.filter((s) => Number(s.id) !== id);
      renderAdminContentLists();
      showToast("Đã xóa điểm");
    } catch {
      showToast("Không xóa được điểm");
    }
  });
  document.getElementById("btn-clear-scores").addEventListener("click", async () => {
    if (!confirm("Xóa toàn bộ bảng điểm mini-game?")) return;
    try {
      await clearAllGameScores();
      gameScores = [];
      renderAdminContentLists();
      showToast("Đã dọn sạch BXH mini-game!");
    } catch {
      showToast("Không xóa được bảng điểm");
    }
  });

  // Admin QR & Clear Spins & Memories CRUD
  document.getElementById("btn-pick-qr").addEventListener("click", () => {
    document.getElementById("f-qr-file").value = "";
    document.getElementById("f-qr-file").click();
  });
  document.getElementById("btn-reset-qr").addEventListener("click", () => {
    draftQrFile = null;
    draftQrUrl = "";
    document.getElementById("f-qr-url").value = "";
    document.getElementById("f-qr-status").textContent = "Đã xóa ảnh QR — bấm Lưu";
  });
  document.getElementById("f-qr-url").addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (/^https?:\/\//i.test(val)) {
      draftQrUrl = val;
      draftQrFile = null;
      document.getElementById("f-qr-status").textContent = "URL ảnh QR mới";
    }
  });
  document.getElementById("f-qr-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { showToast("Ảnh QR tối đa 25 MB"); return; }
    draftQrFile = file;
    document.getElementById("f-qr-url").value = "";
    document.getElementById("f-qr-status").textContent = `Sẵn sàng tải lên: ${file.name}`;
  });
  // Admin Change Password
  document.getElementById("btn-change-pw").addEventListener("click", async () => {
    const pw1 = document.getElementById("f-new-pw").value;
    const pw2 = document.getElementById("f-confirm-pw").value;
    if (!pw1 || pw1.length < 6) { showToast("Mật khẩu mới tối thiểu 6 ký tự"); return; }
    if (pw1 !== pw2) { showToast("Hai mật khẩu nhập lại chưa khớp"); return; }
    const btn = document.getElementById("btn-change-pw");
    btn.disabled = true;
    btn.textContent = "Đang cập nhật...";
    try {
      await changeAdminPassword(pw1);
      document.getElementById("f-new-pw").value = "";
      document.getElementById("f-confirm-pw").value = "";
      showToast("Đã đổi mật khẩu Admin thành công!");
    } catch {
      showToast("Không đổi được mật khẩu — hãy đăng nhập lại");
    } finally {
      btn.disabled = false;
      btn.textContent = "Cập nhật mật khẩu";
    }
  });

  document.getElementById("btn-clear-spins").addEventListener("click", async () => {
    if (!confirm("Xóa toàn bộ lịch sử quay lì xì?")) return;
    try {
      await clearAllSpins();
      recentSpins = [];
      renderSpins();
      showToast("Đã dọn sạch lịch sử quay!");
    } catch {
      showToast("Không xóa được lịch sử quay");
    }
  });
  document.getElementById("btn-add-memory").addEventListener("click", async () => {
    try {
      const nextNum = String(memories.length + 1).padStart(2, "0");
      const created = await createMemory({
        sort_order: memories.length + 1,
        badge: nextNum,
        badge_theme: "amber",
        title: "Kỷ niệm xuân mới",
        description: "Viết vài dòng kỷ niệm đầu năm của bạn tại đây.",
      });
      memories.push(created);
      renderMemories();
      renderAdminMemories();
      showToast("Đã thêm mốc kỷ niệm mới!");
    } catch {
      showToast("Không thêm được mốc kỷ niệm");
    }
  });
  document.getElementById("admin-memories-list").addEventListener("click", async (e) => {
    const saveBtn = e.target.closest("[data-save-mem]");
    if (saveBtn) {
      const id = Number(saveBtn.dataset.saveMem);
      const card = saveBtn.closest(".admin-mem-card");
      try {
        const updated = await updateMemory(id, {
          badge: card.querySelector(".mem-badge").value.trim() || "01",
          badge_theme: card.querySelector(".mem-theme").value,
          title: card.querySelector(".mem-title").value.trim() || "Kỷ niệm",
          description: card.querySelector(".mem-desc").value.trim() || "...",
        });
        memories = memories.map((m) => (Number(m.id) === id ? updated : m));
        renderMemories();
        showToast("Đã lưu mốc kỷ niệm!");
      } catch {
        showToast("Không lưu được mốc kỷ niệm");
      }
      return;
    }
    const delBtn = e.target.closest("[data-del-mem]");
    if (delBtn) {
      const id = Number(delBtn.dataset.delMem);
      try {
        await deleteMemory(id);
        memories = memories.filter((m) => Number(m.id) !== id);
        renderMemories();
        renderAdminMemories();
        showToast("Đã xóa mốc kỷ niệm");
      } catch {
        showToast("Không xóa được mốc kỷ niệm");
      }
    }
  });

  document.getElementById("edit-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById("btn-save-profile");
    saveBtn.disabled = true;
    saveBtn.textContent = "Đang lưu...";
    try {
      let nextAvatarUrl = draftAvatarUrl;
      const typedUrl = document.getElementById("f-avt-url").value.trim();
      if (/^https?:\/\//i.test(typedUrl)) nextAvatarUrl = typedUrl;
      if (draftAvatarFile) {
        nextAvatarUrl = await uploadMediaFile("avatars", draftAvatarFile);
      }

      let nextBgUrl = profile.bg_url || "";
      if (draftBgFile) {
        nextBgUrl = await uploadMediaFile("backgrounds", draftBgFile);
      }

      let nextQrUrl = draftQrUrl;
      const typedQrUrl = document.getElementById("f-qr-url").value.trim();
      if (/^https?:\/\//i.test(typedQrUrl)) nextQrUrl = typedQrUrl;
      if (draftQrFile) {
        nextQrUrl = await uploadMediaFile("qr", draftQrFile);
      }

      const patch = {
        name: document.getElementById("f-name").value.trim() || DEFAULT_PROFILE.name,
        handle: document.getElementById("f-handle").value.trim() || DEFAULT_PROFILE.handle,
        email: document.getElementById("f-email").value.trim() || DEFAULT_PROFILE.email,
        year_label: document.getElementById("f-year").value.trim() || DEFAULT_PROFILE.year_label,
        tagline: document.getElementById("f-tagline").value.trim() || DEFAULT_PROFILE.tagline,
        bio: document.getElementById("f-bio").value.trim() || DEFAULT_PROFILE.bio,
        location_tag: document.getElementById("f-location").value.trim() || DEFAULT_PROFILE.location_tag,
        mood_tag: document.getElementById("f-mood").value.trim() || DEFAULT_PROFILE.mood_tag,
        fb_url: document.getElementById("f-fb").value.trim() || DEFAULT_PROFILE.fb_url,
        yt_url: document.getElementById("f-yt").value.trim() || DEFAULT_PROFILE.yt_url,
        tiktok_url: document.getElementById("f-ig").value.trim() || DEFAULT_PROFILE.tiktok_url,
        avatar_url: nextAvatarUrl,
        bg_url: nextBgUrl,
        visualizer_style: document.getElementById("f-visualizer-style").value || "bars",
        qr_url: nextQrUrl,
        qr_note: document.getElementById("f-qr-note").value.trim(),
        spin_limit_daily: document.getElementById("f-spin-limit").checked,
        bg_dim: Number(document.getElementById("f-bg-dim").value),
        bg_blur: Number(document.getElementById("f-bg-blur").value),
      };

      const saved = await updateProfile(patch);
      profile = { ...DEFAULT_PROFILE, ...saved };
      draftAvatarFile = null;
      draftBgFile = null;
      draftQrFile = null;
      draftQrUrl = profile.qr_url || "";
      applyProfile();
      showToast("Đã lưu hồ sơ & cài đặt!");
    } catch {
      showToast("Không lưu được — kiểm tra quyền admin hoặc mạng");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Lưu hồ sơ & cài đặt";
    }
  });

  document.getElementById("btn-reset").addEventListener("click", async () => {
    try {
      const { id, ...rest } = DEFAULT_PROFILE;
      const saved = await updateProfile(rest);
      profile = { ...DEFAULT_PROFILE, ...saved };
      draftAvatarFile = null;
      draftBgFile = null;
      draftQrFile = null;
      draftQrUrl = "";
      applyProfile();
      audio.setTrack("nammobinhan", { fromUser: true, autoPlay: true });
      document.getElementById("edit-modal").classList.add("hidden");
      showToast("Đã khôi phục mặc định");
    } catch {
      showToast("Không khôi phục được lúc này");
    }
  });

  // Mouse wheel tab switching
  let wheelLock = false;
  window.addEventListener("wheel", (e) => {
    if (clockOpen) return;
    if (document.querySelector(".modal-backdrop:not(.hidden)")) return;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(delta) < 18 || wheelLock) return;
    wheelLock = true;
    if (delta > 0 && currentTab < 3) setTab(currentTab + 1);
    else if (delta < 0 && currentTab > 0) setTab(currentTab - 1);
    setTimeout(() => { wheelLock = false; }, 420);
  }, { passive: true });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (clockOpen) closeClock();
      closeAllModals();
      return;
    }
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    const key = e.key.toLowerCase();
    if (key === "arrowright" && !clockOpen) setTab(currentTab + 1);
    else if (key === "arrowleft" && !clockOpen) setTab(currentTab - 1);
    else if (key === "c") { clockOpen ? closeClock() : openClock(); }
    else if (key === "m") document.getElementById("btn-audio").click();
    else if (key === "f") document.getElementById("btn-fx").click();
  });
}

/* ==================== BOOTSTRAP ==================== */
async function init() {
  applyProfile();
  applyAmbientMood();
  renderMemories();
  renderWishes();
  renderSpins();

  bindCarousel();
  audio.bindUI();
  bindEvents();
  wheel.start();
  lixiGame.bind();
  effects.start();

  updateClock();
  updateCountdown();
  updateFullscreenClock();
  syncBrowserTitle();
  setInterval(updateClock, 20000);
  setInterval(updateCountdown, 1000);
  setInterval(updateFullscreenClock, 1000);
  setInterval(syncBrowserTitle, 15000);

  if (window.lucide) window.lucide.createIcons();

  try {
    const { data } = await supabase.auth.getSession();
    currentUser = data?.session?.user || null;
  } catch {}
  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    renderWishes();
  });

  const splash = document.getElementById("welcome-splash");
  let splashDismissed = false;
  function hideSplash() {
    if (splashDismissed || !splash) return;
    splashDismissed = true;
    splash.classList.add("is-hidden");
  }
  function showSplash() {
    if (splashDismissed || !splash) return;
    splash.classList.remove("is-hidden");
  }
  function enterWithMusic() {
    hideSplash();
    audio.unlockAndPlay();
    audio.playUiSfx("boom");
    effects.launchRocket(window.innerWidth * 0.28, window.innerHeight * 0.22);
    effects.launchRocket(window.innerWidth * 0.72, window.innerHeight * 0.2);
    setTimeout(() => effects.launchRocket(window.innerWidth * 0.5, window.innerHeight * 0.16), 240);
  }
  if (splash) {
    splash.addEventListener("click", enterWithMusic);
    splash.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") enterWithMusic();
    });
  }

  audio.tryAutoplay({
    onStarted: hideSplash,
    onBlocked: showSplash,
  });
  await loadOnlineData();
  try {
    if (!sessionStorage.getItem(VISIT_SESSION_KEY)) {
      sessionStorage.setItem(VISIT_SESSION_KEY, "1");
      const newCount = await incrementVisit();
      if (typeof newCount === "number") {
        profile.visit_count = newCount;
        renderStats();
      }
    }
  } catch {}
  audio.tryAutoplay({
    onStarted: hideSplash,
    onBlocked: showSplash,
  });

  subscribeRealtime({
    onWish: (w) => {
      if (!wishes.some((x) => x.id === w.id)) {
        wishes.unshift(w);
        renderWishes();
        effects.launchWishLantern(w.sender_name);
      }
    },
    onSpin: (s) => {
      if (!recentSpins.some((x) => x.id === s.id)) {
        recentSpins.unshift(s);
        recentSpins = recentSpins.slice(0, 20);
        renderSpins();
      }
    },
    onTrack: () => {
      reloadTracks();
    },
  });
}

init();
