-- Run this script in Supabase Dashboard > SQL Editor.
-- Replace the email below with the email address of the administrator account
-- you create in Supabase Authentication. Do not use a service_role key in the site.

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

alter table public.portal_annual_sales enable row level security;
alter table public.portal_product_sales enable row level security;
alter table public.portal_organizations enable row level security;

-- Portal users must authenticate to read shared records.
drop policy if exists "authenticated users can read annual sales" on public.portal_annual_sales;
create policy "authenticated users can read annual sales" on public.portal_annual_sales
  for select to authenticated using (true);
drop policy if exists "authenticated users can read product sales" on public.portal_product_sales;
create policy "authenticated users can read product sales" on public.portal_product_sales
  for select to authenticated using (true);
drop policy if exists "authenticated users can read organizations" on public.portal_organizations;
create policy "authenticated users can read organizations" on public.portal_organizations
  for select to authenticated using (true);

-- Only the designated admin email may create/update/delete shared records.
-- Replace ADMIN_EMAIL@example.com in all three policies before running this script.
drop policy if exists "portal admin manages annual sales" on public.portal_annual_sales;
create policy "portal admin manages annual sales" on public.portal_annual_sales
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'ADMIN_EMAIL@example.com')
  with check ((auth.jwt() ->> 'email') = 'ADMIN_EMAIL@example.com');
drop policy if exists "portal admin manages product sales" on public.portal_product_sales;
create policy "portal admin manages product sales" on public.portal_product_sales
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'ADMIN_EMAIL@example.com')
  with check ((auth.jwt() ->> 'email') = 'ADMIN_EMAIL@example.com');
drop policy if exists "portal admin manages organizations" on public.portal_organizations;
create policy "portal admin manages organizations" on public.portal_organizations
  for all to authenticated
  using ((auth.jwt() ->> 'email') = 'ADMIN_EMAIL@example.com')
  with check ((auth.jwt() ->> 'email') = 'ADMIN_EMAIL@example.com');
