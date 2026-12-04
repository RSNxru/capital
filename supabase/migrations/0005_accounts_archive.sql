-- Soft-archive + institution for accounts. balance_clp stays trigger-derived (0003).
alter table public.accounts add column archived_at timestamptz null;
alter table public.accounts add column institution text null;
alter table public.accounts add constraint accounts_institution_len check (institution is null or char_length(institution) <= 80);
