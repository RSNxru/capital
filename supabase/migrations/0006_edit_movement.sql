-- Edit an income/expense movement: ONE transaction that deletes the old transaction (entries cascade,
-- balances follow via the entries trigger) and re-creates it through record_movement, so every edit
-- (amount / account / category / date / description / kind) goes through the same shape-checked path.
-- The old idempotency key is freed by the delete and carried over to the new row.
create function public.edit_movement(
  p_transaction_id uuid,
  p_kind text,
  p_amount_clp bigint,
  p_account_id uuid,
  p_category_id uuid,
  p_occurred_at date,
  p_description text
) returns public.transactions
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := public.ledger_assert_caller(); -- authenticated + AAL2
  old public.transactions;
  tx public.transactions;
begin
  select * into old from public.transactions where id = p_transaction_id and owner_id = uid for update;
  if not found then
    raise exception 'ledger: transaction not found' using errcode = '42501';
  end if;
  if old.kind not in ('income', 'expense') then
    raise exception 'ledger: only income/expense can be edited' using errcode = '22023';
  end if;

  delete from public.transactions where id = old.id and owner_id = uid; -- entries cascade

  -- Any validation failure inside record_movement aborts the whole call, so the delete rolls back.
  tx := public.record_movement(
    p_kind, p_amount_clp, p_account_id, p_category_id, p_occurred_at, p_description, old.idempotency_key
  );
  return tx;
end;
$$;

revoke all on function public.edit_movement(uuid, text, bigint, uuid, uuid, date, text) from public, anon, authenticated;
grant execute on function public.edit_movement(uuid, text, bigint, uuid, uuid, date, text) to authenticated;
