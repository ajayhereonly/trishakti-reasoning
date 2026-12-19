-- ============================================================================
-- TRISHAKTI REASONING — Supabase Database Schema (1-Click Setup)
-- Run this entire script ONCE inside:
--   Supabase Dashboard -> SQL Editor -> New query -> Paste -> Run
-- ============================================================================

-- 1. Live & Cumulative Student Activity Table
create table if not exists public.student_activity (
  student_id text primary key check (char_length(student_id) between 1 and 80),
  student_name text not null check (char_length(student_name) between 1 and 120),
  language text not null default 'bilingual' check (language in ('en', 'hi', 'bilingual')),
  current_view text not null default 'chapters' check (char_length(current_view) <= 64),
  current_activity text not null default 'Dashboard' check (char_length(current_activity) <= 160),
  current_section text default null check (current_section is null or char_length(current_section) <= 64),
  is_online boolean not null default true,
  session_started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  total_time_sec integer not null default 0 check (total_time_sec >= 0),
  session_time_sec integer not null default 0 check (session_time_sec >= 0),
  total_solved integer not null default 0 check (total_solved >= 0),
  total_correct integer not null default 0 check (total_correct >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  saved_sets_count integer not null default 0 check (saved_sets_count >= 0),
  section_times jsonb not null default '{}'::jsonb,
  section_stats jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_student_activity_last_seen
  on public.student_activity (last_seen_at desc);

-- 2. Completed Practice Sets Log (for Teacher Dashboard)
create table if not exists public.practice_sets (
  id text primary key check (char_length(id) between 1 and 100),
  student_id text not null check (char_length(student_id) between 1 and 80),
  student_name text not null check (char_length(student_name) between 1 and 120),
  chapter_id text not null default 'series' check (char_length(chapter_id) <= 64),
  section_id text default null check (section_id is null or char_length(section_id) <= 64),
  section_title text not null default 'Practice Set' check (char_length(section_title) <= 200),
  total_questions integer not null default 0 check (total_questions >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  accuracy integer not null default 0 check (accuracy between 0 and 100),
  best_streak integer not null default 0 check (best_streak >= 0),
  total_time_sec integer not null default 0 check (total_time_sec >= 0),
  completed_at timestamptz not null default now()
);

create index if not exists idx_practice_sets_completed_at
  on public.practice_sets (completed_at desc);

-- 3. Grant table privileges & enable Row Level Security (RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.student_activity to anon, authenticated;
grant select, insert, update on public.practice_sets to anon, authenticated;

alter table public.student_activity enable row level security;
alter table public.practice_sets enable row level security;

-- Drop existing policies safely so this SQL can be re-run cleanly
drop policy if exists "student_activity_select_all" on public.student_activity;
drop policy if exists "student_activity_insert_all" on public.student_activity;
drop policy if exists "student_activity_update_all" on public.student_activity;
drop policy if exists "practice_sets_select_all" on public.practice_sets;
drop policy if exists "practice_sets_insert_all" on public.practice_sets;

-- Policies for Name-only portal (public study metadata only: name, time, score)
create policy "student_activity_select_all"
  on public.student_activity for select
  to anon, authenticated
  using (true);

create policy "student_activity_insert_all"
  on public.student_activity for insert
  to anon, authenticated
  with check (char_length(student_name) between 1 and 120 and total_time_sec >= 0);

create policy "student_activity_update_all"
  on public.student_activity for update
  to anon, authenticated
  using (true)
  with check (char_length(student_name) between 1 and 120 and total_time_sec >= 0);

create policy "practice_sets_select_all"
  on public.practice_sets for select
  to anon, authenticated
  using (true);

create policy "practice_sets_insert_all"
  on public.practice_sets for insert
  to anon, authenticated
  with check (char_length(student_name) between 1 and 120 and total_questions >= 0);

-- 4. Enable Realtime updates for the Live Students section
do $$
begin
  alter publication supabase_realtime add table public.student_activity;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;
