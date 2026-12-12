-- Run this script in Supabase Dashboard > SQL Editor.
-- Admin account email: jinyeongjin67@gmail.com
-- Never place a service_role or secret key in the site.

create table if not exists public.portal_annual_sales (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.portal_product_sales (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.portal_organizations (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.portal_performance (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.portal_annual_sales enable row level security;
alter table public.portal_product_sales enable row level security;
alter table public.portal_organizations enable row level security;
alter table public.portal_performance enable row level security;

drop policy if exists "authenticated users can read annual sales" on public.portal_annual_sales;
create policy "authenticated users can read annual sales" on public.portal_annual_sales
  for select to authenticated using (true);
drop policy if exists "authenticated users can read product sales" on public.portal_product_sales;
create policy "authenticated users can read product sales" on public.portal_product_sales
  for select to authenticated using (true);
drop policy if exists "authenticated users can read organizations" on public.portal_organizations;
create policy "authenticated users can read organizations" on public.portal_organizations
  for select to authenticated using (true);

drop policy if exists "portal admin manages annual sales" on public.portal_annual_sales;
create policy "portal admin manages annual sales" on public.portal_annual_sales
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com');
drop policy if exists "portal admin manages product sales" on public.portal_product_sales;
create policy "portal admin manages product sales" on public.portal_product_sales
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com');
drop policy if exists "portal admin manages organizations" on public.portal_organizations;
create policy "portal admin manages organizations" on public.portal_organizations
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com');

drop policy if exists "authenticated users can read performance" on public.portal_performance;
create policy "authenticated users can read performance" on public.portal_performance
  for select to authenticated using (true);
drop policy if exists "portal admin manages performance" on public.portal_performance;
create policy "portal admin manages performance" on public.portal_performance
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'jinyeongjin67@gmail.com');

grant usage on schema public to authenticated;
grant select on table public.portal_performance to authenticated;
grant insert, update, delete on table public.portal_performance to authenticated;
