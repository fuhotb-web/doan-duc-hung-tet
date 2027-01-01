import { DEFAULT_AVATAR_URL, DEFAULT_BG_URL, DEFAULT_PROFILE, DEFAULT_MEMORIES } from "./config.js";
import {
  supabase,
  isAdminUser,
  fetchProfile,
  updateProfile,
  fetchMemories,
  fetchWishes,
  submitWish,
  likeWish,
  deleteWish,
  fetchRecentSpins,
  uploadMediaFile,
  subscribeRealtime,
} from "./supabase-client.js";
import { createEffectsEngine } from "./effects.js";
import { createAudioEngine } from "./audio.js";
import { createLuckyWheel } from "./wheel.js";

const VISITOR_NAME_KEY = "tet_visitor_name_v1";
const LIKED_WISHES_KEY = "tet_liked_wishes_v1";

let profile = { ...DEFAULT_PROFILE };
let memories = [...DEFAULT_MEMORIES];
let wishes = [];
let recentSpins = [];
let currentTab = 0;
let clockOpen = false;
let currentUser = null;
let draftAvatarUrl = "";
let draftAvatarFile = null;
let draftBgFile = null;
let draftAudioFile = null;
let draftAudioUrl = "";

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

  audio.applyDefaultAudioConfig({
    audioUrl: profile.audio_url || "",
    audioTitle: profile.audio_title || "ptalove",
    defaultTrack: profile.default_track || "custom",
  });
  updateClock();
  syncBrowserTitle();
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
  const container = document.getElementById("wish-list");
  if (!container) return;
  if (!wishes.length) {
    container.innerHTML = `<p class="text-center text-xs text-amber-100/60 py-6">Chưa có lời chúc nào. Hãy là người đầu tiên gửi lời chúc đầu năm nhé!</p>`;
    return;
  }
  const admin = isAdminUser(currentUser);
  container.innerHTML = wishes.map((w) => {
    const liked = likedWishIds.has(Number(w.id));
    return `
      <div class="wish-item" data-wish-id="${Number(w.id)}">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <span class="text-xs font-bold text-amber-200">${escapeHtml(w.sender_name)}</span>
            <span class="text-[10px] text-amber-100/45 ml-1.5">${escapeHtml(formatRelativeTime(w.created_at))}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" class="wish-like-btn ${liked ? "liked" : ""}" data-like-id="${Number(w.id)}" title="Thả tim lời chúc">
              <span>${liked ? "♥" : "♡"}</span>
              <span class="like-num">${Number(w.likes) || 0}</span>
            </button>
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

function populateEditModal() {
  draftAvatarUrl = profile.avatar_url || "";
  draftAvatarFile = null;
  draftBgFile = null;
  draftAudioFile = null;
  draftAudioUrl = profile.audio_url || "";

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
  document.getElementById("f-default-track").value = profile.default_track || "custom";
  document.getElementById("f-audio-title").value = profile.audio_title || "ptalove";
  document.getElementById("f-audio-url").value = draftAudioUrl.startsWith("http") ? draftAudioUrl : "";
  document.getElementById("f-audio-status").textContent = draftAudioUrl
    ? `Nhạc tùy chỉnh: ${profile.audio_title || "Đã tải lên"}`
    : "Nhạc gốc: ptalove (assets/ptalove.m4a)";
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
});

/* ==================== DATA SYNC ==================== */
async function loadOnlineData() {
  try {
    const [pData, mData, wData, sData] = await Promise.allSettled([
      fetchProfile(),
      fetchMemories(),
      fetchWishes(50),
      fetchRecentSpins(20),
    ]);
    let anyOk = false;
    if (pData.status === "fulfilled" && pData.value) {
      profile = { ...DEFAULT_PROFILE, ...pData.value };
      applyProfile();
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
      document.getElementById("wish-message").value = "";
      audio.ensureAudioCtx();
      audio.playUiSfx("lixi");
      showToast("Đã gửi lời chúc năm mới!");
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
    if (file.size > 5 * 1024 * 1024) { showToast("Ảnh tối đa 5 MB"); return; }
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
    if (file.size > 8 * 1024 * 1024) { showToast("Ảnh nền tối đa 8 MB"); return; }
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

  // Admin Audio Picker & Preview
  document.getElementById("btn-preview-track").addEventListener("click", () => {
    const selected = document.getElementById("f-default-track").value;
    audio.previewTrack(selected);
  });
  document.getElementById("btn-pick-audio").addEventListener("click", () => {
    document.getElementById("f-audio-file").value = "";
    document.getElementById("f-audio-file").click();
  });
  document.getElementById("btn-reset-audio").addEventListener("click", () => {
    draftAudioFile = null;
    draftAudioUrl = "";
    document.getElementById("f-audio-url").value = "";
    document.getElementById("f-audio-title").value = "ptalove";
    document.getElementById("f-audio-status").textContent = "Nhạc gốc: ptalove (assets/ptalove.m4a)";
    showToast("Đã chọn lại nhạc gốc ptalove");
  });
  document.getElementById("f-audio-url").addEventListener("input", (e) => {
    const val = e.target.value.trim();
    if (/^https?:\/\//i.test(val)) {
      draftAudioUrl = val;
      draftAudioFile = null;
      document.getElementById("f-audio-status").textContent = `URL: ${val}`;
    }
  });
  document.getElementById("f-audio-file").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { showToast("File nhạc tối đa 10 MB"); return; }
    draftAudioFile = file;
    const baseName = file.name.replace(/\.[^.]+$/, "").slice(0, 60);
    document.getElementById("f-audio-title").value = baseName || "Nhạc xuân";
    document.getElementById("f-audio-url").value = "";
    document.getElementById("f-default-track").value = "custom";
    document.getElementById("f-audio-status").textContent = `Sẵn sàng tải lên: ${file.name}`;
    showToast("Đã chọn file nhạc — bấm Lưu để tải lên");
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

      let nextAudioUrl = draftAudioUrl;
      const typedAudioUrl = document.getElementById("f-audio-url").value.trim();
      if (/^https?:\/\//i.test(typedAudioUrl)) nextAudioUrl = typedAudioUrl;
      if (draftAudioFile) {
        nextAudioUrl = await uploadMediaFile("audio", draftAudioFile);
      }
      const nextAudioTitle = document.getElementById("f-audio-title").value.trim() || "ptalove";
      const nextDefaultTrack = document.getElementById("f-default-track").value || "custom";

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
        audio_url: nextAudioUrl,
        audio_title: nextAudioTitle,
        default_track: nextDefaultTrack,
        bg_dim: Number(document.getElementById("f-bg-dim").value),
        bg_blur: Number(document.getElementById("f-bg-blur").value),
      };

      const saved = await updateProfile(patch);
      profile = { ...DEFAULT_PROFILE, ...saved };
      draftAvatarFile = null;
      draftBgFile = null;
      draftAudioFile = null;
      draftAudioUrl = profile.audio_url || "";
      applyProfile();
      audio.setTrack(nextDefaultTrack, { fromUser: true, autoPlay: true });
      document.getElementById("edit-modal").classList.add("hidden");
      showToast("Đã lưu lên máy chủ!");
    } catch {
      showToast("Không lưu được — kiểm tra quyền admin hoặc mạng");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Lưu thay đổi";
    }
  });

  document.getElementById("btn-reset").addEventListener("click", async () => {
    try {
      const { id, ...rest } = DEFAULT_PROFILE;
      const saved = await updateProfile(rest);
      profile = { ...DEFAULT_PROFILE, ...saved };
      draftAvatarFile = null;
      draftBgFile = null;
      draftAudioFile = null;
      draftAudioUrl = "";
      applyProfile();
      audio.setTrack("custom", { fromUser: true, autoPlay: true });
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
  renderMemories();
  renderWishes();
  renderSpins();

  bindCarousel();
  audio.bindUI();
  bindEvents();
  wheel.start();
  effects.start();

  updateClock();
  updateFullscreenClock();
  syncBrowserTitle();
  setInterval(updateClock, 20000);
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
  audio.tryAutoplay({
    onStarted: hideSplash,
    onBlocked: showSplash,
  });

  subscribeRealtime({
    onWish: (w) => {
      if (!wishes.some((x) => x.id === w.id)) {
        wishes.unshift(w);
        renderWishes();
      }
    },
    onSpin: (s) => {
      if (!recentSpins.some((x) => x.id === s.id)) {
        recentSpins.unshift(s);
        recentSpins = recentSpins.slice(0, 20);
        renderSpins();
      }
    },
  });
}

init();
