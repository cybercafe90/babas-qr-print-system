-- Track successful device pairing separately from the live agent heartbeat.
alter table public.printer_devices add column if not exists paired_at timestamptz;
comment on column public.printer_devices.paired_at is
  'Timestamp when the one-time pairing code was successfully exchanged for the device credential.';

create or replace function public.consume_printer_pairing_code(
  p_code_hash text, p_agent_token_hash text, p_printer_name text
) returns uuid
language plpgsql security definer set search_path = ''
as $function$
declare v_printer_id uuid; v_pairing_id uuid;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$'
     or p_agent_token_hash is null or p_agent_token_hash !~ '^[0-9a-f]{64}$'
     or p_printer_name is null or pg_catalog.btrim(p_printer_name) = ''
     or pg_catalog.length(p_printer_name) > 160 then return null; end if;

  select id, printer_device_id into v_pairing_id, v_printer_id
  from public.printer_pairing_codes
  where code_hash=p_code_hash and expected_printer_name=p_printer_name
    and consumed_at is null and expires_at>pg_catalog.now()
  for update;
  if v_pairing_id is null or v_printer_id is null then return null; end if;

  update public.printer_devices
  set agent_token_hash=p_agent_token_hash, paired_at=pg_catalog.now()
  where id=v_printer_id and is_active=true;
  if not found then return null; end if;

  update public.printer_pairing_codes set consumed_at=pg_catalog.now()
  where id=v_pairing_id and consumed_at is null;
  if not found then return null; end if;
  return v_printer_id;
end;
$function$;
revoke all on function public.consume_printer_pairing_code(text,text,text) from public,anon,authenticated;
grant execute on function public.consume_printer_pairing_code(text,text,text) to service_role;
