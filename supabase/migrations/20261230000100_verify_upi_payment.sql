-- Atomic shop-admin verification for manually submitted UPI/UTR payments.
-- This migration is intentionally committed but not applied to the live project yet.

-- Prevent the same UPI reference from being attached to multiple print jobs.
create unique index if not exists print_payments_upi_utr_unique
  on public.print_payments (utr)
  where method = 'upi_manual' and utr is not null;

create or replace function public.verify_upi_payment(p_payment_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user uuid := auth.uid();
  v_payment public.print_payments%rowtype;
  v_job public.print_jobs%rowtype;
  v_mode text;
  v_next_status public.print_job_status;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  select * into v_payment
  from public.print_payments
  where id = p_payment_id;

  if not found then
    raise exception 'Payment not found';
  end if;

  if not public.is_shop_admin(v_payment.shop_id) then
    raise exception 'Shop admin permission required';
  end if;

  -- Lock the job first to serialize payment decisions for the same print job.
  select * into v_job
  from public.print_jobs
  where id = v_payment.job_id
  for update;

  if not found then
    raise exception 'Print job not found';
  end if;

  select * into v_payment
  from public.print_payments
  where id = p_payment_id
  for update;

  if v_payment.method <> 'upi_manual' or v_payment.status <> 'submitted' then
    raise exception 'Only submitted manual UPI payments can be verified';
  end if;

  if v_job.status <> 'awaiting_payment'
     or v_job.total_paise < 1
     or v_payment.amount_paise <> v_job.total_paise
     or nullif(trim(coalesce(v_payment.utr, '')), '') is null then
    raise exception 'Payment does not match an awaiting, verified print job';
  end if;

  select print_mode into v_mode
  from public.shops
  where id = v_job.shop_id and is_active = true;

  if v_mode is null then
    raise exception 'Shop is inactive';
  end if;

  v_next_status := case
    when v_mode = 'automatic' then 'queued'::public.print_job_status
    else 'paid'::public.print_job_status
  end;

  update public.print_payments
  set status = 'verified', verified_by = v_user, verified_at = now()
  where id = v_payment.id;

  update public.print_jobs
  set status = v_next_status, updated_at = now()
  where id = v_job.id;

  insert into public.print_audit_log(shop_id, actor_user_id, job_id, action, details)
  values (
    v_job.shop_id,
    v_user,
    v_job.id,
    'upi_payment_verified',
    jsonb_build_object(
      'payment_id', v_payment.id,
      'print_mode', v_mode,
      'job_status', v_next_status
    )
  );

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'job_id', v_job.id,
    'payment_status', 'verified',
    'job_status', v_next_status,
    'print_mode', v_mode
  );
end;
$function$;

revoke all on function public.verify_upi_payment(uuid) from public;
revoke all on function public.verify_upi_payment(uuid) from anon;
grant execute on function public.verify_upi_payment(uuid) to authenticated;
