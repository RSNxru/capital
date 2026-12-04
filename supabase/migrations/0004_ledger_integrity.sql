-- Ledger integrity: atomic write RPCs, idempotency, commit-time shape constraint, AAL2 on DELETE.
-- Money is BIGINT CLP. entries.amount_clp is SIGNED (+ into the account, - out of it).

alter table public.transactions add column idempotency_key text
  check (idempotency_key is null or char_length(idempotency_key) between 8 and 128);
alter table public.transactions
  add constraint transactions_amount_safe_int check (amount_clp <= 9007199254740991),
  add constraint transactions_description_len check (description is null or char_length(description) <= 200),
  add constraint transactions_transfer_no_category check (kind <> 'transfer' or category_id is null);
create unique index transactions_owner_idem_uk on public.transactions (owner_id, idempotency_key)
  where idempotency_key is not null;

-- ---------------------------------------------------------------------------------------------
-- Shape validation, run at COMMIT (deferred): even a direct PostgREST write cannot leave the
-- ledger inconsistent. SECURITY DEFINER so it always sees every entry of the transaction
-- regardless of the caller's RLS; takes no user input beyond the row ids it is fired for.
-- ---------------------------------------------------------------------------------------------
create function public.ledger_check_shape(p_tx uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t record;
  n int;
  total bigint;
  zeros int;
  neg bigint[];
  pos bigint[];
  accts int;
begin
  select id, kind, amount_clp into t from public.transactions where id = p_tx;
  if not found then
    return; -- transaction deleted (entries cascade): nothing to validate
  end if;

  select count(*), coalesce(sum(amount_clp), 0), count(*) filter (where amount_clp = 0),
         coalesce(array_agg(amount_clp) filter (where amount_clp < 0), '{}'),
         coalesce(array_agg(amount_clp) filter (where amount_clp > 0), '{}'),
         count(distinct account_id)
    into n, total, zeros, neg, pos, accts
  from public.entries where transaction_id = p_tx;

  if zeros > 0 then
    raise exception 'ledger: transaction % has an entry with amount 0', p_tx using errcode = '23514';
  end if;

  if t.kind = 'income' then
    if n <> 1 or coalesce(array_length(pos, 1), 0) <> 1 or pos[1] <> t.amount_clp then
      raise exception 'ledger: income % must have exactly one entry of +amount_clp', p_tx using errcode = '23514';
    end if;
  elsif t.kind = 'expense' then
    if n <> 1 or coalesce(array_length(neg, 1), 0) <> 1 or neg[1] <> -t.amount_clp then
      raise exception 'ledger: expense % must have exactly one entry of -amount_clp', p_tx using errcode = '23514';
    end if;
  elsif t.kind = 'transfer' then
    if n <> 2 or total <> 0 or accts <> 2
       or coalesce(array_length(neg, 1), 0) <> 1 or coalesce(array_length(pos, 1), 0) <> 1
       or neg[1] <> -t.amount_clp or pos[1] <> t.amount_clp then
      raise exception 'ledger: transfer % must have exactly two entries (-amount, +amount) on two different accounts summing 0', p_tx
        using errcode = '23514';
    end if;
  end if;
end;
$$;
revoke all on function public.ledger_check_shape(uuid) from public, anon, authenticated;

create function public.ledger_shape_trigger() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'transactions' then
    perform public.ledger_check_shape(new.id);
  else
    if tg_op in ('INSERT', 'UPDATE') then
      perform public.ledger_check_shape(new.transaction_id);
    end if;
    if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.transaction_id is distinct from new.transaction_id) then
      perform public.ledger_check_shape(old.transaction_id);
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.ledger_shape_trigger() from public, anon, authenticated;

create constraint trigger transactions_shape after insert or update on public.transactions
  deferrable initially deferred for each row execute function public.ledger_shape_trigger();
create constraint trigger entries_shape after insert or update or delete on public.entries
  deferrable initially deferred for each row execute function public.ledger_shape_trigger();

-- ---------------------------------------------------------------------------------------------
-- AAL2 on DELETE (reauth-for-delete), same predicate as INSERT/UPDATE.
-- ---------------------------------------------------------------------------------------------
drop policy transactions_delete on public.transactions;
create policy transactions_delete on public.transactions for delete to authenticated
  using (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');
drop policy entries_delete on public.entries;
create policy entries_delete on public.entries for delete to authenticated
  using (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');

-- ---------------------------------------------------------------------------------------------
-- Write RPCs. SECURITY DEFINER but they act strictly as auth.uid(): AAL2 re-checked inside,
-- every referenced account/category must be owned by the caller. One call = one transaction.
-- ---------------------------------------------------------------------------------------------
create function public.ledger_assert_caller() returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'ledger: not authenticated' using errcode = '42501';
  end if;
  if coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    raise exception 'ledger: AAL2 required' using errcode = '42501';
  end if;
  return uid;
end;
$$;
revoke all on function public.ledger_assert_caller() from public, anon, authenticated;

create function public.record_movement(
  p_kind text,
  p_amount_clp bigint,
  p_account_id uuid,
  p_category_id uuid,
  p_occurred_at date,
  p_description text,
  p_idempotency_key text
) returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.ledger_assert_caller();
  tx public.transactions;
  cat_kind text;
begin
  if p_kind not in ('income', 'expense') then
    raise exception 'ledger: kind must be income or expense' using errcode = '22023';
  end if;
  if p_amount_clp is null or p_amount_clp <= 0 or p_amount_clp > 9007199254740991 then
    raise exception 'ledger: amount must be > 0 and a safe integer' using errcode = '22023';
  end if;
  if p_description is not null and char_length(p_description) > 200 then
    raise exception 'ledger: description too long (max 200)' using errcode = '22023';
  end if;
  if p_occurred_at is null then
    raise exception 'ledger: occurred_at required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.accounts where id = p_account_id and owner_id = uid) then
    raise exception 'ledger: account not found' using errcode = '42501';
  end if;
  if p_category_id is not null then
    select kind into cat_kind from public.categories where id = p_category_id and owner_id = uid;
    if not found then
      raise exception 'ledger: category not found' using errcode = '42501';
    end if;
    if cat_kind <> p_kind then
      raise exception 'ledger: category kind (%) does not match movement kind (%)', cat_kind, p_kind using errcode = '22023';
    end if;
  end if;

  insert into public.transactions (owner_id, kind, occurred_at, description, category_id, amount_clp, idempotency_key)
  values (uid, p_kind, p_occurred_at, p_description, p_category_id, p_amount_clp, p_idempotency_key)
  on conflict (owner_id, idempotency_key) where idempotency_key is not null do nothing
  returning * into tx;

  if not found then -- duplicate key: return the original ONLY if the payload is identical
    select * into tx from public.transactions where owner_id = uid and idempotency_key = p_idempotency_key;
    if tx.kind <> p_kind or tx.amount_clp <> p_amount_clp or tx.occurred_at <> p_occurred_at
       or tx.category_id is distinct from p_category_id
       or not exists (select 1 from public.entries e where e.transaction_id = tx.id and e.account_id = p_account_id) then
      raise exception 'ledger: idempotency key reused with different payload' using errcode = '23505';
    end if;
    return tx;
  end if;

  insert into public.entries (owner_id, transaction_id, account_id, amount_clp)
  values (uid, tx.id, p_account_id, case when p_kind = 'income' then p_amount_clp else -p_amount_clp end);
  return tx;
end;
$$;

create function public.record_transfer(
  p_amount_clp bigint,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_occurred_at date,
  p_description text,
  p_idempotency_key text
) returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.ledger_assert_caller();
  tx public.transactions;
begin
  if p_amount_clp is null or p_amount_clp <= 0 or p_amount_clp > 9007199254740991 then
    raise exception 'ledger: amount must be > 0 and a safe integer' using errcode = '22023';
  end if;
  if p_description is not null and char_length(p_description) > 200 then
    raise exception 'ledger: description too long (max 200)' using errcode = '22023';
  end if;
  if p_occurred_at is null then
    raise exception 'ledger: occurred_at required' using errcode = '22023';
  end if;
  if p_from_account_id is null or p_to_account_id is null or p_from_account_id = p_to_account_id then
    raise exception 'ledger: transfer needs two different accounts' using errcode = '22023';
  end if;
  if (select count(*) from public.accounts
        where id in (p_from_account_id, p_to_account_id) and owner_id = uid) <> 2 then
    raise exception 'ledger: account not found' using errcode = '42501';
  end if;

  insert into public.transactions (owner_id, kind, occurred_at, description, category_id, amount_clp, idempotency_key)
  values (uid, 'transfer', p_occurred_at, p_description, null, p_amount_clp, p_idempotency_key)
  on conflict (owner_id, idempotency_key) where idempotency_key is not null do nothing
  returning * into tx;

  if not found then
    select * into tx from public.transactions where owner_id = uid and idempotency_key = p_idempotency_key;
    if tx.kind <> 'transfer' or tx.amount_clp <> p_amount_clp or tx.occurred_at <> p_occurred_at
       or not exists (select 1 from public.entries e where e.transaction_id = tx.id and e.account_id = p_from_account_id and e.amount_clp < 0)
       or not exists (select 1 from public.entries e where e.transaction_id = tx.id and e.account_id = p_to_account_id and e.amount_clp > 0) then
      raise exception 'ledger: idempotency key reused with different payload' using errcode = '23505';
    end if;
    return tx;
  end if;

  insert into public.entries (owner_id, transaction_id, account_id, amount_clp)
  values (uid, tx.id, p_from_account_id, -p_amount_clp), (uid, tx.id, p_to_account_id, p_amount_clp);
  return tx;
end;
$$;

revoke all on function public.record_movement(text, bigint, uuid, uuid, date, text, text) from public, anon, authenticated;
revoke all on function public.record_transfer(bigint, uuid, uuid, date, text, text) from public, anon, authenticated;
grant execute on function public.record_movement(text, bigint, uuid, uuid, date, text, text) to authenticated;
grant execute on function public.record_transfer(bigint, uuid, uuid, date, text, text) to authenticated;

-- Monthly income/expense aggregates in SQL (no PostgREST row cap). SECURITY INVOKER: RLS scopes
-- to the caller. Transfers are never counted.
create function public.monthly_flow(p_from date, p_to date)
returns table (month date, income_clp bigint, expense_clp bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select date_trunc('month', t.occurred_at)::date as month,
         coalesce(sum(t.amount_clp) filter (where t.kind = 'income'), 0)::bigint,
         coalesce(sum(t.amount_clp) filter (where t.kind = 'expense'), 0)::bigint
  from public.transactions t
  where t.kind in ('income', 'expense') and t.owner_id = auth.uid()
    and t.occurred_at >= p_from and t.occurred_at < p_to
  group by 1 order by 1;
$$;
revoke all on function public.monthly_flow(date, date) from public, anon, authenticated;
grant execute on function public.monthly_flow(date, date) to authenticated;
