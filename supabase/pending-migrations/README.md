# Pending migration review

These SQL files were present in the previous `supabase/migrations` directory but their migration version IDs are not recorded in the Air Logistic production project's `supabase_migrations.schema_migrations` ledger as of 2026-12-05.

They are preserved here for review only. They are intentionally outside the active Supabase CLI migration directory and **must not be applied automatically**.

Some files have the same descriptive name as an already-applied migration but use a different version and/or SQL body. Compare them against the canonical, applied migration files under `supabase/migrations/` and the live schema before deciding whether any are needed.

No SQL from this directory was executed as part of this reconciliation.
