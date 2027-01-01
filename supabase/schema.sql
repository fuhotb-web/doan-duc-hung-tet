-- =====================================================================
-- ĐOÀN ĐỨC HÙNG — Xuân Đinh Mùi 2027
-- Supabase Schema, RLS Policies, RPC Functions & Storage Setup
-- =====================================================================

-- 1. Profile (single public row, editable only by admin)
create table if not exists public.profiles (
  id smallint primary key default 1 check (id = 1),
  name text not null default 'ĐOÀN ĐỨC HÙNG' check (char_length(name) between 1 and 40),
  handle text not null default 'fuhotb@gmail.com' check (char_length(handle) between 1 and 60),
  email text not null default 'fuhotb@gmail.com' check (char_length(email) between 1 and 80),
  year_label text not null default 'XUÂN ĐINH MÙI · 2027' check (char_length(year_label) between 1 and 40),
  tagline text not null default 'An Khang · Thịnh Vượng · Vạn Sự Như Ý' check (char_length(tagline) between 1 and 120),
  bio text not null default 'Xin chào, mình là ĐOÀN ĐỨC HÙNG tại TP. Hồ Chí Minh. Góc nhỏ lưu lại không khí đầu năm ấm áp và kết nối cùng mọi người.' check (char_length(bio) between 1 and 260),
  location_tag text not null default 'TP. Hồ Chí Minh' check (char_length(location_tag) between 1 and 40),
  mood_tag text not null default 'Sức Khỏe & Bình An' check (char_length(mood_tag) between 1 and 40),
  fb_url text not null default 'https://www.facebook.com/share/1AiRNCMkYH/',
  yt_url text not null default 'https://www.youtube.com/@HungTecno',
  tiktok_url text not null default 'https://www.tiktok.com/@on.c.hng0?_r=1&_t=ZS-9Chw80T3TvD',
  avatar_url text not null default '',
  bg_url text not null default '',
  audio_url text not null default '',
  audio_title text not null default 'ptalove' check (char_length(audio_title) between 1 and 60),
  default_track text not null default 'nammobinhan',
  visualizer_style text not null default 'bars' check (visualizer_style in ('bars', 'mirror', 'wave', 'dots', 'pulse')),
  qr_url text not null default '',
  qr_note text not null default '' check (char_length(qr_note) <= 160),
  spin_limit_daily boolean not null default false,
  visit_count bigint not null default 0 check (visit_count >= 0),
  bg_dim smallint not null default 54 check (bg_dim between 15 and 85),
  bg_blur smallint not null default 1 check (bg_blur between 0 and 10),
  updated_at timestamptz not null default now()
);

-- Updated-at trigger (SECURITY INVOKER)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

insert into public.profiles (id) values (1) on conflict (id) do nothing;

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update on public.profiles to authenticated;

-- 2. Timeline Memories
create table if not exists public.memories (
  id bigint generated always as identity primary key,
  sort_order smallint not null default 1,
  badge text not null default '01' check (char_length(badge) between 1 and 8),
  badge_theme text not null default 'amber' check (badge_theme in ('amber', 'rose', 'red')),
  title text not null check (char_length(title) between 1 and 60),
  description text not null check (char_length(description) between 1 and 200),
  created_at timestamptz not null default now()
);

create index if not exists idx_memories_sort on public.memories (sort_order asc, id asc);

insert into public.memories (sort_order, badge, badge_theme, title, description)
select v.sort_order, v.badge, v.badge_theme, v.title, v.description
from (values
  (1::smallint, '01', 'amber', 'Chợ hoa chiều cuối năm', 'Dạo giữa sắc vàng hoa mai và nhịp phố rộn ràng đón xuân mới.'),
  (2::smallint, '02', 'rose',  'Mâm trà & sum vầy', 'Cả nhà quây quần trò chuyện, rót chén trà ấm thơm mùi sen.'),
  (3::smallint, '03', 'red',   'Đêm pháo hoa giao thừa', 'Chạm bất kỳ vùng nền nào để thả một chùm pháo hoa ngay tại chỗ.')
) as v(sort_order, badge, badge_theme, title, description)
where not exists (select 1 from public.memories limit 1);

alter table public.memories enable row level security;

drop policy if exists "memories_select_public" on public.memories;
create policy "memories_select_public"
  on public.memories for select
  to anon, authenticated
  using (true);

drop policy if exists "memories_insert_admin" on public.memories;
create policy "memories_insert_admin"
  on public.memories for insert
  to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "memories_update_admin" on public.memories;
create policy "memories_update_admin"
  on public.memories for update
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "memories_delete_admin" on public.memories;
create policy "memories_delete_admin"
  on public.memories for delete
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.memories from anon, authenticated;
grant select on public.memories to anon, authenticated;
grant insert, update, delete on public.memories to authenticated;

-- 3. New Year Wishes (Guestbook)
create table if not exists public.wishes (
  id bigint generated always as identity primary key,
  sender_name text not null check (char_length(trim(sender_name)) between 1 and 40),
  message text not null check (char_length(trim(message)) between 1 and 240),
  likes integer not null default 0 check (likes >= 0),
  is_pinned boolean not null default false,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_wishes_created_at on public.wishes (created_at desc) where (is_hidden = false);

insert into public.wishes (sender_name, message, likes)
select v.sender_name, v.message, v.likes
from (values
  ('Đức Hùng', 'Chúc mọi người năm mới Đinh Mùi 2027 An Khang Thịnh Vượng, Vạn Sự Như Ý!', 8)
) as v(sender_name, message, likes)
where not exists (select 1 from public.wishes limit 1);

alter table public.wishes enable row level security;

drop policy if exists "wishes_select_visible" on public.wishes;
create policy "wishes_select_visible"
  on public.wishes for select
  to anon, authenticated
  using (
    is_hidden = false
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "wishes_insert_public" on public.wishes;
create policy "wishes_insert_public"
  on public.wishes for insert
  to anon, authenticated
  with check (
    is_hidden = false
    and likes = 0
    and char_length(trim(sender_name)) between 1 and 40
    and char_length(trim(message)) between 1 and 240
  );

drop policy if exists "wishes_update_admin" on public.wishes;
create policy "wishes_update_admin"
  on public.wishes for update
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "wishes_delete_admin" on public.wishes;
create policy "wishes_delete_admin"
  on public.wishes for delete
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.wishes from anon, authenticated;
grant select, insert on public.wishes to anon, authenticated;
grant update, delete on public.wishes to authenticated;

-- Atomic wish like RPC (prevents arbitrary column updates by anon)
create or replace function public.like_wish(p_wish_id bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_likes integer;
begin
  update public.wishes
     set likes = likes + 1
   where id = p_wish_id
     and is_hidden = false
  returning likes into v_likes;

  if v_likes is null then
    raise exception 'Wish not found';
  end if;
  return v_likes;
end;
$$;

revoke all on function public.like_wish(bigint) from public;
grant execute on function public.like_wish(bigint) to anon, authenticated;

-- Atomic visit counter RPC
create or replace function public.increment_visit()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count bigint;
begin
  update public.profiles
     set visit_count = visit_count + 1
   where id = 1
  returning visit_count into v_count;
  return coalesce(v_count, 0);
end;
$$;

revoke all on function public.increment_visit() from public;
grant execute on function public.increment_visit() to anon, authenticated;

-- 4. Lucky Wheel Spin History (server-rolled prize to prevent spoofing)
create table if not exists public.spin_results (
  id bigint generated always as identity primary key,
  visitor_name text not null default 'Khách xuân' check (char_length(trim(visitor_name)) between 1 and 40),
  prize_label text not null check (prize_label in ('5k', '10k', '20k', '50k', '100k')),
  prize_value integer not null check (prize_value in (5000, 10000, 20000, 50000, 100000)),
  created_at timestamptz not null default now()
);

create index if not exists idx_spin_results_created_at on public.spin_results (created_at desc);

alter table public.spin_results enable row level security;

drop policy if exists "spin_results_select_public" on public.spin_results;
create policy "spin_results_select_public"
  on public.spin_results for select
  to anon, authenticated
  using (true);

drop policy if exists "spin_results_delete_admin" on public.spin_results;
create policy "spin_results_delete_admin"
  on public.spin_results for delete
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.spin_results from anon, authenticated;
grant select on public.spin_results to anon, authenticated;
grant delete on public.spin_results to authenticated;

-- Weighted server-side lucky spin (same weights as original: 34/30/22/10/4)
create or replace function public.roll_lixi(p_visitor_name text default 'Khách xuân')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_roll integer;
  v_idx smallint;
  v_label text;
  v_value integer;
  v_row public.spin_results;
begin
  v_name := left(coalesce(nullif(trim(p_visitor_name), ''), 'Khách xuân'), 40);
  v_roll := floor(random() * 100)::integer; -- 0..99

  if v_roll < 34 then
    v_idx := 0; v_label := '5k';   v_value := 5000;
  elsif v_roll < 64 then
    v_idx := 1; v_label := '10k';  v_value := 10000;
  elsif v_roll < 86 then
    v_idx := 2; v_label := '20k';  v_value := 20000;
  elsif v_roll < 96 then
    v_idx := 3; v_label := '50k';  v_value := 50000;
  else
    v_idx := 4; v_label := '100k'; v_value := 100000;
  end if;

  insert into public.spin_results (visitor_name, prize_label, prize_value)
  values (v_name, v_label, v_value)
  returning * into v_row;

  return jsonb_build_object(
    'id', v_row.id,
    'slice_index', v_idx,
    'visitor_name', v_row.visitor_name,
    'prize_label', v_row.prize_label,
    'prize_value', v_row.prize_value,
    'created_at', v_row.created_at
  );
end;
$$;

revoke all on function public.roll_lixi(text) from public;
grant execute on function public.roll_lixi(text) to anon, authenticated;

-- 5. Storage bucket for admin media uploads (avatar, background, custom audio)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'tet-media',
  'tet-media',
  true,
  52428800,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp4', 'audio/wav', 'audio/ogg', 'audio/webm', 'audio/x-m4a'
  ]
)
on conflict (id) do nothing;

-- No broad public SELECT policy (public bucket serves files directly by URL without allowing listing)
drop policy if exists "tet_media_admin_select" on storage.objects;
create policy "tet_media_admin_select"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'tet-media'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "tet_media_admin_insert" on storage.objects;
create policy "tet_media_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'tet-media'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "tet_media_admin_update" on storage.objects;
create policy "tet_media_admin_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'tet-media'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  with check (
    bucket_id = 'tet-media'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "tet_media_admin_delete" on storage.objects;
create policy "tet_media_admin_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'tet-media'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

-- 6. Enable Realtime on wishes & spin_results (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wishes'
  ) then
    alter publication supabase_realtime add table public.wishes;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'spin_results'
  ) then
    alter publication supabase_realtime add table public.spin_results;
  end if;
end;
$$;

-- 7. Mini-game leaderboard (Hứng bao lì xì)
create table if not exists public.game_scores (
  id bigint generated always as identity primary key,
  player_name text not null default 'Khách xuân' check (char_length(trim(player_name)) between 1 and 40),
  score integer not null check (score between 0 and 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_game_scores_rank on public.game_scores (score desc, created_at desc);

alter table public.game_scores enable row level security;

drop policy if exists "game_scores_select_public" on public.game_scores;
create policy "game_scores_select_public"
  on public.game_scores for select
  to anon, authenticated
  using (true);

drop policy if exists "game_scores_insert_public" on public.game_scores;
create policy "game_scores_insert_public"
  on public.game_scores for insert
  to anon, authenticated
  with check (
    score between 0 and 500
    and char_length(trim(player_name)) between 1 and 40
  );

drop policy if exists "game_scores_delete_admin" on public.game_scores;
create policy "game_scores_delete_admin"
  on public.game_scores for delete
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.game_scores from anon, authenticated;
grant select, insert on public.game_scores to anon, authenticated;
grant delete on public.game_scores to authenticated;

-- 8. Persistent music playlist (admin uploaded/linked tracks)
create table if not exists public.tracks (
  id bigint generated always as identity primary key,
  title text not null check (char_length(trim(title)) between 1 and 80),
  url text not null check (char_length(trim(url)) between 1 and 600),
  sort_order smallint not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_tracks_sort on public.tracks (sort_order asc, id asc);

alter table public.tracks enable row level security;

drop policy if exists "tracks_select_public" on public.tracks;
create policy "tracks_select_public"
  on public.tracks for select
  to anon, authenticated
  using (true);

drop policy if exists "tracks_insert_admin" on public.tracks;
create policy "tracks_insert_admin"
  on public.tracks for insert
  to authenticated
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "tracks_update_admin" on public.tracks;
create policy "tracks_update_admin"
  on public.tracks for update
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "tracks_delete_admin" on public.tracks;
create policy "tracks_delete_admin"
  on public.tracks for delete
  to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.tracks from anon, authenticated;
grant select on public.tracks to anon, authenticated;
grant insert, update, delete on public.tracks to authenticated;
