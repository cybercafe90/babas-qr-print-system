# Dedicated database recovery and migration provenance

## Scope and safety

This document describes the dedicated QR Printing Supabase project only. It does not authorize changes to the existing `babacybercafe.in` production database. Never reset or replay migrations against the live dedicated project as a shortcut to restore Git history.

## Migration ledger

The dedicated database currently reports 28 applied migrations. The first 15 historical migration SQL source files are still missing from Git history. Their version numbers and names are preserved in the live Supabase migration ledger, but the original SQL must not be fabricated.

The later tracked migrations cover UPI verification, invite-only shop creation, retention, one-default-printer enforcement, Vault-backed cleanup authentication, platform admin/subscriptions, website-controlled printer pairing, indexes, the previous shop-claim workaround, RLS recursion repair, tenant-safe shop provisioning, private membership helpers and separate printer pairing/heartbeat state.

The later migrations are stored under `supabase/migrations/` in the pairing feature branch. The last applied migrations are:

- `20261230110314_harden_shop_provisioning_and_pairing`
- `20261230110845_move_membership_helpers_to_private_schema`
- `20261230173000_track_printer_pairing_and_heartbeat`

The old `claim_existing_shop_for_invited_user()` helper has been dropped. Shop creation now requires trusted invitation metadata and creates the shop, owner membership, print mode and UPI settings atomically.

## Current database security model

- Public application tables have RLS enabled.
- `print-documents` is a private Supabase Storage bucket.
- Membership helpers are in the non-API `private` schema. Public table policies and Storage object policies call those helpers.
- The private helpers are SECURITY DEFINER with an empty search path. Authenticated users have only the required schema usage and function execute privileges; anon does not.
- Printer pairing codes and IP rate-limit rows have RLS enabled with no client policies. They are service-role-only.
- Cash confirmation, manual queueing, UPI verification and invite-only shop creation remain authenticated SECURITY DEFINER RPCs. Each checks the current identity and shop-level permission or invitation claim.
- The pairing-code consumer locks the one-time code row, validates an active device, stores the new token hash and only then marks the code consumed.

An authenticated RLS smoke test passed after the helper migration: the platform admin could see the one BABA'S CYBER CAFE shop and its four configured print-price rows; the private admin helper returned true for that shop.

## Current tenant records

- BABA'S CYBER CAFE: active, manual mode, 24-hour document retention, two owner memberships, four A4 price rows and one registered default Brother DCP-T226 device.
- TEST DEMO: one owner membership and no printer. This troubleshooting record was intentionally preserved; do not delete it without explicit approval.
- The Brother device has not yet completed pairing: `paired_at` and `last_seen_at` are null. Customer job creation now requires a successful pairing and heartbeat within 90 seconds.

## Fresh-environment recovery

A reproducible clean environment still requires a reviewed reconstructed baseline because the first 15 source migrations are missing.

1. Export the complete application-owned schema from the dedicated project, including tables, indexes, constraints, enums, triggers, functions, grants, RLS policies, Storage policies and bucket configuration.
2. Review the export to exclude secrets, user data and provider-managed objects.
3. Label the result clearly as a reconstructed baseline, not the original historical migration sequence.
4. Apply it to a disposable Supabase project in the same region/version family.
5. Validate tenant isolation, public denial, customer upload, payment transitions, printer pairing, retention and shop onboarding.
6. Only after clean-project validation should the reconstructed baseline be used for future new environments.

Never fabricate missing SQL, reset the live project, or replay old migrations merely to make the ledger look complete.
