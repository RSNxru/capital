-- Ledger: transactions (header) + entries (signed double-entry lines), with the cached
-- accounts.balance_clp maintained by trigger. Money is BIGINT CLP (whole pesos), never float.
-- Same RLS pattern as 0001/0002: ENABLE+FORCE, deny by default, owner-only, explicit grants.
-- INSERT/UPDATE additionally require AAL2 (second factor proven), like mfa_backup_codes.

alter table public.accounts add column opening_balance_clp bigint not null default 0;

-- Composite uniqueness so child rows can FK on (id, owner_id): a row can only ever point at
-- a parent owned by the SAME owner (cross-owner / IDOR references are impossible in the DB).
alter table public.accounts add constraint accounts_id_owner_uk unique (id, owner_id);
alter table public.categories add constraint categories_id_owner_uk unique (id, owner_id);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  occurred_at date not null,
  description text,
  category_id uuid,
  amount_clp bigint not null check (amount_clp > 0),
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (category_id, owner_id) references public.categories (id, owner_id)
);
create index transactions_owner_id_idx on public.transactions (owner_id);
create index transactions_owner_occurred_idx on public.transactions (owner_id, occurred_at);

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  transaction_id uuid not null,
  account_id uuid not null,
  amount_clp bigint not null, -- SIGNED: + into the account, - out of it
  created_at timestamptz not null default now(),
  foreign key (transaction_id, owner_id) references public.transactions (id, owner_id) on delete cascade,
  foreign key (account_id, owner_id) references public.accounts (id, owner_id)
);
create index entries_account_id_idx on public.entries (account_id);
create index entries_owner_id_idx on public.entries (owner_id);
create index entries_transaction_id_idx on public.entries (transaction_id);

alter table public.transactions enable row level security;
alter table public.transactions force row level security;
alter table public.entries enable row level security;
alter table public.entries force row level security;

revoke all on public.transactions, public.entries from anon, public;
revoke all on public.transactions, public.entries from authenticated;
grant select, insert, update, delete on public.transactions, public.entries to authenticated;

create policy transactions_select on public.transactions for select to authenticated
  using (owner_id = auth.uid());
create policy transactions_insert on public.transactions for insert to authenticated
  with check (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');
create policy transactions_update on public.transactions for update to authenticated
  using (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2')
  with check (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');
create policy transactions_delete on public.transactions for delete to authenticated
  using (owner_id = auth.uid());

create policy entries_select on public.entries for select to authenticated
  using (owner_id = auth.uid());
create policy entries_insert on public.entries for insert to authenticated
  with check (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');
create policy entries_update on public.entries for update to authenticated
  using (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2')
  with check (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');
create policy entries_delete on public.entries for delete to authenticated
  using (owner_id = auth.uid());

-- Single source of truth for the cached balance.
create function public.ledger_account_balance(p_account uuid) returns bigint
language sql stable
security definer
set search_path = ''
as $$
  select a.opening_balance_clp + coalesce((select sum(e.amount_clp) from public.entries e where e.account_id = a.id), 0)
  from public.accounts a where a.id = p_account;
$$;
revoke all on function public.ledger_account_balance(uuid) from public, anon, authenticated;

-- Recompute balance for every account touched by an entries change (same transaction).
-- SECURITY DEFINER on purpose: the maintained write to accounts.balance_clp must not depend
-- on the caller's policies (e.g. an AAL1 session may legitimately DELETE entries, which has no
-- AAL2 predicate, and a silent 0-row UPDATE under RLS would desync the cache). It is safe:
-- it takes no user input, only derives balance from the ledger rows themselves, pins
-- search_path='', is not executable by clients, and only touches the accounts those rows
-- already reference (which the composite FK guarantees share the row's owner).
create function public.entries_sync_balance() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  acc uuid;
begin
  for acc in
    select distinct x from unnest(array[
      case when tg_op in ('UPDATE', 'DELETE') then old.account_id end,
      case when tg_op in ('INSERT', 'UPDATE') then new.account_id end
    ]) as x where x is not null
  loop
    update public.accounts set balance_clp = public.ledger_account_balance(acc) where id = acc;
  end loop;
  return null;
end;
$$;
revoke all on function public.entries_sync_balance() from public, anon, authenticated;
create trigger entries_sync_balance after insert or update or delete on public.entries
  for each row execute function public.entries_sync_balance();

-- Cache can never be set by a client: on any accounts INSERT/UPDATE it is re-derived
-- (also covers changes to opening_balance_clp and direct writes to balance_clp).
create function public.accounts_enforce_balance() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.balance_clp := new.opening_balance_clp + coalesce(
    (select sum(e.amount_clp) from public.entries e where e.account_id = new.id), 0);
  return new;
end;
$$;
revoke all on function public.accounts_enforce_balance() from public, anon, authenticated;
create trigger accounts_enforce_balance before insert or update on public.accounts
  for each row execute function public.accounts_enforce_balance();
