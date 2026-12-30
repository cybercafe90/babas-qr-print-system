# Print document retention setup

The retention design uses private Supabase Storage and a separate scheduled Cloudflare Worker. It does not use R2.

## Components

- Migration `20261230000300_document_retention_tracking.sql` adds `print_jobs.document_deleted_at` and an index for the retention scan.
- Supabase Edge Function `print-cleanup` requires a valid Supabase JWT and a separate `x-print-cleanup-secret`.
- Cloudflare Worker `baba-print-retention` runs hourly at minute 17 and calls the Edge Function.
- The Worker stores the Supabase service-role key and cleanup secret as encrypted Worker secrets. Neither value belongs in source control or browser variables.

## Deployment order — dedicated printing project only

1. Review and apply the retention tracking migration after the earlier project migrations are reconciled.
2. Deploy `print-cleanup` with JWT verification enabled.
3. Set the Edge Function secret `PRINT_CLEANUP_SECRET` to a randomly generated value.
4. Deploy `wrangler-retention.jsonc` to the dedicated Cloudflare account.
5. Add Worker secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `PRINT_CLEANUP_SECRET`.
6. Invoke the Edge Function manually with an authorized service-role JWT and the cleanup secret in a controlled test project. Verify only expired objects are removed.
7. Confirm the hourly schedule and inspect Worker logs after its first scheduled execution.

## Retention behavior

For each shop, the function uses that shop's configured retention window (1–168 hours). It selects at most 100 expired jobs per shop per invocation, removes their objects from the private `print-documents` bucket, marks stale nonterminal jobs as cancelled, sets `document_deleted_at`, and writes an audit event. The hourly schedule drains larger backlogs in batches.

The cleanup worker must not be deployed until the migration and Edge Function are deployed and the test has verified the correct storage bucket and retention cutoff. The cleanup secret and service-role key must never be sent to the browser or included in a repository file.
