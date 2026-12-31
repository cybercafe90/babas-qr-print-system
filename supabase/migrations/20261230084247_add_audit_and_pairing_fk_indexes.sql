-- Cover foreign keys used by pairing and audit-log joins.
create index if not exists printer_pairing_codes_device_id_idx
  on public.printer_pairing_codes (printer_device_id);

create index if not exists print_audit_log_actor_user_id_idx
  on public.print_audit_log (actor_user_id)
  where actor_user_id is not null;

create index if not exists platform_admin_audit_log_actor_user_id_idx
  on public.platform_admin_audit_log (actor_user_id)
  where actor_user_id is not null;
