# Initial pilot owner provisioning

The dedicated project currently has no Supabase Auth users and no shop records. Public account registration is disabled by design.

## Invite the owner

1. Open the dedicated Supabase project `fmiqysvprfjasdonvvlh`: https://supabase.com/dashboard/project/fmiqysvprfjasdonvvlh/auth/users
2. Invite the intended BABA'S CYBER CAFE owner email. Do not send a plaintext password.
3. Using a trusted Auth admin process, set this user's server-controlled `app_metadata.shop_owner_invited` claim to boolean `true`.
4. Do not set the flag in `user_metadata`; users can edit that metadata themselves.
5. The database migration `20261230052702_restrict_shop_creation_to_invited_owners.sql` is applied to the dedicated project. Shop creation is now rejected unless the trusted invitation claim is present.

## Create the pilot shop

1. The invited owner signs in at `/login` on the deployed QR portal.
2. Create the shop with name `BABA'S CYBER CAFE` and slug `babas-cyber-cafe`.
3. Choose **Manual / staff approved** printing for the first pilot.
4. Add the shop's UPI ID if required.
5. Open Shop Pricing and configure the actual A4 prices. The setup screen does not invent or prefill rates.
6. Download the shop QR and register the Windows print agent on the Windows 11 shop PC.

## Security

- Never accept the invitation flag from browser-controlled user metadata.
- Do not share service-role keys, printer agent tokens or the retention secret in chat or source files.
- Platform admin remains disabled until a separate platform-admin RBAC model is implemented and tested.
