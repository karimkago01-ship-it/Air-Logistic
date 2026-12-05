# Air Logistic migration reconciliation

**Reference date:** 2026-12-05  
**Scope:** Air Logistic repository and its own Supabase project only.

## Reconciliation result

- Supabase production migration ledger contains 31 applied migration versions.
- The previous repository migration directory contained only 17 SQL files.
- The 22 applied migration sources absent from GitHub have been restored from the exact `statements` stored in `supabase_migrations.schema_migrations`.
- The 8 repository SQL files whose version identifiers were not present in the production migration ledger were preserved under `supabase/pending-migrations/`, outside the active Supabase CLI migration directory.
- The active migration directory is intended to contain only the 31 versioned files represented in the production ledger.

## Safety

- No migration was executed.
- No production schema, table, record, policy, trigger, extension, secret, Auth setting, or Storage object was changed.
- No migration file was deleted from the repository; the 8 untracked candidates were moved to a review-only directory and preserved unchanged.
- The pending files may contain later edits or intended changes. Compare them against the canonical applied files and live schema before promotion.
- Do not run `supabase db push` against production until a separate staging/backup validation confirms the exact migration set and resulting diff.
- The Air Logistic financial summary Edge Function and its existing owner-session integration were not changed by this reconciliation.

## Required next validation

1. Verify the active migration folder contains exactly 31 files and every version matches the production ledger.
2. Test a clean clone/branch against a disposable staging database.
3. Compare all 8 pending candidates to the canonical applied migrations and current schema.
4. Confirm a restorable backup before any production deployment.
