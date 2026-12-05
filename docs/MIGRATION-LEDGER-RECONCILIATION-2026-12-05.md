# Air Logistic Migration Ledger Reconciliation

**Audit date:** 2026-12-05  
**Scope:** Air Logistic only; read-only audit of the production migration ledger and the `main` branch migration directory.

## Findings

- Supabase `supabase_migrations.schema_migrations`: **31** applied ledger entries.
- `main/supabase/migrations`: **17** SQL files.
- **22 database version identifiers** have no same-version SQL file in the repository.
- **8 repository version identifiers** are not present in the current database ledger.
- A source comparison found **10 exact source matches** between the database ledger and repository files; **21 database migration sources** did not have an exact source match in the repository.

This is migration-history drift. It does **not** by itself prove that the live schema is wrong or that every unmatched file should be applied.

## Database ledger versions without a same-version GitHub file

| Version | Recorded migration name |
|---|---|
| 20261109073310 | secure_identity_documents_private_storage |
| 20261109082810 | restrict_identity_grace_approval_to_abu_rizq |
| 20261109084255 | restrict_identity_document_view_to_abu_rizq |
| 20261109084308 | preserve_own_identity_document_access |
| 20261110040508 | add_missing_foreign_key_indexes |
| 20261110040526 | add_identity_owner_lookup_indexes |
| 20261110050209 | owner_only_admin_controls |
| 20261110051139 | owner_only_app_diagnostics |
| 20261110051237 | optimize_owner_diagnostics_access |
| 20261110054914 | backup_download_approval_workflow |
| 20261110060829 | index_backup_requests_and_merge_update_policies |
| 20261110061527 | tighten_identity_table_grants |
| 20261112001222 | add_secure_push_subscriptions |
| 20261112043827 | secure_air_logistic_vapid_secret_access |
| 20261113081345 | add_delivery_proof_and_shared_runtime_diagnostics |
| 20261113081818 | require_active_profile_for_delivery_proof_upload |
| 20261113082125 | audit_delivery_proof_creation |
| 20261113083236 | index_delivery_proof_recorded_by_foreign_key |
| 20261113083438 | tighten_delivery_proof_path_and_gps_integrity |
| 20261113225400 | allow_users_to_delete_own_notifications |
| 20261126044010 | air_owner_readonly_financial_bridge_auth |
| 20261126044219 | remove_unused_air_owner_bridge_token_rpc |

## GitHub migration files whose version is not in the database ledger

- `20261109092900_secure_identity_documents_private_storage.sql`
- `20261109094000_add_identity_15_day_grace_requests.sql`
- `20261109101500_restrict_identity_grace_approval_to_abu_rizq.sql`
- `20261109120000_restrict_identity_document_view_to_abu_rizq.sql`
- `20261109120100_preserve_own_identity_document_access.sql`
- `20261110070000_add_missing_foreign_key_indexes.sql`
- `20261110071000_add_identity_owner_lookup_indexes.sql`
- `20261110113000_owner_only_app_diagnostics.sql`

## Safe reconciliation protocol

1. Preserve the current production ledger and schema as read-only evidence.
2. Establish and verify a restorable backup before any schema change.
3. Compare each ledger SQL source against the live schema, policies, grants, triggers, and indexes.
4. Reconstruct missing source as a non-executable recovery archive outside `supabase/migrations` first.
5. Test the canonical migration history against an isolated staging database.
6. Only after staging is consistent, propose a separately reviewed migration-history correction.

## Explicit non-actions

- No migration was executed, reapplied, rolled back, renamed, or deleted.
- No production schema, auth setting, storage bucket, secret, Edge Function, or data row was changed.
- No ABO RIZQ project, database, function, credential, configuration, or integration was accessed or changed.
- This report is documentation only; the recovery sources are not placed in the executable migrations directory.
