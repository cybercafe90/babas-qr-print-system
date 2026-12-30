# Deployment hand-off

## 1. GitHub Actions deployment credential

The application Worker already exists as `babas-qr-print-system`, so the CI token can be restricted to that Worker rather than account-wide Worker access.

1. In Cloudflare, open Account → Manage account → API Tokens → Create Token.
2. Choose a custom token with scope **Specified Workers**.
3. Select only Worker `babas-qr-print-system` and grant **Editor**.
4. Create the token and copy it once.
5. In GitHub, open repository Settings → Secrets and variables → Actions → New repository secret.
6. Name it exactly `CLOUDFLARE_API_TOKEN` and paste the token value.
7. Do not add the token to source files, workflow YAML, issue comments or chat.

The workflow already has the account ID and public Supabase URL/key. It deploys only the QR Worker name. It does not deploy or edit `cybercafe12`.

After the secret is added, rerun the failed `deploy-dedicated-worker` job from the latest CI run or ask the maintainer to rerun it. The pipeline first requires all four validation jobs to pass.

## 2. Retention secret

A random 64-character secret was generated inside the dedicated Supabase project and stored encrypted in Supabase Vault. Do not paste it into GitHub.

In the dedicated Supabase SQL Editor, run:

```sql
select decrypted_secret
from vault.decrypted_secrets
where name = 'print_cleanup_secret_v1';
```

Copy the returned value directly into Cloudflare:

1. Workers & Pages → `baba-print-retention` → Settings → Variables and Secrets.
2. Add a **Secret** named `PRINT_CLEANUP_SECRET`.
3. Paste the Vault value and save.

Tell the maintainer once the secret is saved. The hourly Cron Trigger (`17 * * * *`) will then be enabled and verified. Do not create a plain-text variable for this secret.

## 3. First shop owner

1. In the dedicated Supabase project `fmiqysvprfjasdonvvlh`, open Authentication → Users.
2. Invite the intended owner email. Do not share a plaintext password.
3. Using a trusted Auth admin process, set the user's `app_metadata.shop_owner_invited` claim to boolean `true`.
4. Never put this flag in `user_metadata`; users can edit that metadata themselves.
5. The invited owner signs in at `https://print.babacybercafe.in/login` after the application domain is live.
6. Create the shop using slug `babas-cyber-cafe`, choose manual/staff-approved printing for the pilot, and then configure the shop's own print rates and UPI details.

No Auth user or shop currently exists in the dedicated project. The public QR route will not accept real jobs until the owner has completed this step.

## 4. URLs after deployment

- Customer landing page: `https://print.babacybercafe.in/`
- Customer shop QR page: `https://print.babacybercafe.in/s/babas-cyber-cafe`
- Job tracking: `https://print.babacybercafe.in/track`
- Shop staff login: `https://print.babacybercafe.in/login`
- Shop dashboard: `https://print.babacybercafe.in/shop`
- Platform admin: `/admin` remains intentionally disabled pending platform-admin RBAC.

The customer QR and shop dashboard are not considered pilot-ready until the owner, pricing, printer agent and physical printer acceptance tests pass.
