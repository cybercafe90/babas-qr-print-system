# Dedicated database recovery and migration provenance

## Scope and safety

This document records read-only observations from the dedicated Supabase project `fmiqysvprfjasdonvvlh` on 2026-12-30. It does not authorize or perform database changes. The existing public website and its production Supabase project are outside this system.

## Migration provenance finding

The dedicated database reports these 15 applied migrations:

| Version | Migration |
|---|---|
| 20261229180215 | initial_multitenant_printing_schema |
| 20261229180819 | shop_printer_modes_and_cash_workflow |
| 20261229180834 | private_print_document_storage |
| 20261229180850 | fix_audit_log_function_columns |
| 20261229180902 | atomic_printer_job_claim |
| 20261229180914 | manual_print_queue_action |
| 20261229181536 | harden_print_job_and_payment_mutations |
| 20261229181923 | split_admin_policies_and_protect_shop_owner_role |
| 20261229182010 | enforce_unique_shop_qr_and_print_price_rows |
| 20261229182210 | remove_redundant_unique_indexes |
| 20261229182258 | require_verified_upload_before_cash_confirmation |
| 20261229182330 | remove_duplicate_printer_index |
| 20261229183009 | customer_job_status_access |
| 20261229183105 | duplex_sheet_pricing |
| 20261229183351 | public_upload_rate_limiting |

The repository currently contains only four later migration files (20261230000100 through 20261230000400). The original 15 SQL source files are not present in the repository, and the GitHub commit history does not contain a migration directory history from which they can be recovered. The database migration ledger records versions and names, not the original SQL text.

**Do not fabricate the missing historical migration files or mark a reconstructed snapshot as if it were the original migration history.** Before a fresh environment can be provisioned reproducibly, create a reviewed baseline migration from a complete schema/policy/function/storage export, validate it against a clean disposable Supabase project, and document that it is a reconstructed baseline. Preserve the existing project's migration ledger; do not reset or replay migrations against it.

## Observed public application schema

Eight public application tables were found, all with RLS enabled:

- `shops`: tenant identity, owner UUID, slug, active flag, manual/automatic print mode, timezone and document-retention window.
- `shop_members`: tenant membership and owner/admin/operator roles.
- `printer_devices`: tenant printer registration, SHA-256 token hash, capabilities, active/default flags and heartbeat.
- `print_prices`: tenant price rows keyed by paper size, colour mode and sides; supports per-page/per-sheet pricing.
- `print_jobs`: uploaded document metadata, tenant/printer binding, print options, payment/print status and customer status-token hash.
- `print_payments`: one payment row per job, cash/manual-UPI/gateway methods, verification metadata and provider identifiers.
- `print_audit_log`: tenant-scoped audit events.
- `print_request_limits`: hashed-IP request counters for upload rate limiting.

Observed enums:
- `shop_role`: owner, admin, operator.
- `print_job_status`: uploaded, awaiting_payment, paid, queued, printing, completed, failed, cancelled, refunded.
- `payment_status`: pending, submitted, verified, failed, refunded.

Observed key invariants include a unique shop slug, unique shop/printer device name, unique shop/price tuple, one payment per job, unique non-null provider IDs, a partial unique customer status-token hash, and one default printer per shop. Job and payment amount/count checks are present in the live schema. The storage bucket `print-documents` is private.

## Observed database functions

The public schema currently exposes:
- `is_shop_member(uuid)` and `is_shop_admin(uuid)` for membership checks.
- `claim_next_print_job(text)` for atomic printer queue claims using row locking and `SKIP LOCKED`.
- `queue_manual_print(uuid)` for paid jobs in manual mode.
- `confirm_cash_payment(uuid)` for shop-admin cash confirmation.
- `consume_print_upload_rate_limit(text, integer, integer)` for atomic IP-window counters.
- `create_shop_for_current_user(text, text)` for owner/shop creation.

## Release-critical observations

1. The currently deployed `create_shop_for_current_user` definition does **not** enforce the invitation claim. The branch contains migration `20261230000200_restrict_shop_creation_to_invited_owners.sql`, which checks trusted `app_metadata.shop_owner_invited=true` and revokes public/anon execution. It is not applied to the dedicated project. Do not enable public shop onboarding until that migration is reviewed and applied under an approved deployment window.
2. Branch migration `20261230000100_verify_upi_payment.sql` adds unique manual-UPI UTR enforcement and atomic payment verification. It is not applied.
3. The retention-tracking and one-default-printer migrations in the branch are not applied.
4. A database schema snapshot alone is not enough to recreate the environment. A clean baseline must also include every RLS policy, storage policy, function owner/grant, sequence, trigger, extension dependency, check/foreign-key constraint, and storage bucket definition.
5. Before applying any migration, compare the clean-project baseline with the dedicated project's actual schema and migration ledger. Never re-run a historical migration on the existing project merely to fill missing repository files.

## Required recovery procedure

1. Export the full dedicated-project schema and policies using a trusted Supabase schema dump or equivalent read-only catalog export.
2. Review the export for secrets, user data, auth internals and provider-managed objects; include only application-owned objects.
3. Build a single clearly labelled reconstructed baseline for new environments, retaining the current schema's exact constraints, indexes, functions, grants, RLS and storage policies.
4. Validate that baseline on a disposable project in the same region/version family. Run tenant-isolation and unauthenticated-access tests.
5. Add the four pending branch migrations after the baseline and test their forward application on the disposable project.
6. Only then schedule a separate, approved deployment plan for the dedicated project. No production migration should be run as part of recovery documentation work.
