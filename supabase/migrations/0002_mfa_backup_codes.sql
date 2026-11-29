-- MFA backup codes. Only SHA-256 hashes are stored (never plaintext).
-- Same RLS pattern as 0001: ENABLE+FORCE RLS, deny by default, owner-only.
-- Writes additionally require an AAL2 session (second factor already proven), so a
-- password-only AAL1 session cannot mint or wipe recovery codes.
-- No client-facing DELETE; regeneration invalidates old codes via used_at.

create table public.mfa_backup_codes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (owner_id, code_hash)
);
create index mfa_backup_codes_owner_id_idx on public.mfa_backup_codes (owner_id);

alter table public.mfa_backup_codes enable row level security;
alter table public.mfa_backup_codes force row level security;

revoke all on public.mfa_backup_codes from anon, public;
revoke all on public.mfa_backup_codes from authenticated;
grant select, insert on public.mfa_backup_codes to authenticated;
-- Only used_at may be updated by clients (code_hash/owner_id are immutable).
grant update (used_at) on public.mfa_backup_codes to authenticated;

create policy mfa_backup_codes_select on public.mfa_backup_codes for select to authenticated
  using (owner_id = auth.uid());
create policy mfa_backup_codes_insert on public.mfa_backup_codes for insert to authenticated
  with check (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');
create policy mfa_backup_codes_update on public.mfa_backup_codes for update to authenticated
  using (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2')
  with check (owner_id = auth.uid() and (auth.jwt() ->> 'aal') = 'aal2');

-- A spent code can never be revived; code_hash/owner_id never change (defense in depth
-- on top of the column grant, also covers privileged roles).
create function public.mfa_backup_codes_guard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.code_hash is distinct from old.code_hash or new.owner_id is distinct from old.owner_id then
    raise exception 'mfa_backup_codes: code_hash/owner_id are immutable';
  end if;
  if old.used_at is not null and new.used_at is distinct from old.used_at then
    raise exception 'mfa_backup_codes: a used code cannot be changed or revived';
  end if;
  return new;
end;
$$;
create trigger mfa_backup_codes_guard before update on public.mfa_backup_codes
  for each row execute function public.mfa_backup_codes_guard();

-- Atomic regeneration: invalidate unused codes + insert the new hashes in ONE transaction.
-- SECURITY INVOKER (default) so RLS (owner + AAL2) still applies; any failure rolls back
-- everything, so the owner is never left with zero valid codes. The advisory lock
-- serialises concurrent regenerations per user (last one wins; never two active sets).
create function public.regenerate_mfa_backup_codes(p_hashes text[]) returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('mfa_backup_codes:' || auth.uid()::text, 0));
  update public.mfa_backup_codes set used_at = now() where used_at is null;
  insert into public.mfa_backup_codes (code_hash)
    select unnest(p_hashes);
end;
$$;
revoke all on function public.regenerate_mfa_backup_codes(text[]) from public, anon;
grant execute on function public.regenerate_mfa_backup_codes(text[]) to authenticated;
