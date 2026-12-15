-- Progres slušanja lokalne biblioteke (ll / "Moj sadržaj").
-- Pokrenuti jednom u Supabase SQL Editor-u (kao listening-sessions.sql).
--
-- Fajlovi iz ll nikad ne idu na server i lokalni naslovi ne postoje u tabeli
-- books, pa ovde NAMERNO nema FK ka books (za razliku od tabele progress):
-- čuva se samo minutaza i osnovne informacije o fajlu.
--   chapter_key = otisak fajla "ime|veličina" (stabilan i posle ponovnog
--                 uvoza istog foldera), title/chapter_title = snimak naziva
--                 u trenutku slušanja (za prikaz dok fajl nije na uređaju).
-- Dok se ova tabela ne napravi, API vraća 503, a aplikacija ll progres
-- nastavlja da drži samo lokalno (ponašanje pre ove funkcije).
create table if not exists public.local_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  chapter_key text not null,
  chapter_idx int not null default 0 check (chapter_idx >= 0),
  position_sec numeric not null default 0 check (position_sec >= 0),
  duration_sec numeric check (duration_sec is null or duration_sec >= 0),
  title text,
  chapter_title text,
  completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, chapter_key)
);

create index if not exists local_progress_user_updated on public.local_progress (user_id, updated_at desc);
alter table public.local_progress enable row level security;

drop policy if exists "local_progress_own_read" on public.local_progress;
create policy "local_progress_own_read" on public.local_progress
  for select using (auth.uid() = user_id);

drop policy if exists "local_progress_own_insert" on public.local_progress;
create policy "local_progress_own_insert" on public.local_progress
  for insert with check (auth.uid() = user_id);

drop policy if exists "local_progress_own_update" on public.local_progress;
create policy "local_progress_own_update" on public.local_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "local_progress_own_delete" on public.local_progress;
create policy "local_progress_own_delete" on public.local_progress
  for delete using (auth.uid() = user_id);
