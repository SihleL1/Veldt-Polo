-- 007_launch_purchases_and_entitlements.sql
-- Veldt Polo Launch Migration:
-- 1. Support all 5 Paystack ZAR pass tiers (match_report, tournament_pass, monthly_pass, season_pass, coach_ai_pass)
-- 2. Track optional expires_at for recurring monthly passes and verified_at timestamp
-- 3. Update has_report_entitlement() helper to honor active monthly passes
-- 4. Keep writes to purchases restricted strictly to the server-side service role

alter table purchases
  drop constraint if exists purchases_item_type_check;

alter table purchases
  add constraint purchases_item_type_check
  check (item_type in ('match_report', 'tournament_pass', 'monthly_pass', 'season_pass', 'coach_ai_pass'));

alter table purchases
  add column if not exists expires_at timestamptz,
  add column if not exists verified_at timestamptz default now(),
  add column if not exists currency text not null default 'ZAR';

create index if not exists idx_purchases_status_email
  on purchases (lower(user_email), status);

create or replace function has_report_entitlement(
  p_email text,
  p_match_id text,
  p_tournament_id text default null,
  p_season_id text default null
)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from purchases
    where lower(user_email) = lower(p_email)
      and status = 'success'
      and (expires_at is null or expires_at > now())
      and (
        item_type in ('season_pass', 'monthly_pass')
        or (item_type = 'tournament_pass' and p_tournament_id is not null and target_id = p_tournament_id)
        or (item_type = 'match_report' and target_id = p_match_id)
      )
  );
$$;

create or replace function has_coach_tactical_entitlement(
  p_email text
)
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from purchases
    where lower(user_email) = lower(p_email)
      and status = 'success'
      and (expires_at is null or expires_at > now())
      and item_type in ('coach_ai_pass', 'season_pass')
  );
$$;

-- Ensure RLS blocks direct unverified client inserts/updates/deletes on purchases.
-- Verified purchases are written exclusively by the backend Express server using SUPABASE_SERVICE_ROLE_KEY.
drop policy if exists purchases_user_insert on purchases;
drop policy if exists purchases_user_update on purchases;
drop policy if exists purchases_user_delete on purchases;
