-- A suspended shop must not receive new printer queue claims.
-- Harden the queue-claim function's search_path as well.
create or replace function public.claim_next_print_job(p_token_hash text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_printer public.printer_devices%rowtype; v_job public.print_jobs%rowtype;
begin
  select d.* into v_printer
  from public.printer_devices d
  join public.shops s on s.id=d.shop_id and s.is_active=true
  where d.agent_token_hash=p_token_hash and d.is_active=true
  limit 1;
  if not found then raise exception 'Invalid or disabled printer agent, or shop is inactive'; end if;

  update public.printer_devices set last_seen_at=pg_catalog.now() where id=v_printer.id;

  select j.* into v_job
  from public.print_jobs j
  where j.shop_id=v_printer.shop_id and j.status='queued'
    and (j.printer_device_id is null or j.printer_device_id=v_printer.id)
  order by j.created_at for update skip locked limit 1;
  if not found then return null; end if;

  update public.print_jobs set status='printing',printer_device_id=v_printer.id,
    print_attempts=print_attempts+1,updated_at=pg_catalog.now()
  where id=v_job.id returning * into v_job;

  insert into public.print_audit_log(shop_id,job_id,action,details)
  values(v_job.shop_id,v_job.id,'print_job_claimed',
    pg_catalog.jsonb_build_object('printer_id',v_printer.id));

  return pg_catalog.jsonb_build_object(
    'id',v_job.id,'shop_id',v_job.shop_id,'storage_path',v_job.storage_path,
    'original_filename',v_job.original_filename,'mime_type',v_job.mime_type,
    'copies',v_job.copies,'paper_size',v_job.paper_size,'color_mode',v_job.color_mode,
    'sides',v_job.sides,'print_options',v_job.print_options,'printer_id',v_printer.id
  );
end;
$function$;
revoke all on function public.claim_next_print_job(text) from public,anon,authenticated;
grant execute on function public.claim_next_print_job(text) to service_role;
