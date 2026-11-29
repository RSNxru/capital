-- MFA backup codes. Only SHA-256 hashes are stored (never plaintext).
-- Same RLS pattern as 0001: ENABLE+FORCE RLS, deny by default, owner-only.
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
grant select, insert, update on public.mfa_backup_codes to authenticated;

create policy mfa_backup_codes_select on public.mfa_backup_codes for select to authenticated
  using (owner_id = auth.uid());
create policy mfa_backup_codes_insert on public.mfa_backup_codes for insert to authenticated
  with check (owner_id = auth.uid());
create policy mfa_backup_codes_update on public.mfa_backup_codes for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
