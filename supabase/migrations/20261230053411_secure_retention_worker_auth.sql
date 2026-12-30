-- Keep the retention cron credential encrypted in Supabase Vault.
select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'print_cleanup_secret_v1',
  'Dedicated QR print retention Worker authentication secret'
);

-- Only service_role may verify the opaque credential; the decrypted value never leaves Postgres.
create or replace function public.verify_print_cleanup_secret(p_secret text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_expected text;
begin
  if p_secret is null or length(p_secret) <> 64 then return false; end if;
  select decrypted_secret into v_expected
  from vault.decrypted_secrets
  where name = 'print_cleanup_secret_v1'
  limit 1;
  if v_expected is null then return false; end if;
  return extensions.digest(p_secret, 'sha256') = extensions.digest(v_expected, 'sha256');
end;
$function$;

revoke all on function public.verify_print_cleanup_secret(text) from public;
revoke all on function public.verify_print_cleanup_secret(text) from anon;
revoke all on function public.verify_print_cleanup_secret(text) from authenticated;
grant execute on function public.verify_print_cleanup_secret(text) to service_role;
