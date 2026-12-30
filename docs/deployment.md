# Dedicated QR Printing deployment

## Scope

The dedicated QR project deploys to Cloudflare Worker `babas-qr-print-system` and custom domain `print.babacybercafe.in`. The existing production Worker `cybercafe12`, Pages project `babacybercafe`, production Supabase project and main website are outside this deployment.

The GitHub Actions Cloudflare credential is already configured and scoped to the dedicated QR Worker. CI deploys only that Worker. Do not add broad account permissions or change the existing production Worker.

## Current deployment state

- The custom domain is attached to the dedicated Worker.
- The dedicated Supabase Edge Functions are deployed separately: `print-control` v16, `admin-control` v2 and `print-cleanup` v2.
- The retention Worker `baba-print-retention` has an hourly Cron Trigger (`17 * * * *`). Its scheduled calls returned HTTP 200 in Supabase logs on 2026-12-30 at 08:17, 09:17 and 10:17 UTC.
- Latest frontend and printer-registration changes are validated through the current GitHub Actions run before they are considered live. Check the actual `deploy-dedicated-worker` job before announcing a deployment.

## Secrets

- Cloudflare and GitHub credentials must remain in their secret stores.
- `PRINT_CLEANUP_SECRET` is generated and stored in Supabase Vault, then configured as a Cloudflare Worker secret. Never put it in source control, browser variables, chat or ordinary logs.
- The Supabase service-role key remains server-side and is not used by the browser or Windows agent.
- The Windows agent receives a short-lived pairing code and generates its own device credential; the credential is protected locally with Windows DPAPI.

## Owner provisioning

1. Use the platform admin portal to invite the intended shop owner.
2. The admin Edge Function sets trusted `app_metadata.shop_owner_invited=true` and redirects the invitation to `/auth/set-password`.
3. The invited owner completes password setup, signs in and creates a separate shop at `/shop`.
4. Shop details, print mode and UPI settings are saved in one database transaction through the invite-restricted shop-creation function.
5. Configure actual shop rates, pair the Windows printer and wait for a live heartbeat before accepting customer uploads.

Do not merge the QR project into `main` or edit the existing website as part of this dedicated deployment.
