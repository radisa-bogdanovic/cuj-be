-- Optional append-only listening sessions for real listen history and analytics.
-- Apply after supabase/schema.sql when you want per-session data beyond the latest resume point.
create table if not exists public.listening_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null references public.books (id) on delete cascade,
  chapter_idx int not null default 0,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  listened_seconds int not null default 0 check (listened_seconds >= 0),
  completed boolean not null default false
);

create index if not exists listening_sessions_user_started on public.listening_sessions (user_id, started_at desc);
alter table public.listening_sessions enable row level security;

drop policy if exists "listening_sessions_own_read" on public.listening_sessions;
create policy "listening_sessions_own_read" on public.listening_sessions
  for select using (auth.uid() = user_id);

drop policy if exists "listening_sessions_own_insert" on public.listening_sessions;
create policy "listening_sessions_own_insert" on public.listening_sessions
  for insert with check (auth.uid() = user_id);

drop policy if exists "listening_sessions_own_update" on public.listening_sessions;
create policy "listening_sessions_own_update" on public.listening_sessions
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
