# Security notes

## Known gaps / deferred

- **Backup-code recovery is not wired (deferred to a later security plan).** `redeemBackupCode` and the
  `mfa_backup_codes` RLS policies require AAL2, but a backup code is needed when the owner is only AAL1
  (lost TOTP). Codes can be generated and stored, but cannot yet be used to recover; `redeemBackupCode` is
  only exercised in tests. Recovery needs a server-side AAL1 admin path, to be designed later.
- **MFA bootstrap window.** A password-only owner with no verified factor can enroll the first TOTP factor
  and reach AAL2. Mitigated by disabled signup (only the owner account exists) and the forced `/verify` step.

## Owner identity & notifications

- The single authorized owner is defined **only** by the `OWNER_EMAIL` environment variable, validated
  server-side by the allowlist (`assertIsOwner`). The real address is never committed to the repository or
  shipped to the frontend — set it per environment (local `.env.local`, and the production host's secrets).
  Committed files (`.env.example`, CI, tests) use the neutral fixture `owner@example.com`.
- All owner-facing security messages — **security notifications, access/login alerts, password-change
  confirmations, and account-recovery** — must be addressed to `OWNER_EMAIL`. The address is routed to the
  owner's mailbox via Cloudflare Email Routing.
- **Not yet built (later plan):** there is no notification/alert delivery system in the current codebase.
  When it is implemented it must use `OWNER_EMAIL` as the sole recipient; no separate recipient configuration
  should be introduced.
