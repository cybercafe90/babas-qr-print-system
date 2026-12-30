# Implementation status

## Committed on feat/qr-printing-platform

- Next.js App Router shell and responsive mobile-first UI.
- Customer QR upload flow with private signed upload, server-side file verification, page counting and price calculation.
- Customer status lookup using job ID plus private status token.
- Customer UPI/UTR submission flow (source committed; requires the matching Edge Function deployment and SQL migration).
- Supabase email/password staff sign-in and tenant-scoped shop dashboard.
- Shop-side cash confirmation, manual queueing, and UPI verification controls (verification requires the migration below).
- Admin route intentionally exposes no privileged operations until platform-admin RBAC is verified.
- First-owner shop setup with QR generation, owner-managed pricing, UPI details, and printer setup wizard for paper sizes, colour and duplex capabilities.
- Shop owners configure all four A4 print rates in the dashboard; onboarding applies no default prices.
- Native Windows x64 print-engine source added under `engine/`: PDFium-based PDF rendering, JPG/PNG rendering, Windows spooler submission, installed-printer enumeration, page/copy handling, driver paper checks, colour checks, automatic-duplex capability checks, and operator-guided manual duplex. The Windows agent now passes the engine's paper identifier directly. Windows CI publishes a self-contained engine artifact. This source is not yet a verified executable until the Windows workflow passes and the Brother DCP-T226 is physically tested. PDFium package licensing/notices must ship with the installer.
- Dedicated Supabase Edge Function source committed with token-protected job finalization, manual UPI submission, admin UPI verification RPC call, and explicit origin allowlisting.
- SQL migration committed for atomic UPI verification and unique UTR enforcement.
- Environment template, documentation, and CI workflow.

## Backend currently verified

- Dedicated Supabase project is active in ap-south-1.
- Seven public business tables have RLS enabled.
- The `print-documents` bucket is private, with shop-member read and shop-admin delete policies; signed uploads/downloads are issued by the service-side Edge Function.
- Edge Function `print-control` is active at version 11. The newer source in this repository has **not** been deployed.
- Printer job-claim RPC is restricted to `service_role`.
- Cash confirmation, shop creation and manual queue SECURITY DEFINER functions require `auth.uid()` and shop-admin membership. Supabase advisors flag these as callable SECURITY DEFINER functions for authenticated users; this is intentional but requires periodic review.
- `print_request_limits` has RLS enabled and no client policies, as intended for service-role-only rate-limit access.
- No `pg_cron` or `pg_net` extension is installed. Automatic document-retention cleanup is not scheduled yet.

## Release blockers

1. Complete the one-file installer: bundle the Node runtime, agent, native print engine, configuration wizard, secure local token storage, and signed update mechanism. The current Node-based agent still requires a bundled runtime; do not require the shop owner to install Node separately.\n2. Deploy and test the new Edge Function source in the dedicated printing project.
3. Apply and verify `20261230000100_verify_upi_payment.sql` before enabling UPI verification.
4. Apply `20261230000200_restrict_shop_creation_to_invited_owners.sql` and provision the first owner with trusted `app_metadata.shop_owner_invited=true`.
5. Configure a scheduled cleanup service to delete expired document objects and record deletion status; do not delete storage rows directly with SQL.
6. Complete platform-admin RBAC using a server-controlled role source.
7. Review and test CORS with exact local/preview origins; never use wildcard origin access.
8. Finish agent retry/recovery and safe printer capability checks; test Brother DCP-T226 manual duplex driver prompts, colour and paper handling.
9. Extend owner pricing management to additional paper sizes and service types where enabled.
10. Verify automatic/manual workflows, actual Brother DCP-T226 printing, duplex, colour, copy count, offline recovery and restart recovery.
11. Add automated unit/integration tests and run a clean install, TypeScript check and production build.
12. Complete tenant-isolation, payment, storage-retention and 10-Android-device acceptance tests.

## Deployment boundary

No Edge Function deployment, database migration application, Cloudflare deployment, DNS change, production merge, or modification of the existing public website has been performed.
