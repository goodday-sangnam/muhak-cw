-- Run in the Supabase SQL Editor for an existing portal.
create table if not exists public.portal_market_drinking (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.portal_market_drinking enable row level security;
grant select, insert, update, delete on public.portal_market_drinking to authenticated;

drop policy if exists "authenticated users can read market drinking" on public.portal_market_drinking;
create policy "authenticated users can read market drinking" on public.portal_market_drinking
  for select to authenticated using (true);

drop policy if exists "portal admin manages market drinking" on public.portal_market_drinking;
create policy "portal admin manages market drinking" on public.portal_market_drinking
  for all to authenticated
  using (lower(auth.jwt()->>'email') = 'jinyeongjin67@gmail.com')
  with check (lower(auth.jwt()->>'email') = 'jinyeongjin67@gmail.com');
