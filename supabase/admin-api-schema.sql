-- Optional table for ownership of books created through the NestJS admin API.
-- Run this in Supabase SQL Editor after ../zvucne-knjige/supabase/schema.sql.
-- Existing seeded/catalog books stay public and are not assigned to an owner.
create table if not exists public.book_owners (
  book_id text primary key references public.books (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists book_owners_user_id on public.book_owners (user_id);
alter table public.book_owners enable row level security;

drop policy if exists "book_owners_self_read" on public.book_owners;
create policy "book_owners_self_read" on public.book_owners
  for select using (auth.uid() = user_id);

-- Writes are server-only; end-user RLS clients cannot write ownership.

-- Make authorization scope explicit for the public-key REST connection. Other operations
-- (writes and unpublished records) continue to pass through authenticated NestJS endpoints.
create or replace function public.is_book_owner(target_book_id text, target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.book_owners
    where book_id = target_book_id and user_id = target_user_id
  );
$$;

revoke all on function public.is_book_owner(text, uuid) from public;
grant execute on function public.is_book_owner(text, uuid) to anon, authenticated;

drop policy if exists "books_owner_read" on public.books;
create policy "books_owner_read" on public.books
  for select using (public.is_book_owner(id, auth.uid()));

drop policy if exists "chapters_owner_read" on public.chapters;
create policy "chapters_owner_read" on public.chapters
  for select using (public.is_book_owner(book_id, auth.uid()));
