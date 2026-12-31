-- Keep SECURITY DEFINER membership helpers out of the PostgREST-exposed public schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_shop_member(p_shop_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.shop_members m
    where m.shop_id=p_shop_id and m.user_id=(select auth.uid()));
$$;
create or replace function private.is_shop_admin(p_shop_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.shop_members m
    where m.shop_id=p_shop_id and m.user_id=(select auth.uid())
      and m.role in ('owner'::public.shop_role,'admin'::public.shop_role));
$$;
revoke all on function private.is_shop_member(uuid) from public, anon;
revoke all on function private.is_shop_admin(uuid) from public, anon;
grant execute on function private.is_shop_member(uuid) to authenticated;
grant execute on function private.is_shop_admin(uuid) to authenticated;

drop policy if exists audit_admin_read on public.print_audit_log;
create policy audit_admin_read on public.print_audit_log for select to authenticated using (private.is_shop_admin(shop_id));
drop policy if exists jobs_member_read on public.print_jobs;
create policy jobs_member_read on public.print_jobs for select to authenticated using (private.is_shop_member(shop_id));
drop policy if exists payments_admin_read on public.print_payments;
create policy payments_admin_read on public.print_payments for select to authenticated using (private.is_shop_admin(shop_id));

drop policy if exists prices_admin_delete on public.print_prices;
create policy prices_admin_delete on public.print_prices for delete to authenticated using (private.is_shop_admin(shop_id));
drop policy if exists prices_admin_insert on public.print_prices;
create policy prices_admin_insert on public.print_prices for insert to authenticated with check (private.is_shop_admin(shop_id));
drop policy if exists prices_admin_update on public.print_prices;
create policy prices_admin_update on public.print_prices for update to authenticated using (private.is_shop_admin(shop_id)) with check (private.is_shop_admin(shop_id));
drop policy if exists prices_member_read on public.print_prices;
create policy prices_member_read on public.print_prices for select to authenticated using (private.is_shop_member(shop_id));

drop policy if exists devices_admin_delete on public.printer_devices;
create policy devices_admin_delete on public.printer_devices for delete to authenticated using (private.is_shop_admin(shop_id));
drop policy if exists devices_admin_insert on public.printer_devices;
create policy devices_admin_insert on public.printer_devices for insert to authenticated with check (private.is_shop_admin(shop_id));
drop policy if exists devices_admin_read on public.printer_devices;
create policy devices_admin_read on public.printer_devices for select to authenticated using (private.is_shop_admin(shop_id));
drop policy if exists devices_admin_update on public.printer_devices;
create policy devices_admin_update on public.printer_devices for update to authenticated using (private.is_shop_admin(shop_id)) with check (private.is_shop_admin(shop_id));

drop policy if exists members_admin_delete on public.shop_members;
create policy members_admin_delete on public.shop_members for delete to authenticated
using (private.is_shop_admin(shop_id) and role <> 'owner'::public.shop_role);
drop policy if exists members_admin_insert on public.shop_members;
create policy members_admin_insert on public.shop_members for insert to authenticated
with check (private.is_shop_admin(shop_id) and role in ('admin'::public.shop_role,'operator'::public.shop_role));
drop policy if exists members_admin_update on public.shop_members;
create policy members_admin_update on public.shop_members for update to authenticated
using (private.is_shop_admin(shop_id) and role in ('admin'::public.shop_role,'operator'::public.shop_role))
with check (private.is_shop_admin(shop_id) and role in ('admin'::public.shop_role,'operator'::public.shop_role));
drop policy if exists members_read on public.shop_members;
create policy members_read on public.shop_members for select to authenticated using (private.is_shop_member(shop_id));

drop policy if exists shops_admin_update on public.shops;
create policy shops_admin_update on public.shops for update to authenticated using (private.is_shop_admin(id)) with check (private.is_shop_admin(id));
drop policy if exists shops_member_read on public.shops;
create policy shops_member_read on public.shops for select to authenticated using (private.is_shop_member(id));

drop policy if exists "shop admins can delete print documents" on storage.objects;
create policy "shop admins can delete print documents" on storage.objects for delete to authenticated
using (bucket_id='print-documents' and exists (
  select 1 from public.print_jobs j where j.storage_path=objects.name and private.is_shop_admin(j.shop_id)
));
drop policy if exists "shop members can read their print documents" on storage.objects;
create policy "shop members can read their print documents" on storage.objects for select to authenticated
using (bucket_id='print-documents' and exists (
  select 1 from public.print_jobs j where j.storage_path=objects.name and private.is_shop_member(j.shop_id)
));

create or replace function public.confirm_cash_payment(p_job_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_user uuid:=auth.uid(); v_job public.print_jobs%rowtype; v_mode text; v_payment uuid;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select j.* into v_job from public.print_jobs j where j.id=p_job_id for update;
 if not found then raise exception 'Print job not found'; end if;
 if not private.is_shop_admin(v_job.shop_id) then raise exception 'Shop admin permission required'; end if;
 if v_job.status<>'awaiting_payment' or v_job.page_count is null or v_job.total_paise<1 then
   raise exception 'Job must have a verified uploaded document and amount before payment confirmation';
 end if;
 select s.print_mode into v_mode from public.shops s where s.id=v_job.shop_id and s.is_active=true;
 if v_mode is null then raise exception 'Shop is inactive'; end if;
 insert into public.print_payments(shop_id,job_id,amount_paise,method,status,verified_by,verified_at)
 values(v_job.shop_id,v_job.id,v_job.total_paise,'cash','verified',v_user,pg_catalog.now()) returning id into v_payment;
 update public.print_jobs set status=case when v_mode='automatic' then 'queued'::public.print_job_status else 'paid'::public.print_job_status end,
   updated_at=pg_catalog.now() where id=v_job.id;
 insert into public.print_audit_log(shop_id,actor_user_id,job_id,action,details)
 values(v_job.shop_id,v_user,v_job.id,'cash_payment_confirmed',pg_catalog.jsonb_build_object('payment_id',v_payment,'print_mode',v_mode));
 return pg_catalog.jsonb_build_object('payment_id',v_payment,'job_id',v_job.id,'status',case when v_mode='automatic' then 'queued' else 'paid' end,'print_mode',v_mode);
end;
$function$;

create or replace function public.queue_manual_print(p_job_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_user uuid:=auth.uid(); v_job public.print_jobs%rowtype; v_mode text;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_job from public.print_jobs where id=p_job_id for update;
 if not found then raise exception 'Print job not found'; end if;
 if not private.is_shop_admin(v_job.shop_id) then raise exception 'Shop admin permission required'; end if;
 select s.print_mode into v_mode from public.shops s where s.id=v_job.shop_id and s.is_active=true;
 if v_mode is distinct from 'manual' then raise exception 'This shop is not in manual mode'; end if;
 if v_job.status<>'paid' then raise exception 'Job must be paid before printing'; end if;
 update public.print_jobs set status='queued',updated_at=pg_catalog.now() where id=p_job_id;
 insert into public.print_audit_log(shop_id,actor_user_id,job_id,action,details)
 values(v_job.shop_id,v_user,p_job_id,'manual_print_queued','{}'::jsonb);
 return pg_catalog.jsonb_build_object('job_id',p_job_id,'status','queued');
end;
$function$;

create or replace function public.verify_upi_payment(p_payment_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare v_user uuid:=auth.uid(); v_payment public.print_payments%rowtype;
 v_job public.print_jobs%rowtype; v_mode text; v_next_status public.print_job_status;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 select * into v_payment from public.print_payments where id=p_payment_id;
 if not found then raise exception 'Payment not found'; end if;
 if not private.is_shop_admin(v_payment.shop_id) then raise exception 'Shop admin permission required'; end if;
 select * into v_job from public.print_jobs where id=v_payment.job_id for update;
 if not found then raise exception 'Print job not found'; end if;
 select * into v_payment from public.print_payments where id=p_payment_id for update;
 if v_payment.method<>'upi_manual' or v_payment.status<>'submitted' then
   raise exception 'Only submitted manual UPI payments can be verified';
 end if;
 if v_job.status<>'awaiting_payment' or v_job.total_paise<1 or v_payment.amount_paise<>v_job.total_paise
   or nullif(pg_catalog.btrim(coalesce(v_payment.utr,'')),'') is null then
   raise exception 'Payment does not match an awaiting, verified print job';
 end if;
 select s.print_mode into v_mode from public.shops s where s.id=v_job.shop_id and s.is_active=true;
 if v_mode is null then raise exception 'Shop is inactive'; end if;
 v_next_status:=case when v_mode='automatic' then 'queued'::public.print_job_status else 'paid'::public.print_job_status end;
 update public.print_payments set status='verified',verified_by=v_user,verified_at=pg_catalog.now() where id=v_payment.id;
 update public.print_jobs set status=v_next_status,updated_at=pg_catalog.now() where id=v_job.id;
 insert into public.print_audit_log(shop_id,actor_user_id,job_id,action,details)
 values(v_job.shop_id,v_user,v_job.id,'upi_payment_verified',
   pg_catalog.jsonb_build_object('payment_id',v_payment.id,'print_mode',v_mode,'job_status',v_next_status));
 return pg_catalog.jsonb_build_object('payment_id',v_payment.id,'job_id',v_job.id,
   'payment_status','verified','job_status',v_next_status,'print_mode',v_mode);
end;
$function$;

drop function if exists public.is_shop_admin(uuid);
drop function if exists public.is_shop_member(uuid);
notify pgrst, 'reload schema';
