-- Bonus gates take whole seconds off a run. total_ms already includes them;
-- the count is kept so replays can be checked and the day's stats report it.
alter table public.runs add column bonus smallint not null default 0;

create or replace view public.daily_best with (security_invoker = true) as
select distinct on (day, mode, player_id)
  id, player_id, day, date_key, mode, course, total_ms, frames, penalty, passed,
  gate_log, pumps, grazes, peak_mph, lanes, attempt, device, country, created_at,
  bonus
from public.runs
where status in ('verified', 'drift')
order by day, mode, player_id, total_ms, id;
