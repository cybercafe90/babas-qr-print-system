-- Website-controlled, expiring printer-agent pairing.
create table if not exists public.printer_pairing_codes (
  id uuid primary key default gen_random_uuid(),
  printer_device_id uuid not null references public.printer_devices(id) on delete cascade,
  code_hash text not null unique,
  expected_printer_name text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists printer_pairing_codes_expiry_idx
  on public.printer_pairing_codes(expires_at) where consumed_at is null;
alter table public.printer_pairing_codes enable row level security;
revoke all on public.printer_pairing_codes from public, anon, authenticated;

create or replace function public.consume_printer_pairing_code(
  p_code_hash text,
  p_agent_token_hash text,
  p_printer_name text
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_printer_id uuid;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$'
     or p_agent_token_hash is null or p_agent_token_hash !~ '^[0-9a-f]{64}$'
     or p_printer_name is null or length(p_printer_name) > 160 then
    return null;
  end if;

  update public.printer_pairing_codes
     set consumed_at = pg_catalog.now()
   where code_hash = p_code_hash
     and expected_printer_name = p_printer_name
     and consumed_at is null
     and expires_at > pg_catalog.now()
  returning printer_device_id into v_printer_id;

  if v_printer_id is null then
    return null;
  end if;

  update public.printer_devices
     set agent_token_hash = p_agent_token_hash,
         last_seen_at = pg_catalog.now()
   where id = v_printer_id
     and is_active = true;

  if not found then
    return null;
  end if;

  return v_printer_id;
end;
$$;
revoke all on function public.consume_printer_pairing_code(text,text,text) from public, anon, authenticated;
grant execute on function public.consume_printer_pairing_code(text,text,text) to service_role;
