-- Run in Supabase SQL Editor to upgrade an existing database.
alter table public.progress
  add column if not exists completed boolean not null default false;
