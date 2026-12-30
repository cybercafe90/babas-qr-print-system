# QR Printing project — implementation status

Last reviewed: 2026-12-30

## Production boundary

- Dedicated project: repository `cybercafe90/babas-qr-print-system`, Supabase project `fmiqysvprfjasdonvvlh`, Cloudflare Worker `babas-qr-print-system`.
- Public app hostname: `https://print.babacybercafe.in`.
- Existing `babacybercafe.in` website, production Supabase project, Pages project and Worker `cybercafe12` have not been modified.
- QR project changes remain on `feat/website-controlled-printer-pairing`; PR #3 is not merged to `main`.
- Latest audit code is being validated by GitHub Actions run #222. The latest app Worker deployment must not be described as containing these newest frontend changes until that run's deploy job succeeds.

## Live service state

- Cloudflare confirms the dedicated app Worker has the custom domain `print.babacybercafe.in`, with Worker logs and traces enabled.
- Dedicated Supabase Edge Functions: `print-control` version 16, `admin-control` version 2, and `print-cleanup` version 2. These functions use `verify_jwt=false` with their own explicit authentication checks.
- The admin invitation action now redirects to `/auth/set-password`.
- The separate `baba-print-retention` Worker has an hourly Cron Trigger at minute 17. Supabase logs show successful HTTP 200 cleanup invocations at 08:17, 09:17 and 10:17 UTC on 2026-12-30.
- The retention process uses private Supabase Storage and the Vault-backed cleanup credential. No R2 bucket is used.

## Database and tenant security

- The dedicated database has 28 applied migrations.
- The original first 15 migration SQL files are still missing from Git history. Do not fabricate them or replay migrations; see `docs/database-recovery.md`.
- Shop creation is invite-only through trusted `app_metadata.shop_owner_invited=true`. Shop profile, print mode and UPI details are inserted atomically.
- A newly invited owner creates a separate shop. The former helper that could assign any invitee to BABA'S CYBER CAFE has been removed.
- Membership helpers now live in the non-API `private` schema. Public and storage RLS policies use those helpers. An authenticated RLS smoke test passed: the platform admin saw one shop and four price rows and the private admin check returned true.
- The remaining four SECURITY DEFINER warnings are for intentional authenticated business RPCs: cash confirmation, UPI verification, manual queueing and invite-only shop creation. They perform server-side identity and shop-role checks.
- Two RLS/no-policy notices are intentional: hashed-IP rate-limit rows and one-time pairing-code rows are service-role-only.
- Seven unused-index notices are expected on a low-volume pilot; retain the indexes until production query statistics justify a change.
- Supabase Auth leaked-password protection is still disabled. Enable it in the dedicated project's Authentication security settings; this cannot be changed through the connected project tools used in this audit.

## Current pilot data

- `BABA'S CYBER CAFE` is active in manual/staff-approved mode with 24-hour document retention, two owner memberships and four A4 price combinations configured.
- A separate `TEST DEMO` shop record remains from earlier setup troubleshooting. It has not been deleted; remove it only after explicit owner approval.
- One Brother DCP-T226 USB printer row is registered as the default printer. It is not paired yet: `paired_at` and `last_seen_at` are both null.
- Customer uploads are now rejected unless the printer has completed one-time pairing and the Windows agent has sent a heartbeat within the last 90 seconds.
- Printer re-registration reuses the existing shop/device record, invalidates old pairing codes and issues a fresh ten-minute code instead of hitting the unique-device constraint.

## Remaining acceptance work

1. Finish CI run #222 and confirm the dedicated Worker deploy job succeeds.
2. Install the Windows agent, pair the Brother DCP-T226, start the agent and wait for “Agent connected”.
3. Run real A4 B/W, colour, copies, manual duplex and recovery tests on the physical printer. A spooler submission is not proof that paper physically emerged.
4. Enable Supabase leaked-password protection.
5. Include full third-party license texts and checksums in the public installer release; the current notice file is an inventory, not the required license bundle.
6. Code-sign the Windows installer before broad distribution. The current pilot installer is unsigned and may trigger SmartScreen.
7. Reconstruct and validate a clean-environment database baseline from the live schema before promising reproducible fresh installs.

No production merge or modification to the existing main website is authorized by this status document.
