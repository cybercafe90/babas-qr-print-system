# QR Printing project — implementation status

Last reviewed: 2026-12-30 — audit and reliability pass

## Production boundary

- Dedicated repository: `cybercafe90/babas-qr-print-system`.
- Dedicated Supabase project: `fmiqysvprfjasdonvvlh`.
- Dedicated Cloudflare Worker: `babas-qr-print-system`.
- Public hostname: `https://print.babacybercafe.in`.
- The existing `babacybercafe.in` website, production Supabase project, Pages project and Worker `cybercafe12` have not been modified.
- QR changes remain on `feat/website-controlled-printer-pairing`; PR #3 is not merged to `main`.
- The latest audit code is validated and deployed by GitHub Actions run #261. All validation, Windows print engine, installer build, pilot release publication and dedicated Worker deployment jobs succeeded.

## Shop dashboard installer release

- The shop dashboard's `/download/windows` action redirects to the stable `qr-printing-pilot` GitHub release asset.
- The unified production-ready branch is the source for publishing the pilot installer. The legacy branch is prevented from overwriting this release.

## Live service state

- Dedicated Edge Functions: `print-control` version 17, `admin-control` version 2 and `print-cleanup` version 3. They use `verify_jwt=false` with explicit custom authentication.
- The admin invitation redirects to `/auth/set-password`.
- The separate `baba-print-retention` Worker has an hourly Cron Trigger at minute 17. Supabase logs showed successful HTTP 200 cleanup invocations on 2026-12-30.
- The retention process uses private Supabase Storage and a Vault-backed cleanup credential. No R2 bucket is used.

## Database and tenant security

- The dedicated database has 29 applied migrations. The original first 15 migration SQL files are still missing from Git history; do not fabricate or replay them.
- The 13 tracked later migration files now use the exact versions recorded in the Supabase ledger.
- Shop creation is invitation-only through trusted `app_metadata.shop_owner_invited=true`. Shop profile, print mode and UPI details are inserted atomically.
- Each new invited owner creates a separate tenant. The former helper that could assign an invitee to BABA'S CYBER CAFE has been dropped.
- Membership helpers are in the non-API `private` schema. Public table and Storage RLS policies call those helpers.
- An authenticated RLS smoke test passed: the platform admin saw one shop and four price rows; the private admin helper returned true.
- A shop-suspension test confirmed that the printer queue-claim function rejects a suspended shop. The normal active-shop/no-job claim test also passed.
- The pairing-code consumer locks the one-time code, updates only an active device and consumes the code only after successful pairing.
- The remaining four SECURITY DEFINER warnings are intentional authenticated business RPCs: cash confirmation, UPI verification, manual queueing and invite-only shop creation. Each performs identity and shop-role/invitation checks.
- Two no-policy notices are intentional for service-role-only pairing-code and hashed-IP rate-limit tables. Six unused-index notices are retained for the low-volume pilot.
- Supabase Auth leaked-password protection is still disabled. Enable it in the dedicated project's Authentication security settings; this could not be changed through the connected project tools.

## Current pilot data

- BABA'S CYBER CAFE is active in manual/staff-approved mode with 24-hour retention, two owner memberships and four positive A4 price rows.
- A separate TEST DEMO shop remains from earlier troubleshooting. It has not been deleted; remove it only after explicit approval.
- One Brother DCP-T226 USB printer row is registered as the default device, but it is not paired: `paired_at` and `last_seen_at` are null. Its earlier ten-minute pairing code has expired.
- Registering the same PC and printer again renews the pairing code without creating a duplicate device.
- Customer uploads are rejected unless pairing is complete and the Windows agent heartbeat is within 90 seconds.
- The shop dashboard now has a UPI settings panel. Customers see the configured UPI ID after upload; UTR verification remains manual.
- A4 is the pilot paper size. A5 and photo media are disabled by default until tested.

## Reliability and operational safeguards

- The Windows agent polls at a 15-second default interval to reduce idle Edge Function usage.
- A separate heartbeat runs while a document is downloading/printing, so a long print does not make a healthy agent appear offline.
- Cleanup excludes active printing jobs before applying its batch limit, avoiding retention starvation. It marks a printing job failed only after a 15-minute claim timeout and a five-minute stale heartbeat.
- Print status is displayed as “Sent to printer”, not physical completion. The Windows spooler accepting a job does not prove paper output.
- The print engine limits rendered documents to 20 megapixels to reduce memory-exhaustion risk from oversized images/PDF pages.
- Zero-priced services are rejected in the shop pricing UI because the payment workflow requires a positive amount.

## Remaining acceptance work

1. Install the latest Windows installer, register the same PC/printer again to issue a fresh code, pair the Brother DCP-T226 and start the agent.
2. Wait for **Agent connected**, then test A4 B/W, colour, copies, manual duplex, reconnect and failure recovery on physical paper.
3. Enable Supabase leaked-password protection.
4. Include complete third-party license texts and checksums in the public installer release; the current notice file is an inventory, not the complete license bundle.
5. Code-sign the Windows installer before broad distribution. The pilot installer is unsigned and may trigger SmartScreen.
6. Shop-owner Razorpay subscription checkout and signed webhook processing are not implemented yet. The admin subscriptions page is currently a registry only; do not collect subscription payments until that flow is built and tested.
7. Reconstruct and validate a clean-environment database baseline because the first 15 historical migration files are missing.

No production merge or modification to the existing main website is authorized by this status document.
