# Initial pilot owner provisioning

The public portal does not expose account registration. A platform administrator must provision the first shop owner.

## Supabase Auth user

1. Open the dedicated project `fmiqysvprfjasdonvvlh` in Supabase Dashboard.
2. Open Authentication → Users.
3. Invite the intended shop-owner email address. Do not send a password in plaintext.
4. Open that user record and set the server-controlled `app_metadata` claim `shop_owner_invited` to boolean `true` using a trusted admin process.
5. Do not put this authorization flag in `user_metadata`; users can edit user metadata themselves.
6. Ensure the migration `20261230000200_restrict_shop_creation_to_invited_owners.sql` has been applied before allowing shop setup.
7. The invited owner signs in at `/login` and completes the shop setup screen.

## Shop setup

The initial setup creates the BABA'S CYBER CAFE pilot shop, selects manual or automatic mode, saves an optional UPI ID, and inserts the initial A4 rate rows. The owner can then download the shop QR and register the Windows print agent.

## Important

Do not mark a user as invited until the email identity is verified and the business owner is authorized. The migration and app source in this repository are not applied to the active Supabase project yet.
