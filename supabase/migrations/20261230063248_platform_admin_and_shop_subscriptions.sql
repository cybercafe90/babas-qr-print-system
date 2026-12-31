-- Platform admin authorization and Razorpay shop-subscription registry.
create or replace function public.is_platform_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select coalesce((auth.jwt() -> 'app_metadata' ->> 'platform_admin') = 'true', false); $$;
revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to authenticated;
create table if not exists public.shop_subscriptions (
 id uuid primary key default gen_random_uuid(), shop_id uuid not null references public.shops(id) on delete cascade,
 provider text not null default 'razorpay' check(provider='razorpay'), plan_code text not null,
 status text not null default 'pending' check(status in ('pending','created','authenticated','active','halted','paused','cancelled','completed','expired','failed')),
 amount_paise integer not null check(amount_paise>=0), currency text not null default 'INR' check(currency='INR'),
 billing_interval text not null default 'monthly' check(billing_interval in ('monthly','quarterly','yearly')),
 razorpay_customer_id text, razorpay_plan_id text, razorpay_subscription_id text unique,
 current_period_start timestamptz, current_period_end timestamptz, cancel_at_period_end boolean not null default false,
 last_payment_id text, last_event_id text, metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists shop_subscriptions_shop_created_idx on public.shop_subscriptions(shop_id,created_at desc);
create index if not exists shop_subscriptions_status_idx on public.shop_subscriptions(status,current_period_end);
alter table public.shop_subscriptions enable row level security;
drop policy if exists shop_subscriptions_admin_read on public.shop_subscriptions;
create policy shop_subscriptions_admin_read on public.shop_subscriptions for select to authenticated using(public.is_platform_admin());
revoke all on public.shop_subscriptions from anon,authenticated;
grant select on public.shop_subscriptions to authenticated;
create table if not exists public.platform_admin_audit_log (
 id bigint generated always as identity primary key, actor_user_id uuid references auth.users(id) on delete set null,
 action text not null, entity_type text not null, entity_id text, details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists platform_admin_audit_created_idx on public.platform_admin_audit_log(created_at desc);
alter table public.platform_admin_audit_log enable row level security;
drop policy if exists platform_admin_audit_read on public.platform_admin_audit_log;
create policy platform_admin_audit_read on public.platform_admin_audit_log for select to authenticated using(public.is_platform_admin());
revoke all on public.platform_admin_audit_log from anon,authenticated;
grant select on public.platform_admin_audit_log to authenticated;
