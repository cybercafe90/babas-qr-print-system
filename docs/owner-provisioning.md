# Shop-owner provisioning

Public self-registration is disabled. Only a platform-admin invitation can authorize a new shop owner.

## Existing pilot accounts

- Platform administrator: `support@babacybercafe.in`.
- BABA'S CYBER CAFE shop owner: `babascybercafe@gmail.com`.
- The BABA'S CYBER CAFE shop is active in manual/staff-approved mode. The two owner memberships are already present.
- A separate `TEST DEMO` shop remains from prior troubleshooting and has not been deleted.

## Invite a new shop owner

1. Sign in to `https://print.babacybercafe.in/admin` as the platform administrator.
2. Use the invite-shop-owner action with the intended email address.
3. The dedicated `admin-control` Edge Function sends the invitation with redirect `/auth/set-password` and assigns the server-controlled `app_metadata.shop_owner_invited=true` flag.
4. The owner opens the invitation, sets a password and signs in at `/login`.
5. The owner opens `/shop` and creates their own shop with a unique name and slug.
6. The shop profile, print mode and optional UPI details are saved atomically. The new owner is not assigned to BABA'S CYBER CAFE or another tenant.
7. The owner configures positive shop rates, optional manual UPI ID/payee name, registers a printer and completes Windows agent pairing.

## Tenant boundary

Each shop's jobs, payments, prices, printer devices, audit events and customer QR slug are tenant-scoped by RLS. Membership helper functions are kept in the non-API `private` schema. A new owner must not be granted membership in an existing shop unless an administrator explicitly approves that business relationship.

Customer UPI is manual: the shop configures its own UPI ID, the customer submits a UTR and shop staff verify it. Customer print payments are not processed through Razorpay. Shop-owner subscription checkout/webhook billing is a separate feature and is not active yet.

Never set the invitation flag in browser-controlled `user_metadata`. Do not send plaintext passwords by email. Do not share service-role keys, printer tokens or the retention secret.
