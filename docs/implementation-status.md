# Implementation status

## Development branch

All work is committed to `feat/qr-printing-platform`. PR #1 remains a draft against `main`.

- Next.js App Router customer QR upload, private status tracking, shop login/dashboard, owner pricing, UPI/UTR and cash workflows.
- Supabase backend uses a dedicated project in ap-south-1. The existing BABA public website and its production Supabase project are separate.
- The Windows print engine is a self-contained .NET 8 win-x64 executable. It renders PDF/JPG/PNG internally and submits jobs to the Windows spooler.
- The Windows installer pipeline bundles the engine, a checksum-verified Node.js 22 runtime, and the Node-based agent into one BABA setup executable. The installer and engine were successfully built in GitHub Actions run 52684745176.
- The setup wizard discovers installed Windows printers and encrypts the 64-character agent token with Windows DPAPI for the current Windows user. The agent starts in that user's interactive session at sign-in; it is not a Windows service.
- Manual duplex uses an operator prompt between front and reverse passes. The actual Brother DCP-T226 reload orientation has not yet been physically tested.
- Cloudflare Workers deployment configuration uses OpenNext for the existing Next.js 15 application. A CI-only build and Wrangler dry-run are being added; no Worker has been deployed.
- Customer print payments use manual UPI/UTR verification or cash. Existing Razorpay credentials remain reserved for shop-owner subscriptions and are not used for customer print jobs.
- Admin route remains disabled until platform-admin RBAC is implemented and verified.

## Dedicated Supabase environment — observed state

- Project `babas-printing-system` is active and healthy in `ap-south-1`.
- Eight public application tables have RLS enabled.
- The `print-documents` storage bucket is private. Authenticated shop members can read documents for their shop; shop admins can delete their shop's documents.
- The deployed `print-control` Edge Function is version 11 with `verify_jwt=false`; the function performs explicit user-token verification for staff actions, private status-token checks for customer actions, and device-token checks for agent actions. This deployed function is older than the current branch source.
- Fifteen migrations are currently recorded in the dedicated database. Their original SQL source files are missing from the repository; a read-only provenance and recovery report is in `docs/database-recovery.md`. Do not invent the original files or replay migrations to repair repository history.
- The four newer branch migrations for UPI verification/unique UTR, invited-owner shop creation, retention tracking and one-default-printer enforcement are not applied. The currently deployed shop-creation function still lacks the trusted invitation-claim check; public shop onboarding must remain disabled until the invited-owner migration is reviewed and applied.
- No scheduled document-retention cleanup is configured. Expired documents are therefore not yet guaranteed to be automatically deleted.
- The live project currently has no shop records; the first owner/shop onboarding cannot complete until the invited-owner migration is applied and the first owner is provisioned.

## CI status

- Windows print-engine compilation: passed.
- Single-file Windows installer compilation and artifact upload: passed in run 52680857055.
- Next.js typecheck, Deno Edge Function typecheck and production build: passed in run 52680857055.
- Cloudflare OpenNext build and both Wrangler dry-runs: passed in run 52684745176.

## Remaining release blockers

1. Recover a reproducible database baseline for fresh environments from a complete schema, policy, function, grant and storage export; validate it on a disposable project. See `docs/database-recovery.md`.
2. Review the current branch Edge Function source, deploy it to the dedicated printing project, and verify every customer, staff and agent action end-to-end.
3. Apply the invited-owner and UPI-verification migrations to the dedicated project only after a reviewed migration plan and explicit deployment approval.
4. Provision the first owner through trusted server-side `app_metadata.shop_owner_invited=true`; never accept this claim from browser-controlled user metadata.
5. Implement and schedule document retention cleanup, including cancellation of abandoned jobs, storage deletion, and audit records.
6. Complete platform-admin RBAC using a server-controlled role source.
7. Complete a tenant-isolation, storage-policy, UTR-uniqueness and payment-state acceptance test suite.
8. Add safe recovery for interrupted print jobs without silently duplicating paper output.
9. Physically test the installer on the Windows 11 shop PC and Brother DCP-T226: A4 B/W, colour, copies, manual duplex/reload orientation, offline recovery, restart recovery and temporary-file cleanup.
10. Verify and package complete third-party license notices for the resolved PDFium and Node.js binaries. The current notice file is only an inventory, not the complete license texts.
11. Code-sign the Windows installer before broad public distribution; the current CI artifact is unsigned and may trigger Windows SmartScreen warnings.
12. Complete pilot acceptance with ten Android devices and one shop before public multi-tenant onboarding.

## Deployment boundary

No merge to `main`, production website change, Cloudflare Worker deployment, DNS/custom-domain change, Supabase Edge Function deployment, or application of pending database migrations has been performed. The existing `babacybercafe` Cloudflare Pages project and existing production Supabase project remain untouched.
