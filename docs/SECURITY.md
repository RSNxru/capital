# Security notes

## Known gaps / deferred

- **Backup-code recovery is not wired (deferred to a later security plan).** `redeemBackupCode` and the
  `mfa_backup_codes` RLS policies require AAL2, but a backup code is needed when the owner is only AAL1
  (lost TOTP). Codes can be generated and stored, but cannot yet be used to recover; `redeemBackupCode` is
  only exercised in tests. Recovery needs a server-side AAL1 admin path, to be designed later.
- **MFA bootstrap window.** A password-only owner with no verified factor can enroll the first TOTP factor
  and reach AAL2. Mitigated by disabled signup (only the owner account exists) and the forced `/verify` step.
