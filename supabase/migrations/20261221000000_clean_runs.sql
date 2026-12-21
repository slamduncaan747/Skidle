-- Daily tracks became gate-free races on 2026-12-21. A clean run now means no
-- missed gate and no tree or rock hit (runs.grazes counts those hits), and the
-- summary gains crash_pct: the share of players whose best run hit something.
create or replace view public.daily_summary with (security_invoker = true) as
select
  b.day,
  min(b.date_key) as date_key,
  min(b.course) as course,
  count(*) as players,
  (select count(*) from public.runs r where r.day = b.day and r.mode = 'daily') as runs,
  count(*) filter (where p.first_day = b.day) as new_players,
  min(b.total_ms) as best_ms,
  percentile_disc(0.5) within group (order by b.total_ms) as median_ms,
  round(avg((b.penalty = 0 and b.grazes = 0)::int) * 100, 1) as clean_pct,
  round(avg(b.pumps), 2) as avg_pumps,
  count(*) filter (where b.device = 'touch') as touch_players,
  count(distinct b.country) as countries,
  round(avg((b.grazes > 0)::int) * 100, 1) as crash_pct
from public.daily_best b
join public.players p on p.id = b.player_id
where b.mode = 'daily'
group by b.day;
