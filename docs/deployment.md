# Dedicated QR Printing deployment

## Scope

The dedicated QR project deploys to Cloudflare Worker `babas-qr-print-system` and custom domain `print.babacybercafe.in`. The existing production Worker `cybercafe12`, Pages project `babacybercafe`, production Supabase project and main website are outside this deployment.

The GitHub Actions Cloudflare credential is already configured and scoped to the dedicated QR Worker. CI deploys only that Worker. Do not add broad account permissions or change the existing production Worker.

## Current deployment state

- The custom domain is attached to the dedicated Worker.
- Dedicated Supabase Edge Functions: `print-control` v17, `admin-control` v2 and `print-cleanup` v3.
- The retention Worker `baba-print-retention` has an hourly Cron Trigger (`17 * * * *`). Its scheduled calls returned HTTP 200 in Supabase logs on 2026-12-30.
- The latest fully confirmed app Worker deployment is recorded in GitHub Actions run #248. Check the newest `deploy-dedicated-worker` job before announcing any later frontend/agent release as live.
- The pilot installer is published through the `qr-printing-pilot` release tag.

## Secrets

- Cloudflare and GitHub credentials must remain in their secret stores.
- `PRINT_CLEANUP_SECRET` is generated and stored in Supabase Vault, then configured as a Cloudflare Worker secret. Never put it in source control, browser variables, chat or ordinary logs.
- The Supabase service-role key remains server-side and is not used by the browser or Windows agent.
- The Windows agent receives a short-lived pairing code and generates its own device credential; the credential is protected locally with Windows DPAPI.

## Owner provisioning

1. Use the platform admin portal to invite the intended shop owner.
2. The admin Edge Function redirects the invitation to `/auth/set-password` and assigns the server-controlled `app_metadata.shop_owner_invited=true` flag.
3. The invited owner completes password setup, signs in and creates a separate shop at `/shop`.
4. Shop details, print mode and optional UPI settings are saved in one database transaction.
5. The owner configures positive shop rates, optional manual UPI details, pairs the Windows printer and waits for a live heartbeat before accepting customer uploads.

Shop-owner Razorpay subscription checkout and signed webhook verification are not implemented. The subscription table/admin view is a registry only; do not collect shop-owner subscription fees until that flow is implemented and verified.

Do not merge the QR project into `main` or edit the existing website as part of this dedicated deployment.
