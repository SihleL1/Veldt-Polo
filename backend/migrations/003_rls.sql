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
    -- Handle case where an invited profile row already exists with the same email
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
