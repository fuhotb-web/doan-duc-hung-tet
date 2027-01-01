import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

export function isAdminUser(user) {
  return Boolean(user && user.app_metadata && user.app_metadata.role === "admin");
}

export async function fetchProfile() {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function updateProfile(patch) {
  const { data, error } = await supabase
    .from("profiles")
    .update(patch)
    .eq("id", 1)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function fetchMemories() {
  const { data, error } = await supabase
    .from("memories")
    .select("id, sort_order, badge, badge_theme, title, description")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function fetchWishes(limit = 50) {
  const { data, error } = await supabase
    .from("wishes")
    .select("id, sender_name, message, likes, is_pinned, created_at")
    .eq("is_hidden", false)
    .order("is_pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function submitWish(senderName, message) {
  const { data, error } = await supabase
    .from("wishes")
    .insert({ sender_name: senderName, message })
    .select("id, sender_name, message, likes, is_pinned, created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function togglePinWish(wishId, isPinned) {
  const { data, error } = await supabase
    .from("wishes")
    .update({ is_pinned: Boolean(isPinned) })
    .eq("id", wishId)
    .select("id, sender_name, message, likes, is_pinned, created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function likeWish(wishId) {
  const { data, error } = await supabase.rpc("like_wish", { p_wish_id: wishId });
  if (error) throw error;
  return data;
}

export async function deleteWish(wishId) {
  const { error } = await supabase.from("wishes").delete().eq("id", wishId);
  if (error) throw error;
}

export async function createMemory(payload) {
  const { data, error } = await supabase
    .from("memories")
    .insert(payload)
    .select("id, sort_order, badge, badge_theme, title, description")
    .single();
  if (error) throw error;
  return data;
}

export async function updateMemory(id, patch) {
  const { data, error } = await supabase
    .from("memories")
    .update(patch)
    .eq("id", id)
    .select("id, sort_order, badge, badge_theme, title, description")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteMemory(id) {
  const { error } = await supabase.from("memories").delete().eq("id", id);
  if (error) throw error;
}

export async function clearAllSpins() {
  const { error } = await supabase.from("spin_results").delete().gt("id", 0);
  if (error) throw error;
}

export async function deleteSpin(spinId) {
  const { error } = await supabase.from("spin_results").delete().eq("id", spinId);
  if (error) throw error;
}

export async function clearAllGameScores() {
  const { error } = await supabase.from("game_scores").delete().gt("id", 0);
  if (error) throw error;
}

export async function deleteGameScore(scoreId) {
  const { error } = await supabase.from("game_scores").delete().eq("id", scoreId);
  if (error) throw error;
}

export async function fetchTracks() {
  const { data, error } = await supabase
    .from("tracks")
    .select("id, title, url, sort_order, created_at")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function createTrack({ title, url, sort_order = 1 }) {
  const { data, error } = await supabase
    .from("tracks")
    .insert({ title: String(title || "Nhạc xuân").trim().slice(0, 80), url: String(url || "").trim().slice(0, 600), sort_order })
    .select("id, title, url, sort_order, created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function updateTrack(id, patch) {
  const { data, error } = await supabase
    .from("tracks")
    .update(patch)
    .eq("id", id)
    .select("id, title, url, sort_order, created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteTrack(id) {
  const { error } = await supabase.from("tracks").delete().eq("id", id);
  if (error) throw error;
}

export async function incrementVisit() {
  const { data, error } = await supabase.rpc("increment_visit");
  if (error) throw error;
  return data;
}

export async function fetchGameScores(limit = 15) {
  const { data, error } = await supabase
    .from("game_scores")
    .select("id, player_name, score, created_at")
    .order("score", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function submitGameScore(playerName, score) {
  const safeScore = Math.max(0, Math.min(500, Math.round(Number(score) || 0)));
  const safeName = (String(playerName || "Khách xuân").trim() || "Khách xuân").slice(0, 40);
  const { data, error } = await supabase
    .from("game_scores")
    .insert({ player_name: safeName, score: safeScore })
    .select("id, player_name, score, created_at")
    .single();
  if (error) throw error;
  return data;
}

export async function changeAdminPassword(newPassword) {
  const { data, error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw error;
  return data;
}

export async function rollLixiOnline(visitorName) {
  const { data, error } = await supabase.rpc("roll_lixi", {
    p_visitor_name: visitorName || "Khách xuân",
  });
  if (error) throw error;
  return data;
}

export async function fetchRecentSpins(limit = 20) {
  const { data, error } = await supabase
    .from("spin_results")
    .select("id, visitor_name, prize_label, prize_value, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data || [];
}

export async function uploadMediaFile(folder, file) {
  const rawExt = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
  const ext = rawExt || "bin";
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage
    .from("tet-media")
    .upload(path, file, {
      cacheControl: "31536000",
      upsert: false,
      contentType: file.type || undefined,
    });
  if (error) throw error;
  const { data } = supabase.storage.from("tet-media").getPublicUrl(path);
  return data.publicUrl;
}

export function subscribeRealtime({ onWish, onSpin, onTrack }) {
  const channel = supabase
    .channel("tet-live")
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "wishes" },
      (payload) => {
        if (payload.new && !payload.new.is_hidden && onWish) onWish(payload.new);
      }
    )
    .on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "spin_results" },
      (payload) => {
        if (payload.new && onSpin) onSpin(payload.new);
      }
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "tracks" },
      () => {
        if (onTrack) onTrack();
      }
    )
    .subscribe();
  return () => supabase.removeChannel(channel);
}
