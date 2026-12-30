# Implementation status

## Current deployment boundary

- The dedicated QR project uses Supabase project `fmiqysvprfjasdonvvlh` and Cloudflare account `7581a73fca8b6e8ab005c7696112f479`.
- The existing `babacybercafe.in` website, its production Supabase project, Pages project and Worker `cybercafe12` remain untouched.
- PR #1 remains a draft. No merge to `main` has occurred.

## Application and print engine

- Next.js App Router customer QR upload, private status tracking, shop login/dashboard, owner pricing, manual UPI/UTR and cash workflows are implemented on `feat/qr-printing-platform`.
- The Windows print engine is a self-contained .NET 8 win-x64 executable. It renders PDF/JPG/PNG internally and submits jobs to the Windows spooler.
- The Windows installer pipeline bundles the engine, Node.js 22 runtime and Node-based agent. The setup wizard discovers installed printers and encrypts the agent token with Windows DPAPI for the current Windows user.
- The agent runs in the interactive Windows user session, not as a Windows service.
- Manual duplex requires an operator prompt. Brother DCP-T226 reload orientation has not been physically tested.
- The admin route intentionally remains disabled until platform-admin RBAC is implemented and verified.

## Dedicated Supabase state

- Project is active in `ap-south-1`.
- Eight public application tables have RLS enabled; `print-documents` is private.
- Twenty migrations are recorded in the dedicated database. The latest five branch migration files now match the applied ledger versions:
  - `20261230052658_verify_upi_payment.sql`
  - `20261230052702_restrict_shop_creation_to_invited_owners.sql`
  - `20261230052705_document_retention_tracking.sql`
  - `20261230052708_one_default_printer_per_shop.sql`
  - `20261230053411_secure_retention_worker_auth.sql`
- The original first 15 migration SQL source files remain missing from Git history. `docs/database-recovery.md` documents this; do not fabricate them or replay them against the live project. A reviewed reconstructed baseline is still needed for fresh-environment reproducibility.
- `print-control` is deployed as version 12 with `verify_jwt=false`; it performs explicit token checks for staff, customers and printer agents.
- `print-cleanup` is deployed as version 2 with `verify_jwt=false`. It checks a random 64-character credential against a Supabase Vault secret through a service-role-only SQL function. The secret itself remains encrypted in Vault.
- The cleanup function skips documents belonging to jobs currently in `printing`, to avoid removing a file while a printer agent is processing it.
- There are currently zero Auth users, zero shops and zero print jobs. The first owner must be invited and provisioned before the pilot can operate.

## Dedicated Cloudflare state

- Existing Worker `cybercafe12` was not changed.
- Worker `baba-print-retention` has been uploaded with the Supabase URL and public publishable key. Its secret binding `PRINT_CLEANUP_SECRET` has not yet been configured, and its hourly Cron Trigger has intentionally not been enabled until that secret is installed.
- Worker `babas-qr-print-system` exists as an isolated 503 deployment-pending stub with no public route.
- `print.babacybercafe.in` has no DNS record or Worker custom domain yet.
- `wrangler.jsonc` deploys only the named QR Worker and keeps `workers_dev=false`. Custom-domain attachment will be performed separately after the real application deployment.

## CI and release status

- The latest full validation includes Next.js typecheck/build, Deno Edge Function checks, Windows print-engine compilation, installer build, OpenNext Cloudflare build and Wrangler dry-runs.
- The deploy job currently fails because GitHub Actions does not have the repository secret `CLOUDFLARE_API_TOKEN`. Exact setup instructions are in `docs/deployment.md`.
- The deployment token should be scoped to the existing Worker `babas-qr-print-system` with the **Editor** role under **Specified Workers**. It must not have broad access to `cybercafe12`.
- The public subdomain, first shop owner, retention secret/Cron and physical printer pilot remain release blockers.

## Required final acceptance

1. Add the scoped GitHub Actions Cloudflare token and rerun the failed deploy job.
2. Verify the deployed application Worker, then attach `print.babacybercafe.in` as its custom domain and verify TLS/DNS.
3. Add the Vault-generated `PRINT_CLEANUP_SECRET` to `baba-print-retention`; only then enable its hourly Cron Trigger.
4. Invite the first owner with trusted `app_metadata.shop_owner_invited=true`; never use browser-controlled `user_metadata`.
5. Create BABA'S CYBER CAFE with manual/staff-approved printing, then configure shop-specific prices and UPI details.
6. Run tenant-isolation, upload, UTR uniqueness, cash verification, private storage, retention and duplicate-print tests.
7. Install the Windows agent and physically test Brother DCP-T226 A4 B/W, colour, copies, manual duplex, offline recovery, restart recovery and temporary-file cleanup.
8. Complete one-shop / ten-Android-phone pilot acceptance before enabling broad multi-tenant onboarding.
9. Complete the missing historical migration baseline, full third-party license texts and installer code-signing before general public distribution.
