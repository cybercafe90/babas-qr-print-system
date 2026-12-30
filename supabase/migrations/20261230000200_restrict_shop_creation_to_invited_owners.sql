-- Only accounts explicitly invited by a platform administrator may create a shop.
-- Set app_metadata.shop_owner_invited=true for the invited auth user using the Supabase Dashboard
-- or a trusted server-side admin process. Never set this claim from user_metadata or browser code.

create or replace function public.create_shop_for_current_user(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  v_user uuid := auth.uid();
  v_shop uuid;
begin
  if v_user is null then
    raise exception 'Authentication required';
  end if;

  if coalesce(auth.jwt() -> 'app_metadata' ->> 'shop_owner_invited', 'false') <> 'true' then
    raise exception 'This account has not been authorized to create a shop';
  end if;

  if length(trim(coalesce(p_name, ''))) not between 2 and 100 then
    raise exception 'Shop name must be 2-100 characters';
  end if;

  if p_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$' then
    raise exception 'Invalid shop slug';
  end if;

  insert into public.shops(name, slug, owner_user_id)
  values (trim(p_name), p_slug, v_user)
  returning id into v_shop;

  insert into public.shop_members(shop_id, user_id, role)
  values (v_shop, v_user, 'owner');

  insert into public.print_audit_log(shop_id, actor_user_id, action, details)
  values (v_shop, v_user, 'shop_created', jsonb_build_object('slug', p_slug));

  return v_shop;
end;
$function$;

revoke all on function public.create_shop_for_current_user(text, text) from public;
revoke all on function public.create_shop_for_current_user(text, text) from anon;
grant execute on function public.create_shop_for_current_user(text, text) to authenticated;
