# BABA'S CYBER CAFE — QR Printing System

A separate multi-tenant QR document-printing platform for photocopy and CSC shops.

## Project boundary

- Repository: `cybercafe90/babas-qr-print-system`
- Development branch: `feat/qr-printing-platform`
- First pilot: BABA'S CYBER CAFE (one shop)
- Intended domain: `https://print.babacybercafe.in`
- Existing `babacybercafe.in` website, `cybercafe12` repository, production Cloudflare Pages project, and production Supabase project are strictly out of scope.

## Current implementation

- Next.js App Router application shell with responsive mobile-first styles.
- Public landing page and shop QR route `/s/[slug]`.
- Customer upload flow for PDF/JPG/PNG, signed private upload, server-side file verification, page count and server-calculated pricing.
- Private job status lookup using an unguessable customer token.
- Supabase Auth staff sign-in and tenant-scoped shop dashboard.
- Admin route is intentionally disabled pending platform-admin RBAC.
- Windows print agent is designed to ship with the bundled BABA Print Engine; shop owners will not install SumatraPDF or a separate PDF utility. The engine and signed installer remain release blockers.

## Backend

Dedicated Supabase project: `babas-printing-system` (`fmiqysvprfjasdonvvlh`, ap-south-1). It has the initial multi-tenant schema, RLS enabled on public tables, private `print-documents` storage, and the `print-control` Edge Function.

Never place a Supabase service-role key, printer agent token, or other secret in browser code or a `NEXT_PUBLIC_*` variable.

## Local setup

1. Install Node.js 20 LTS or later.
2. Copy `.env.example` to `.env.local`.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` using the dedicated printing Supabase project's API settings.
4. Run `npm install`, then `npm run dev`.
5. Open `http://localhost:3000`.

The current Edge Function CORS allowlist is restricted to the intended custom domain. Local/preview browser upload testing requires a reviewed allowlist update before it can work; do not weaken CORS to a wildcard.

## Security and payment requirements

- Enforce tenant isolation with PostgreSQL RLS and server-side membership checks.
- Keep the document bucket private and use short-lived signed upload/download URLs.
- Validate actual file signatures, page count, file size and supported print settings on the server.
- Shop owners configure their own prices in the shop dashboard; onboarding creates no default rates. Calculate all prices from shop pricing records on the server; never trust browser totals. If a rate is missing, reject that print option rather than guessing a price.
- Use customer status tokens only as scoped read credentials; do not expose them in URLs or analytics.
- Authenticate print agents using hashed tokens; keep plaintext tokens only on the shop PC.
- Make job claiming and completion transitions idempotent and audit state changes.
- Implement retention cleanup and verify deletion from both Storage and database metadata.
- Customer print payments are cash or manually verified UPI/UTR. Existing Razorpay credentials are reserved exclusively for shop-owner subscriptions.

## Release policy

No deployment, custom-domain attachment, DNS change, production merge, or change to the existing public website without explicit user approval. Preview and pilot acceptance tests must pass before public release.

## Known remaining work

- Deploy and test the committed UPI/UTR submission and shop-side verification source plus SQL migration.
- Finish printer registration UI, agent token provisioning, and job recovery controls.
- Implement and test platform-admin RBAC.
- Apply the customer status-token requirement in the deployed Edge Function and verify it end-to-end.
- Verify all storage policies and scheduled retention deletion.
- Finish Windows agent packaging, retry/recovery behaviour and actual Brother DCP-T226 tests.
- Add automated tests, run a clean install/build, and fix all compile/runtime errors.
- Configure preview origin safely, then deploy a separate preview project and complete the one-shop pilot.

## Current status

Initial app source is committed to the development branch only. No public deployment, DNS change, production merge, or production-site modification has been performed.
