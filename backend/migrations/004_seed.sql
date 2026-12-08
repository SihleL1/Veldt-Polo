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
