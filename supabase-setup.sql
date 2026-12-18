-- Run this script in Supabase Dashboard > SQL Editor.
-- Admin account email: jinyeongjin67@gmail.com
-- Never place a service_role or secret key in the site.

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

-- The shared viewer may create and edit secondary dealers and organizations,
-- but cannot delete them or change other annual-sales records.
grant select, insert, update on public.portal_annual_sales, public.portal_organizations to authenticated;
drop policy if exists "viewer inserts secondary dealers" on public.portal_annual_sales;
create policy "viewer inserts secondary dealers" on public.portal_annual_sales
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com' and data ->> 'recordType' = 'secondaryDealer');
drop policy if exists "viewer updates secondary dealers" on public.portal_annual_sales;
create policy "viewer updates secondary dealers" on public.portal_annual_sales
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'muhak@gmail.com' and data ->> 'recordType' = 'secondaryDealer')
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com' and data ->> 'recordType' = 'secondaryDealer');
drop policy if exists "viewer inserts organizations" on public.portal_organizations;
create policy "viewer inserts organizations" on public.portal_organizations
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com');
drop policy if exists "viewer updates organizations" on public.portal_organizations;
create policy "viewer updates organizations" on public.portal_organizations
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'muhak@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com');

-- Branch schedules are the only performance records the shared viewer may change.
drop policy if exists "viewer inserts branch schedules" on public.portal_performance;
create policy "viewer inserts branch schedules" on public.portal_performance
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%'
    and data ->> 'id' = id);
drop policy if exists "viewer updates branch schedules" on public.portal_performance;
create policy "viewer updates branch schedules" on public.portal_performance
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%')
  with check ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%'
    and data ->> 'id' = id);
drop policy if exists "viewer deletes branch schedules" on public.portal_performance;
create policy "viewer deletes branch schedules" on public.portal_performance
  for delete to authenticated
  using ((auth.jwt() ->> 'email') = 'muhak@gmail.com'
    and data ->> 'recordType' = 'branchSchedule' and id like 'branch-schedule:%');
