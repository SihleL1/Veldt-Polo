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
