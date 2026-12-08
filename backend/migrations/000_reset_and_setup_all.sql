-- ============================================================================
-- 000_reset_and_setup_all.sql — Veldt Polo Complete Clean Reset & Setup
-- Run this ONCE in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- WARNING: Drops existing Veldt Polo tables in the public schema (auth.users is preserved).
-- ============================================================================

begin;

-- ---------- Clean reset of old test tables & views ----------
drop view if exists tournament_pool_standings cascade;
drop view if exists tournaments_with_counts cascade;
drop view if exists user_profiles_with_roles cascade;

drop table if exists
  ranking_snapshot_rows,
  ranking_snapshots,
  ranking_configs,
  match_events,
  event_types,
  team_rosters,
  players,
  matches,
  pool_groups,
  tournament_entries,
  tournament_scorekeepers,
  tournaments,
  seasons,
  teams,
  schools,
  purchases,
  news_articles,
  role_assignments,
  user_profiles,
  audit_logs
cascade;

drop function if exists finalize_tournament_match(uuid, text) cascade;
drop function if exists has_coach_tactical_entitlement(text) cascade;
drop function if exists has_report_entitlement(text, text, text, text) cascade;
drop function if exists is_active_scorekeeper(uuid, uuid) cascade;
drop function if exists in_my_school(uuid, uuid) cascade;
drop function if exists get_school_by_slug_or_id(text) cascade;
drop function if exists invite_user(text, text, text[], text, text) cascade;
drop function if exists set_user_roles(uuid, text[], text, text) cascade;
drop function if exists set_match_verification(uuid, text, text, text) cascade;
drop function if exists finalise_match(uuid, text) cascade;
drop function if exists undo_match_event(uuid, text, text) cascade;
drop function if exists record_match_event(jsonb, text) cascade;
drop function if exists persist_match_clock(uuid, jsonb, text, text) cascade;
drop function if exists has_role(text, uuid) cascade;
drop function if exists set_updated_at() cascade;

-- >>>>>>>>>>>>>>>>>>>> 001_schema.sql <<<<<<<<<<<<<<<<<<<<
-- 001_schema.sql — Schools Water Polo South Africa
-- Core schema. Apply with: supabase db push  (or psql) in order 001..004.
-- Native Supabase Auth: user_profiles.id mirrors auth.users.id (auth.uid()).

create extension if not exists "pgcrypto";

-- ---------- updated_at helper ----------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- schools ----------
create table if not exists schools (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  slug        text not null unique,
  province    text not null default 'Unknown',
  city        text not null default '',
  type        text,
  logo_url    text,
  website_url text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists schools_updated_at on schools;
create trigger schools_updated_at before update on schools
  for each row execute function set_updated_at();

-- ---------- teams ----------
create table if not exists teams (
  id         uuid primary key default gen_random_uuid(),
  school_id  uuid not null references schools(id) on delete restrict,
  name       text not null,
  category   text not null,           -- e.g. first_team_boys
  age_group  text not null default 'U19',
  gender     text not null default 'mixed' check (gender in ('boys','girls','mixed')),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teams_school_idx on teams(school_id);
create index if not exists teams_category_idx on teams(category);
drop trigger if exists teams_updated_at on teams;
create trigger teams_updated_at before update on teams
  for each row execute function set_updated_at();

-- ---------- seasons ----------
create table if not exists seasons (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  start_date date not null,
  end_date   date not null,
  status     text not null default 'upcoming' check (status in ('upcoming','active','completed')),
  created_at timestamptz not null default now(),
  constraint seasons_dates_check check (end_date >= start_date)
);

-- ---------- tournaments ----------
create table if not exists tournaments (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  slug               text not null unique,
  season_id          uuid not null references seasons(id) on delete restrict,
  category           text not null,
  start_date         date not null,
  end_date           date not null,
  venue              text not null default '',
  province           text not null default '',
  status             text not null default 'scheduled' check (status in ('scheduled','active','completed','cancelled')),
  published          boolean not null default false,
  periods            integer not null default 4 check (periods between 1 and 8),
  period_length_min  integer not null default 7 check (period_length_min between 1 and 30),
  shot_clock_seconds integer not null default 30 check (shot_clock_seconds between 10 and 60),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists tournaments_season_idx on tournaments(season_id);
drop trigger if exists tournaments_updated_at on tournaments;
create trigger tournaments_updated_at before update on tournaments
  for each row execute function set_updated_at();

-- ---------- tournament entries & pools ----------
create table if not exists tournament_entries (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  team_id       uuid not null references teams(id) on delete cascade,
  group_name    text,
  seed          integer,
  unique (tournament_id, team_id)
);
create index if not exists entries_tournament_idx on tournament_entries(tournament_id);

create table if not exists pool_groups (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  name          text not null,
  category      text not null,
  display_order integer not null default 0
);

-- ---------- matches ----------
create table if not exists matches (
  id               uuid primary key default gen_random_uuid(),
  tournament_id    uuid not null references tournaments(id) on delete restrict,
  season_id        uuid not null references seasons(id) on delete restrict,
  home_team_id     uuid not null references teams(id) on delete restrict,
  away_team_id     uuid not null references teams(id) on delete restrict,
  scheduled_at     timestamptz not null,
  venue            text not null default '',
  round            text,
  pool_group_id    uuid references pool_groups(id) on delete set null,
  status           text not null default 'scheduled'
                     check (status in ('scheduled','live','paused','completed','abandoned','postponed')),
  home_score       integer not null default 0 check (home_score >= 0),
  away_score       integer not null default 0 check (away_score >= 0),
  clock            jsonb   not null default '{}'::jsonb,
  possession       text check (possession in ('home','away')),
  started_at       timestamptz,
  ended_at         timestamptz,
  verification     text not null default 'unverified' check (verification in ('unverified','verified','disputed')),
  periods          integer not null default 4,
  period_length_ms integer not null default 420000,
  shot_clock_ms    integer not null default 30000,
  flagged          boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint matches_teams_distinct check (home_team_id <> away_team_id)
);
create index if not exists matches_season_idx on matches(season_id);
create index if not exists matches_tournament_idx on matches(tournament_id);
create index if not exists matches_status_idx on matches(status);
create index if not exists matches_home_idx on matches(home_team_id);
create index if not exists matches_away_idx on matches(away_team_id);
create index if not exists matches_scheduled_idx on matches(scheduled_at);
drop trigger if exists matches_updated_at on matches;
create trigger matches_updated_at before update on matches
  for each row execute function set_updated_at();

-- ---------- players & rosters ----------
create table if not exists players (
  id        uuid primary key default gen_random_uuid(),
  school_id uuid not null references schools(id) on delete cascade,
  name      text not null,
  position  text,
  active    boolean not null default true
);
create index if not exists players_school_idx on players(school_id);

create table if not exists team_rosters (
  id            uuid primary key default gen_random_uuid(),
  team_id       uuid not null references teams(id) on delete cascade,
  season_id     uuid not null references seasons(id) on delete cascade,
  player_id     uuid not null references players(id) on delete cascade,
  cap_number    integer not null check (cap_number between 1 and 13),
  is_goalkeeper boolean not null default false,
  unique (team_id, season_id, cap_number)
);

-- ---------- event catalogue ----------
create table if not exists event_types (
  type              text primary key,
  label             text not null,
  category          text not null check (category in ('scoring','shooting','fouls','possession','attack','control')),
  scores            boolean not null default false,
  resets_shot_clock boolean not null default false,
  defensive         boolean not null default false,
  description       text not null default ''
);

-- ---------- match events (auditable, soft-deletable) ----------
create table if not exists match_events (
  id                  uuid primary key,             -- client-generated UUID: idempotent retries
  match_id            uuid not null references matches(id) on delete cascade,
  seq                 integer not null,             -- authoritative order, assigned server-side
  period              integer not null check (period between 1 and 8),
  game_clock_ms       integer not null default 0 check (game_clock_ms >= 0),  -- ms remaining in period
  team_id             uuid references teams(id) on delete set null,
  player_id           uuid references players(id) on delete set null,
  player_cap          integer,
  secondary_player_id uuid references players(id) on delete set null,
  category            text not null,
  event_type          text not null references event_types(type),
  outcome             text,
  created_by          text not null,
  recorded_at         timestamptz not null default now(),
  deleted_at          timestamptz,
  correction_reason   text
);
create index if not exists events_match_idx on match_events(match_id, seq);
create unique index if not exists events_match_seq_idx on match_events(match_id, seq);

-- ---------- ranking configs & snapshots ----------
create table if not exists ranking_configs (
  id                uuid primary key default gen_random_uuid(),
  season_id         uuid not null references seasons(id) on delete restrict,
  category          text not null,
  version           integer not null default 1,
  win_rate_weight   numeric not null default 0.6 check (win_rate_weight >= 0),
  offensive_weight  numeric not null default 0.2 check (offensive_weight >= 0),
  defensive_weight  numeric not null default 0.2 check (defensive_weight >= 0),
  draw_value        numeric not null default 0.5 check (draw_value >= 0 and draw_value <= 1),
  min_games         integer not null default 6 check (min_games >= 1),
  status            text not null default 'draft' check (status in ('draft','published')),
  effective_from    date not null default current_date,
  created_by        text,
  created_at        timestamptz not null default now(),
  unique (season_id, category, version)
);

create table if not exists ranking_snapshots (
  id             uuid primary key default gen_random_uuid(),
  season_id      uuid not null references seasons(id) on delete restrict,
  category       text not null,
  config_id      uuid not null references ranking_configs(id) on delete restrict,
  config_version integer not null,
  calculated_at  timestamptz not null default now(),
  published      boolean not null default false,
  rows           jsonb not null default '[]'::jsonb
);
create index if not exists snapshots_lookup_idx on ranking_snapshots(season_id, category, calculated_at desc);

create table if not exists ranking_snapshot_rows (
  id                   uuid primary key default gen_random_uuid(),
  snapshot_id          uuid not null references ranking_snapshots(id) on delete cascade,
  team_id              uuid not null references teams(id) on delete cascade,
  games_played         integer not null default 0,
  wins                 integer not null default 0,
  draws                integer not null default 0,
  losses               integer not null default 0,
  adjusted_win_rate    numeric not null default 0,
  goals_for            integer not null default 0,
  goals_against        integer not null default 0,
  goal_difference      integer not null default 0,
  gf_per_game          numeric not null default 0,
  ga_per_game          numeric not null default 0,
  offensive_efficiency numeric not null default 0,
  defensive_efficiency numeric not null default 0,
  score                numeric not null default 0,
  rank                 integer not null default 0,
  eligibility          text not null default 'eligible',
  unique (snapshot_id, team_id)
);
create index if not exists snapshot_rows_snapshot_idx on ranking_snapshot_rows(snapshot_id, rank);

-- ---------- users & roles ----------
create table if not exists user_profiles (
  id         uuid primary key,               -- = auth.users.id
  email      text not null unique,
  name       text not null default '',
  school_id  uuid references schools(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists role_assignments (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null references user_profiles(id) on delete cascade,
  role      text not null check (role in ('veldt_admin','admin','tournament_admin','scorekeeper','coach','analyst')),
  granted_by text,
  unique (user_id, role)
);
create index if not exists role_user_idx on role_assignments(user_id);

-- ---------- audit log ----------
create table if not exists audit_logs (
  id         uuid primary key default gen_random_uuid(),
  actor_id   text,
  actor_name text not null default '',
  action     text not null,
  entity     text not null,
  entity_id  text,
  detail     text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists audit_created_idx on audit_logs(created_at desc);

-- >>>>>>>>>>>>>>>>>>>> 002_functions.sql <<<<<<<<<<<<<<<<<<<<
-- 002_functions.sql — server-side logic. Every write rule lives here so the
-- client cannot bypass it: sequence assignment, score reconciliation, undo
-- reversal, clock persistence and role administration.

-- ---------- role helpers ----------
create or replace function has_role(p_role text, p_user uuid default auth.uid())
returns boolean language sql security definer stable as $$
  select exists (
    select 1 from role_assignments
    where user_id = p_user
      and (role = p_role or (p_role = 'admin' and role = 'veldt_admin'))
  );
$$;

-- ---------- views ----------
create or replace view tournaments_with_counts as
select
  t.*,
  s.name as season_name,
  (select count(*) from tournament_entries e where e.tournament_id = t.id) as entry_count
from tournaments t join seasons s on s.id = t.season_id;

create or replace view user_profiles_with_roles as
select
  p.id, p.email, p.name, p.school_id, p.created_at,
  coalesce(
    (select array_agg(r.role order by r.role) from role_assignments r where r.user_id = p.id),
    array[]::text[]
  ) as roles
from user_profiles p;

-- ---------- clock ----------
create or replace function persist_match_clock(
  p_match_id uuid, p_clock jsonb, p_possession text, p_status text
) returns matches language plpgsql security definer as $$
declare
  m matches;
begin
  if not has_role('scorekeeper') and not has_role('tournament_admin') and not has_role('admin') then
    raise exception 'Not authorised to operate the scoring console';
  end if;
  update matches set
    clock = p_clock,
    possession = p_possession,
    status = p_status,
    started_at = case when p_status in ('live','paused') and started_at is null then now() else started_at end,
    ended_at   = case when p_status = 'completed' then coalesce(ended_at, now()) else ended_at end,
    updated_at = now()
  where id = p_match_id
  returning * into m;
  if m is null then raise exception 'Match not found'; end if;
  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (auth.uid()::text, coalesce((select name from user_profiles where id = auth.uid()), 'operator'),
          'match.clock', 'match', p_match_id::text,
          format('clock persisted: status=%s elapsed=%s period=%s', p_status, p_clock->>'elapsed_ms', p_clock->>'period'));
  return m;
end;
$$;

-- ---------- events ----------
create or replace function record_match_event(p_event jsonb, p_operator text)
returns jsonb language plpgsql security definer as $$
declare
  v_match matches;
  v_seq   integer;
  v_row   match_events;
  v_goal  boolean;
  v_def   event_types%rowtype;
begin
  if not has_role('scorekeeper') and not has_role('tournament_admin') and not has_role('admin') then
    raise exception 'Not authorised to record events';
  end if;
  if p_event->>'status' is not null then
    -- ignore extraneous keys
  end if;

  select * into v_match from matches where id = (p_event->>'match_id')::uuid;
  if v_match is null then raise exception 'Match not found'; end if;
  if v_match.status = 'completed' then raise exception 'Match is finalised'; end if;

  select * into v_def from event_types where type = p_event->>'event_type';
  if not found then raise exception 'Unknown event type'; end if;
  v_goal := v_def.scores;

  -- Idempotent retry: same client UUID returns the stored event unchanged.
  select * into v_row from match_events where id = (p_event->>'id')::uuid;
  if found then
    return jsonb_build_object('event', to_jsonb(v_row), 'match', to_jsonb(v_match));
  end if;

  select coalesce(max(seq), 0) + 1 into v_seq from match_events where match_id = v_match.id;

  insert into match_events (id, match_id, seq, period, game_clock_ms, team_id, player_id,
                            player_cap, secondary_player_id, category, event_type, outcome, created_by)
  values (
    (p_event->>'id')::uuid, v_match.id, v_seq,
    (p_event->>'period')::int,
    (p_event->>'game_clock_ms')::int,
    nullif(p_event->>'team_id', '')::uuid,
    nullif(p_event->>'player_id', '')::uuid,
    nullif(p_event->>'player_cap', '')::int,
    nullif(p_event->>'secondary_player_id', '')::uuid,
    p_event->>'category', p_event->>'event_type', p_event->>'outcome', p_operator
  ) returning * into v_row;

  -- Score consequences live ONLY here, inside the same transaction as the event.
  if v_goal and v_row.team_id is not null then
    update matches set
      home_score = home_score + case when v_row.team_id = v_match.home_team_id then 1 else 0 end,
      away_score = away_score + case when v_row.team_id = v_match.away_team_id then 1 else 0 end,
      updated_at = now()
    where id = v_match.id returning * into v_match;
  end if;

  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (p_operator, coalesce((select name from user_profiles where id = nullif(p_operator,'')::uuid), p_operator),
          'event.record', 'match_event', v_row.id::text,
          format('%s Q%s %sms cap %s team %s', v_row.event_type, v_row.period, v_row.game_clock_ms, v_row.player_cap, v_row.team_id));

  return jsonb_build_object('event', to_jsonb(v_row), 'match', to_jsonb(v_match));
end;
$$;

create or replace function undo_match_event(p_event_id uuid, p_reason text, p_actor text)
returns jsonb language plpgsql security definer as $$
declare
  v_row match_events;
  v_match matches;
begin
  if not has_role('scorekeeper') and not has_role('tournament_admin') and not has_role('admin') then
    raise exception 'Not authorised to undo events';
  end if;
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'A correction reason is required';
  end if;

  select * into v_row from match_events where id = p_event_id for update;
  if not found then raise exception 'Event not found'; end if;
  if v_row.deleted_at is not null then raise exception 'Event already undone'; end if;

  select * into v_match from matches where id = v_row.match_id;
  if v_match.status = 'completed' then raise exception 'Match is finalised'; end if;

  update match_events set deleted_at = now(), correction_reason = p_reason where id = p_event_id;

  -- Reverse score consequences exactly when the event scored.
  if exists (select 1 from event_types where type = v_row.event_type and scores) and v_row.team_id is not null then
    update matches set
      home_score = greatest(home_score - case when v_row.team_id = v_match.home_team_id then 1 else 0 end, 0),
      away_score = greatest(away_score - case when v_row.team_id = v_match.away_team_id then 1 else 0 end, 0),
      updated_at = now()
    where id = v_row.match_id returning * into v_match;
  end if;

  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (p_actor, coalesce((select name from user_profiles where id = nullif(p_actor,'')::uuid), p_actor),
          'event.undo', 'match_event', p_event_id::text, p_reason);

  return jsonb_build_object('event', to_jsonb(v_row), 'match', to_jsonb(v_match));
end;
$$;

-- ---------- finalisation & verification ----------
create or replace function finalise_match(p_match_id uuid, p_actor text)
returns matches language plpgsql security definer as $$
declare
  m matches;
  recorded integer;
  expected integer;
begin
  if not has_role('scorekeeper') and not has_role('tournament_admin') and not has_role('admin') then
    raise exception 'Not authorised to finalise matches';
  end if;
  select * into m from matches where id = p_match_id for update;
  if not found then raise exception 'Match not found'; end if;
  if m.status = 'completed' then return m; end if;

  select coalesce(sum(case when me.team_id = m.home_team_id then 1 else 0 end
                         + case when me.team_id = m.away_team_id then 1 else 0 end), 0)
    into recorded
  from match_events me join event_types et on et.type = me.event_type
  where me.match_id = p_match_id and me.deleted_at is null and et.scores;

  expected := m.home_score + m.away_score;

  if recorded > 0 and recorded <> expected then
    raise exception 'Score does not reconcile: % goals recorded as events, score says %. Undo or correct events first.',
      recorded, expected;
  end if;

  update matches set status = 'completed', ended_at = coalesce(ended_at, now()),
                     clock = clock || '{"running_since": null, "shot_running_since": null}'::jsonb,
                     updated_at = now()
  where id = p_match_id returning * into m;

  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (p_actor, coalesce((select name from user_profiles where id = nullif(p_actor,'')::uuid), p_actor),
          'match.finalise', 'match', p_match_id::text, format('finalised %s–%s (%s goal events)', m.home_score, m.away_score, recorded));

  return m;
end;
$$;

create or replace function set_match_verification(p_match_id uuid, p_verification text, p_reason text, p_actor text)
returns matches language plpgsql security definer as $$
declare
  m matches;
begin
  if not has_role('admin') and not has_role('tournament_admin') then
    raise exception 'Only administrators may set result verification';
  end if;
  if p_verification not in ('unverified','verified','disputed') then raise exception 'Invalid verification'; end if;
  update matches set verification = p_verification, updated_at = now()
  where id = p_match_id returning * into m;
  if not found then raise exception 'Match not found'; end if;
  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (p_actor, coalesce((select name from user_profiles where id = nullif(p_actor,'')::uuid), p_actor),
          'match.verification', 'match', p_match_id::text, format('%s — %s', p_verification, p_reason));
  return m;
end;
$$;

-- ---------- user administration ----------
create or replace function set_user_roles(p_user uuid, p_roles text[], p_actor text, p_actor_name text)
returns void language plpgsql security definer as $$
begin
  if not has_role('admin') then raise exception 'Only administrators may change roles'; end if;
  delete from role_assignments where user_id = p_user
    and role not in (select unnest(p_roles));
  insert into role_assignments (user_id, role, granted_by)
  select p_user, r, p_actor from unnest(p_roles) as r
  on conflict (user_id, role) do nothing;
  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (p_actor, p_actor_name, 'user.roles', 'user_profile', p_user::text,
          format('roles set to %s', array_to_string(p_roles, ', ')));
end;
$$;

create or replace function invite_user(p_email text, p_name text, p_roles text[], p_actor text, p_actor_name text)
returns user_profiles language plpgsql security definer as $$
declare
  u user_profiles;
begin
  if not has_role('admin') then raise exception 'Only administrators may invite users'; end if;
  insert into user_profiles (id, email, name)
  values (gen_random_uuid(), lower(trim(p_email)), coalesce(p_name, ''))
  on conflict (email) do update set name = coalesce(nullif(excluded.name, ''), user_profiles.name)
  returning * into u;

  delete from role_assignments where user_id = u.id and role not in (select unnest(p_roles));
  insert into role_assignments (user_id, role, granted_by)
  select u.id, r, p_actor from unnest(p_roles) as r
  on conflict (user_id, role) do nothing;

  insert into audit_logs (actor_id, actor_name, action, entity, entity_id, detail)
  values (p_actor, p_actor_name, 'user.invite', 'user_profile', u.id::text,
          format('Invited %s (%s) as %s', u.name, u.email, array_to_string(p_roles, ', ')));
  return u;
end;
$$;

-- ---------- lookup ----------
create or replace function get_school_by_slug_or_id(key text)
returns setof schools language sql security definer stable as $$
  select * from schools where slug = key or id::text = key
$$;

-- >>>>>>>>>>>>>>>>>>>> 003_rls.sql <<<<<<<<<<<<<<<<<<<<
-- 003_rls.sql — Row Level Security. The database is the authority: every table
-- is locked by default and opened only through policies tied to auth.uid()
-- and has_role(). The UI's role checks are convenience, never the guarantee.

-- Helper: is the caller linked to a given school (coach/analyst scope)?
create or replace function in_my_school(p_school uuid, p_user uuid default auth.uid())
returns boolean language sql security definer stable as $$
  select exists (select 1 from user_profiles where id = p_user and school_id = p_school);
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'schools','teams','seasons','tournaments','tournament_entries','pool_groups',
    'matches','players','team_rosters','event_types','match_events',
    'ranking_configs','ranking_snapshots','ranking_snapshot_rows',
    'user_profiles','role_assignments','audit_logs'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('alter table %I force row level security', t);
  end loop;
end $$;

-- ---------- public reads (anon + authenticated) ----------
drop policy if exists schools_read on schools;
create policy schools_read on schools for select using (true);

drop policy if exists teams_read on teams;
create policy teams_read on teams for select using (true);

drop policy if exists seasons_read on seasons;
create policy seasons_read on seasons for select using (true);

drop policy if exists events_catalog_read on event_types;
create policy events_catalog_read on event_types for select using (true);

drop policy if exists tournaments_read on tournaments;
create policy tournaments_read on tournaments for select using (
  published or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin')
);

drop policy if exists entries_read on tournament_entries;
create policy entries_read on tournament_entries for select using (
  exists (
    select 1 from tournaments t
    where t.id = tournament_id
      and (t.published or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  )
);

drop policy if exists pools_read on pool_groups;
create policy pools_read on pool_groups for select using (
  exists (
    select 1 from tournaments t
    where t.id = tournament_id
      and (t.published or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  )
);

drop policy if exists matches_read on matches;
create policy matches_read on matches for select using (true);

drop policy if exists snapshots_read on ranking_snapshots;
create policy snapshots_read on ranking_snapshots for select using (
  published or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin')
);

drop policy if exists snapshot_rows_read on ranking_snapshot_rows;
create policy snapshot_rows_read on ranking_snapshot_rows for select using (
  exists (
    select 1 from ranking_snapshots s
    where s.id = snapshot_id
      and (s.published or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  )
);

-- ---------- writes: admins only, enforced in policies AND functions ----------
drop policy if exists schools_write on schools;
create policy schools_write on schools for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

drop policy if exists teams_write on teams;
create policy teams_write on teams for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'));

drop policy if exists seasons_write on seasons;
create policy seasons_write on seasons for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

drop policy if exists tournaments_write on tournaments;
create policy tournaments_write on tournaments for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'));

drop policy if exists entries_write on tournament_entries;
create policy entries_write on tournament_entries for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'));

drop policy if exists pools_write on pool_groups;
create policy pools_write on pool_groups for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin'));

drop policy if exists matches_write on matches;
create policy matches_write on matches for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin') or has_role('scorekeeper'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin') or has_role('scorekeeper'));

-- Match events: insert/update flows exclusively through RPC functions.
drop policy if exists events_deny_direct on match_events;
create policy events_deny_direct on match_events for select using (true);

drop policy if exists players_write on players;
create policy players_write on players for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin') or has_role('coach'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin') or has_role('coach'));

drop policy if exists rosters_write on team_rosters;
create policy rosters_write on team_rosters for all
  using (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin') or has_role('coach'))
  with check (has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin') or has_role('coach'));

drop policy if exists configs_read on ranking_configs;
create policy configs_read on ranking_configs for select using (true);

drop policy if exists configs_write on ranking_configs;
create policy configs_write on ranking_configs for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

drop policy if exists snapshots_write on ranking_snapshots;
create policy snapshots_write on ranking_snapshots for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

drop policy if exists snapshot_rows_write on ranking_snapshot_rows;
create policy snapshot_rows_write on ranking_snapshot_rows for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

-- Users & roles: admins administer others; everyone may read their own profile.
drop policy if exists profiles_read on user_profiles;
create policy profiles_read on user_profiles for select using (
  id = auth.uid() or has_role('admin') or has_role('veldt_admin')
);

drop policy if exists profiles_admin on user_profiles;
create policy profiles_admin on user_profiles for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

drop policy if exists roles_read on role_assignments;
create policy roles_read on role_assignments for select using (
  user_id = auth.uid() or has_role('admin') or has_role('veldt_admin')
);

drop policy if exists roles_admin on role_assignments;
create policy roles_admin on role_assignments for all
  using (has_role('admin') or has_role('veldt_admin'))
  with check (has_role('admin') or has_role('veldt_admin'));

drop policy if exists audit_read on audit_logs;
create policy audit_read on audit_logs for select using (
  has_role('admin') or has_role('veldt_admin')
);

-- ---------- coaches & analysts: private reads over their own school ----------
drop policy if exists events_scoped_read on match_events;
create policy events_scoped_read on match_events for select using (
  team_id is null or in_my_school((select school_id from teams where id = team_id))
);

drop policy if exists players_scoped on players;
create policy players_scoped on players for select using (
  in_my_school(school_id) or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin')
);

drop policy if exists rosters_scoped on team_rosters;
create policy rosters_scoped on team_rosters for select using (
  in_my_school((select school_id from teams where id = team_id))
  or has_role('admin') or has_role('veldt_admin') or has_role('tournament_admin')
);

-- ---------- trigger: new auth user -> profile ----------
alter table public.user_profiles no force row level security;

create or replace function public.handle_new_auth_user() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, email, name)
  values (
    new.id,
    lower(new.email),
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do update
    set email = excluded.email,
        name = coalesce(nullif(excluded.name, ''), public.user_profiles.name);
  return new;
exception
  when unique_violation then
    update public.user_profiles
      set name = coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), name)
      where lower(email) = lower(new.email);
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- >>>>>>>>>>>>>>>>>>>> 004_seed.sql <<<<<<<<<<<<<<<<<<<<
-- 004_seed.sql — Canonical water polo event_types catalogue
-- Matches src/lib/domain/events.ts so record_match_event() RPC recognises all console events.

insert into event_types (type, label, category, scores, resets_shot_clock, defensive, description)
values
  -- Scoring
  ('goal', 'Goal', 'scoring', true, true, false, 'Field goal scored'),
  ('penalty_goal', 'Penalty goal', 'scoring', true, true, false, 'Penalty shot scored'),
  -- Shooting
  ('shot', 'Shot', 'shooting', false, false, false, 'Shot taken'),
  ('shot_on_target', 'Shot on target', 'shooting', false, false, false, 'Shot on target'),
  ('missed_shot', 'Missed shot', 'shooting', false, false, false, 'Shot missed'),
  ('block', 'Block', 'shooting', false, false, true, 'Field block'),
  ('gk_save', 'Goalkeeper save', 'shooting', false, false, true, 'Save by the goalkeeper'),
  -- Fouls & exclusions
  ('ordinary_foul', 'Ordinary foul', 'fouls', false, false, false, 'Ordinary foul'),
  ('exclusion_committed', 'Exclusion committed', 'fouls', false, false, false, '20-second exclusion, committed'),
  ('exclusion_earned', 'Exclusion earned', 'fouls', false, false, false, '20-second exclusion, earned'),
  ('penalty_awarded', 'Penalty awarded', 'fouls', false, false, false, 'Penalty foul awarded'),
  ('penalty_missed', 'Penalty missed', 'fouls', false, false, false, 'Penalty shot missed'),
  ('yellow_card', 'Yellow card', 'fouls', false, false, false, 'Yellow card'),
  ('red_card', 'Red card', 'fouls', false, false, false, 'Red card'),
  ('rolling_exclusion', 'Rolling exclusion', 'fouls', false, false, false, 'Rolling substitute exclusion'),
  -- Possession & defence
  ('steal', 'Steal', 'possession', false, true, false, 'Stole possession'),
  ('interception', 'Interception', 'possession', false, true, false, 'Intercepted a pass'),
  ('turnover', 'Turnover', 'possession', false, false, false, 'Lost possession'),
  ('possession_started', 'Possession started', 'possession', false, false, false, 'Team took possession'),
  ('possession_ended', 'Possession ended', 'possession', false, false, false, 'Team released possession'),
  ('corner_throw', 'Corner throw', 'possession', false, true, false, 'Corner throw / 20-second situation'),
  -- Attack & transition
  ('assist', 'Assist', 'attack', false, false, false, 'Final pass before a goal'),
  ('sprint_won', 'Sprint won', 'attack', false, false, false, 'Won the sprint'),
  ('sprint_lost', 'Sprint lost', 'attack', false, false, false, 'Lost the sprint'),
  ('rebound', 'Rebound', 'attack', false, false, false, 'Gained a rebound'),
  ('offensive_rebound', 'Offensive rebound', 'attack', false, false, false, 'Rebound in attack'),
  ('defensive_rebound', 'Defensive rebound', 'attack', false, false, false, 'Rebound in defence'),
  -- Game control
  ('timeout', 'Timeout', 'control', false, false, false, 'Team timeout'),
  ('period_start', 'Period start', 'control', false, false, false, 'Period started'),
  ('period_end', 'Period end', 'control', false, false, false, 'Period ended')
on conflict (type) do update set
  label = excluded.label,
  category = excluded.category,
  scores = excluded.scores,
  resets_shot_clock = excluded.resets_shot_clock,
  defensive = excluded.defensive,
  description = excluded.description;

-- >>>>>>>>>>>>>>>>>>>> 005_tournament_expiry_and_purchases.sql <<<<<<<<<<<<<<<<<<<<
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

-- >>>>>>>>>>>>>>>>>>>> 006_pool_standings.sql <<<<<<<<<<<<<<<<<<<<
-- 006_pool_standings.sql
-- Server-side utility function and view that calculates points:
-- 3 for win, 1 for draw, 0 for loss
-- and maintains pool standings automatically whenever a match result is finalized.

-- 1. View: Tournament Pool Standings
create or replace view tournament_pool_standings as
with match_results as (
  select
    m.tournament_id,
    m.id as match_id,
    e.team_id,
    coalesce(e.group_name, 'Pool A') as pool_name,
    case
      when m.home_team_id = e.team_id then m.home_score
      else m.away_score
    end as goals_for,
    case
      when m.home_team_id = e.team_id then m.away_score
      else m.home_score
    end as goals_against,
    case
      when (m.home_team_id = e.team_id and m.home_score > m.away_score) or
           (m.away_team_id = e.team_id and m.away_score > m.home_score) then 1
      else 0
    end as won,
    case
      when m.home_score = m.away_score then 1
      else 0
    end as drawn,
    case
      when (m.home_team_id = e.team_id and m.home_score < m.away_score) or
           (m.away_team_id = e.team_id and m.away_score < m.home_score) then 1
      else 0
    end as lost,
    -- Official Points Rule: 3 for Win, 1 for Draw, 0 for Loss
    case
      when (m.home_team_id = e.team_id and m.home_score > m.away_score) or
           (m.away_team_id = e.team_id and m.away_score > m.home_score) then 3
      when m.home_score = m.away_score then 1
      else 0
    end as points
  from tournament_entries e
  join matches m on m.tournament_id = e.tournament_id
    and (m.home_team_id = e.team_id or m.away_team_id = e.team_id)
  where m.status = 'completed'
),
aggregated_standings as (
  select
    e.tournament_id,
    coalesce(e.group_name, 'Pool A') as pool_name,
    e.team_id,
    count(mr.match_id) as played,
    coalesce(sum(mr.won), 0) as won,
    coalesce(sum(mr.drawn), 0) as drawn,
    coalesce(sum(mr.lost), 0) as lost,
    coalesce(sum(mr.goals_for), 0) as goals_for,
    coalesce(sum(mr.goals_against), 0) as goals_against,
    coalesce(sum(mr.goals_for) - sum(mr.goals_against), 0) as goal_difference,
    coalesce(sum(mr.points), 0) as points
  from tournament_entries e
  left join match_results mr on mr.tournament_id = e.tournament_id
    and mr.team_id = e.team_id
    and mr.pool_name = coalesce(e.group_name, 'Pool A')
  group by e.tournament_id, coalesce(e.group_name, 'Pool A'), e.team_id
)
select
  s.tournament_id,
  s.pool_name,
  s.team_id,
  t.name as team_name,
  sch.name as school_name,
  sch.logo_url as school_logo_url,
  s.played,
  s.won,
  s.drawn,
  s.lost,
  s.goals_for,
  s.goals_against,
  s.goal_difference,
  s.points,
  dense_rank() over (
    partition by s.tournament_id, s.pool_name
    order by s.points desc, s.goal_difference desc, s.goals_for desc, sch.name asc
  ) as position
from aggregated_standings s
join teams t on t.id = s.team_id
join schools sch on sch.id = t.school_id;

-- 2. Stored procedure: finalize match and update standings
create or replace function finalize_tournament_match(
  p_match_id uuid,
  p_actor text default 'system'
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_match matches;
  v_standings jsonb;
begin
  -- 1. Call finalise_match
  select * into v_match from finalise_match(p_match_id, p_actor);

  -- 2. Query updated pool standings for this tournament
  select jsonb_agg(row_to_json(s))
  into v_standings
  from tournament_pool_standings s
  where s.tournament_id = v_match.tournament_id;

  return jsonb_build_object(
    'match', to_jsonb(v_match),
    'standings', coalesce(v_standings, '[]'::jsonb),
    'finalized_at', now()
  );
end;
$$;

-- >>>>>>>>>>>>>>>>>>>> 007_launch_purchases_and_entitlements.sql <<<<<<<<<<<<<<<<<<<<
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

-- ---------- Backfill profiles for any existing auth.users ----------
insert into user_profiles (id, email, name)
select
  u.id,
  u.email,
  coalesce(u.raw_user_meta_data->>'name', split_part(u.email, '@', 1))
from auth.users u
where u.email is not null
on conflict do nothing;

-- ---------- Optional: grant veldt_admin if your account already exists ----------
insert into role_assignments (user_id, role, granted_by)
select id, 'veldt_admin', 'bootstrap'
from user_profiles
where lower(email) = 'contact@veldtanalytics.com'
on conflict (user_id, role) do nothing;

commit;

-- If you register contact@veldtanalytics.com AFTER running this script, run:
-- insert into role_assignments (user_id, role, granted_by)
-- select id, 'veldt_admin', 'bootstrap'
-- from user_profiles where lower(email) = 'contact@veldtanalytics.com'
-- on conflict (user_id, role) do nothing;
