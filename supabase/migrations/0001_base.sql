-- CAPITAL base schema. RLS deny-by-default, owner-only (owner_id = auth.uid()).
-- Money columns are BIGINT (CLP, integer pesos). Timestamps are timestamptz.

-- Deny by default for FUTURE tables too: new tables in public get no anon/authenticated
-- privileges unless a migration grants them explicitly.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on tables from authenticated;

create table public.owner_profile (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  currency text not null default 'CLP',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  type text not null check (type in ('checking', 'savings', 'credit', 'cash', 'investment')),
  balance_clp bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index accounts_owner_id_idx on public.accounts (owner_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  name text not null,
  kind text not null check (kind in ('income', 'expense')),
  monthly_budget_clp bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index categories_owner_id_idx on public.categories (owner_id);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  action text not null,
  entity text,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_owner_id_idx on public.audit_log (owner_id);

-- Deny by default: no privileges for anon; authenticated gets only what policies allow.
alter table public.owner_profile enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.audit_log enable row level security;
alter table public.owner_profile force row level security;
alter table public.accounts force row level security;
alter table public.categories force row level security;
alter table public.audit_log force row level security;

revoke all on public.owner_profile, public.accounts, public.categories, public.audit_log from anon, public;
revoke all on public.owner_profile, public.accounts, public.categories, public.audit_log from authenticated;

grant select, insert, update, delete on public.owner_profile, public.accounts, public.categories to authenticated;
-- audit_log is append-only for users: no update/delete.
grant select, insert on public.audit_log to authenticated;

create policy owner_profile_select on public.owner_profile for select to authenticated
  using (owner_id = auth.uid());
create policy owner_profile_insert on public.owner_profile for insert to authenticated
  with check (owner_id = auth.uid());
create policy owner_profile_update on public.owner_profile for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_profile_delete on public.owner_profile for delete to authenticated
  using (owner_id = auth.uid());

create policy accounts_select on public.accounts for select to authenticated
  using (owner_id = auth.uid());
create policy accounts_insert on public.accounts for insert to authenticated
  with check (owner_id = auth.uid());
create policy accounts_update on public.accounts for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy accounts_delete on public.accounts for delete to authenticated
  using (owner_id = auth.uid());

create policy categories_select on public.categories for select to authenticated
  using (owner_id = auth.uid());
create policy categories_insert on public.categories for insert to authenticated
  with check (owner_id = auth.uid());
create policy categories_update on public.categories for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy categories_delete on public.categories for delete to authenticated
  using (owner_id = auth.uid());

create policy audit_log_select on public.audit_log for select to authenticated
  using (owner_id = auth.uid());
create policy audit_log_insert on public.audit_log for insert to authenticated
  with check (owner_id = auth.uid());
