-- User ratings (1–5) for books.
-- One rating per user per book. A trigger keeps the denormalized
-- books.rating (average, 1 decimal) and books.rating_count in sync so
-- the public catalog only has to read those two columns.

create table if not exists public.book_ratings (
  user_id uuid not null references auth.users (id) on delete cascade,
  book_id text not null references public.books (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create index if not exists book_ratings_book_id on public.book_ratings (book_id);

alter table public.book_ratings enable row level security;

drop policy if exists "book_ratings_own_read" on public.book_ratings;
create policy "book_ratings_own_read" on public.book_ratings
  for select using (auth.uid() = user_id);

drop policy if exists "book_ratings_own_insert" on public.book_ratings;
create policy "book_ratings_own_insert" on public.book_ratings
  for insert with check (auth.uid() = user_id);

drop policy if exists "book_ratings_own_update" on public.book_ratings;
create policy "book_ratings_own_update" on public.book_ratings
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "book_ratings_own_delete" on public.book_ratings;
create policy "book_ratings_own_delete" on public.book_ratings
  for delete using (auth.uid() = user_id);

-- Denormalized aggregate on books (public catalog reads rating + rating_count).
alter table public.books add column if not exists rating_count int not null default 0;

create or replace function public.recalculate_book_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_book text := coalesce(new.book_id, old.book_id);
begin
  update public.books as b
  set rating = coalesce(
        (select round(avg(r.rating)::numeric, 1) from public.book_ratings r where r.book_id = target_book),
        0),
      rating_count = (
        select count(*)::int from public.book_ratings r where r.book_id = target_book)
  where b.id = target_book;
  return coalesce(new, old);
end;
$$;

drop trigger if exists book_ratings_recalc on public.book_ratings;
create trigger book_ratings_recalc
  after insert or update of rating or delete on public.book_ratings
  for each row execute function public.recalculate_book_rating();

-- Backfill aggregates from any ratings that already exist.
update public.books as b
set rating = coalesce((select round(avg(r.rating)::numeric, 1) from public.book_ratings r where r.book_id = b.id), 0),
    rating_count = (select count(*)::int from public.book_ratings r where r.book_id = b.id);
