-- 005_tournament_expiry_and_purchases.sql
-- Veldt Polo: Tournament Scorekeeper 24h Expiry, Paystack Purchases & News

-- 1. Tournament Scorekeepers with 24-hour post-event expiry
create table if not exists tournament_scorekeepers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references user_profiles(id) on delete cascade,
  tournament_id uuid not null references tournaments(id) on delete cascade,
  granted_by text not null default 'admin',
  granted_at timestamptz not null default now(),
  -- Access automatically expires 24 hours after tournament end date
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint uq_user_tournament unique (user_id, tournament_id)
);

create index if not exists idx_tournament_scorekeepers_active 
  on tournament_scorekeepers (user_id, tournament_id, expires_at)
  where revoked_at is null;

-- Helper function: is the user an active, non-expired scorekeeper for this tournament?
create or replace function is_active_scorekeeper(p_tournament uuid, p_user uuid default auth.uid())
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from tournament_scorekeepers
    where user_id = p_user
      and tournament_id = p_tournament
      and expires_at > now()
      and revoked_at is null
  ) or exists (
    select 1 from role_assignments
    where user_id = p_user
      and role in ('admin', 'veldt_admin')
  );
$$;

-- 2. Paystack Purchases Table (ZAR payments for match reports, tournament passes, season passes)
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references user_profiles(id) on delete set null,
  user_email text not null,
  item_type text not null check (item_type in ('match_report', 'tournament_pass', 'season_pass')),
  target_id text not null, -- matchId, tournamentId, or seasonId
  amount_zar numeric(10,2) not null,
  reference text not null unique,
  status text not null default 'success' check (status in ('success', 'pending', 'failed')),
  description text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_purchases_user_email on purchases (user_email);
create index if not exists idx_purchases_target on purchases (item_type, target_id);

-- Helper function: check user purchase entitlement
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
      and (
        item_type = 'season_pass'
        or (item_type = 'tournament_pass' and p_tournament_id is not null and target_id = p_tournament_id)
        or (item_type = 'match_report' and target_id = p_match_id)
      )
  );
$$;

-- 3. News Articles Table
create table if not exists news_articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  subtitle text,
  category text not null,
  author text not null default 'Veldt Analytics',
  summary text not null,
  content text not null,
  read_time text not null default '3 min read',
  image_url text,
  featured boolean not null default false,
  tags text[] default '{}',
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- 4. Enable Row Level Security
alter table tournament_scorekeepers enable row level security;
alter table purchases enable row level security;
alter table news_articles enable row level security;

-- News: Publicly readable
drop policy if exists news_read on news_articles;
create policy news_read on news_articles for select using (true);

drop policy if exists news_write on news_articles;
create policy news_write on news_articles for all using (
  exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
) with check (
  exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
);

-- Purchases: Users can only read their own purchase records
drop policy if exists purchases_user_read on purchases;
create policy purchases_user_read on purchases for select using (
  user_id = auth.uid() 
  or exists (select 1 from user_profiles where id = auth.uid() and lower(email) = lower(purchases.user_email))
  or exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
);

-- Tournament Scorekeepers: Admins read/write, Scorekeeper reads own
drop policy if exists scorekeepers_admin_all on tournament_scorekeepers;
create policy scorekeepers_admin_all on tournament_scorekeepers for all using (
  exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
) with check (
  exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
);

drop policy if exists scorekeepers_self_read on tournament_scorekeepers;
create policy scorekeepers_self_read on tournament_scorekeepers for select using (
  user_id = auth.uid()
);

-- 5. Tighten Match Scoring RLS Policy:
-- Scorekeepers can only modify matches if they are active and not expired for that tournament
drop policy if exists matches_write on matches;
create policy matches_write on matches for all using (
  exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
  or is_active_scorekeeper(tournament_id, auth.uid())
) with check (
  exists (select 1 from role_assignments where user_id = auth.uid() and role in ('admin', 'veldt_admin'))
  or is_active_scorekeeper(tournament_id, auth.uid())
);
