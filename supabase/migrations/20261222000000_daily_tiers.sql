-- Every day now has three tracks (easy, medium, hard), each with its own
-- board. A run's mode is its tier. Old 'daily' rows stay as they were.
alter table public.runs drop constraint if exists runs_mode_check;
alter table public.runs
  add constraint runs_mode_check check (mode in ('daily', 'sprint', 'easy', 'medium', 'hard'));

-- The day summary follows the medium board, the day's headline track.
create or replace view public.daily_summary with (security_invoker = true) as
select
  b.day,
  min(b.date_key) as date_key,
  min(b.course) as course,
  count(*) as players,
  (select count(*) from public.runs r where r.day = b.day and r.mode in ('daily', 'medium')) as runs,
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
where b.mode in ('daily', 'medium')
group by b.day;
