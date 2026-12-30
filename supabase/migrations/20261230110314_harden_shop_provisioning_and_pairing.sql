-- Tenant-safe shop creation and atomic shop settings.
-- Keep each newly invited owner isolated to their own tenant.
-- Existing BABA'S CYBER CAFE membership was assigned explicitly before this migration.

drop function if exists public.claim_existing_shop_for_invited_user();

drop function if exists public.create_shop_for_current_user(text, text);
create function public.create_shop_for_current_user(
  p_name text,
  p_slug text,
  p_print_mode text,
  p_upi_vpa text,
  p_upi_payee_name text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_upi text := nullif(pg_catalog.btrim(coalesce(p_upi_vpa, '')), '');
  v_payee text := nullif(pg_catalog.btrim(coalesce(p_upi_payee_name, '')), '');
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_owner_invited', 'false') <> 'true' then
    raise exception 'This account has not been authorized to create a shop';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Shop name must be 2-100 characters';
  end if;
  if p_slug is null or p_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$' then
    raise exception 'Invalid shop URL slug';
  end if;
  if p_print_mode not in ('manual', 'automatic') then raise exception 'Invalid print mode'; end if;
  if v_upi is not null and v_upi !~* '^[A-Za-z0-9._-]{2,100}@[A-Za-z0-9.-]{2,50}$' then
    raise exception 'Invalid UPI ID';
  end if;
  if v_payee is not null and pg_catalog.length(v_payee) > 100 then
    raise exception 'UPI payee name must be 100 characters or fewer';
  end if;
  if exists (select 1 from public.shop_members where user_id = v_user) then
    raise exception 'This account is already assigned to a shop';
  end if;

  insert into public.shops(name, slug, owner_user_id, print_mode, upi_vpa, upi_payee_name)
  values (pg_catalog.btrim(p_name), p_slug, v_user, p_print_mode, v_upi, v_payee)
  returning id into v_shop;

  insert into public.shop_members(shop_id, user_id, role)
  values (v_shop, v_user, 'owner'::public.shop_role);

  insert into public.print_audit_log(shop_id, actor_user_id, action, details)
  values (v_shop, v_user, 'shop_created',
    pg_catalog.jsonb_build_object('slug', p_slug, 'print_mode', p_print_mode));
  return v_shop;
end;
$function$;

revoke all on function public.create_shop_for_current_user(text, text, text, text, text) from public, anon;
grant execute on function public.create_shop_for_current_user(text, text, text, text, text) to authenticated;

-- Consume a pairing code only after the target printer is confirmed active and updated.
create or replace function public.consume_printer_pairing_code(
  p_code_hash text,
  p_agent_token_hash text,
  p_printer_name text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_printer_id uuid;
  v_pairing_id uuid;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$'
     or p_agent_token_hash is null or p_agent_token_hash !~ '^[0-9a-f]{64}$'
     or p_printer_name is null or pg_catalog.btrim(p_printer_name) = ''
     or pg_catalog.length(p_printer_name) > 160 then
    return null;
  end if;

  select id, printer_device_id into v_pairing_id, v_printer_id
  from public.printer_pairing_codes
  where code_hash = p_code_hash
    and expected_printer_name = p_printer_name
    and consumed_at is null
    and expires_at > pg_catalog.now()
  for update;

  if v_pairing_id is null or v_printer_id is null then return null; end if;

  update public.printer_devices
  set agent_token_hash = p_agent_token_hash, last_seen_at = pg_catalog.now()
  where id = v_printer_id and is_active = true;

  if not found then return null; end if;

  update public.printer_pairing_codes
  set consumed_at = pg_catalog.now()
  where id = v_pairing_id and consumed_at is null;

  if not found then return null; end if;
  return v_printer_id;
end;
$function$;

revoke all on function public.consume_printer_pairing_code(text, text, text) from public, anon, authenticated;
grant execute on function public.consume_printer_pairing_code(text, text, text) to service_role;

notify pgrst, 'reload schema';
