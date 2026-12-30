create or replace function public.claim_existing_shop_for_invited_user()
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
  v_added uuid;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  if coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_owner_invited', 'false') <> 'true' then
    raise exception 'This account has not been invited as a shop owner';
  end if;

  select id into v_shop
  from public.shops
  where slug = 'babas-cyber-cafe'
    and is_active = true
  limit 1;

  if v_shop is null then
    return null;
  end if;

  insert into public.shop_members(shop_id, user_id, role)
  values (v_shop, v_user, 'owner')
  on conflict (shop_id, user_id) do nothing
  returning user_id into v_added;

  if v_added is not null then
    insert into public.print_audit_log(shop_id, actor_user_id, action, details)
    values (v_shop, v_user, 'invited_owner_assigned_to_existing_shop',
      jsonb_build_object('slug', 'babas-cyber-cafe'));
  end if;

  return v_shop;
end;
$$;

revoke all on function public.claim_existing_shop_for_invited_user() from public, anon;
grant execute on function public.claim_existing_shop_for_invited_user() to authenticated;
