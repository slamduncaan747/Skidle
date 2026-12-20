-- Skiddle: players, runs and play events.
-- Only the API (secret / service-role key) reads or writes these tables.
-- Row level security is on with no policies, so the public anon key sees nothing.

create table public.players (
  id uuid primary key,
  alias text not null,
  name text,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  first_day int not null,
  last_day int not null,
  days_played int not null default 1,
  streak int not null default 1,
  source text,
  medium text,
  campaign text,
  referrer text,
  device text,
  country text,
  tz text
);

create table public.runs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  player_id uuid not null references public.players (id) on delete cascade,
  day int not null,
  date_key date not null,
  mode text not null check (mode in ('daily', 'sprint')),
  course text not null,
  attempt int,
  -- verified | drift count toward leaderboards; mismatch | stale do not.
  status text not null check (status in ('verified', 'drift', 'mismatch', 'stale')),
  frames int not null,
  penalty int not null,
  total_ms int not null,
  passed smallint not null,
  gate_log text not null,
  pumps smallint not null,
  grazes smallint not null,
  peak_mph smallint not null,
  -- Branch lanes (shortcuts) the run took, e.g. {fox}.
  lanes text[] not null default '{}',
  splits_ms int[] not null default '{}',
  claim jsonb,
  inputs text not null,
  fingerprint text,
  device text,
  country text,
  client jsonb
);
create index runs_day_board on public.runs (day, mode, status, total_ms);
create index runs_player_day on public.runs (player_id, day);

create table public.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  player_id uuid not null,
  day int,
  kind text not null,
  data jsonb not null default '{}'
);
create index events_day_kind on public.events (day, kind);

alter table public.players enable row level security;
alter table public.runs enable row level security;
alter table public.events enable row level security;

-- Each player's fastest counted run per day and mode.
create view public.daily_best with (security_invoker = true) as
select distinct on (day, mode, player_id)
  id, player_id, day, date_key, mode, course, total_ms, frames, penalty, passed,
  gate_log, pumps, grazes, peak_mph, lanes, attempt, device, country, created_at
from public.runs
where status in ('verified', 'drift')
order by day, mode, player_id, total_ms, id;

-- Insert or refresh a player when they finish a run. Tracks days played and
-- the current daily streak; attribution is kept from the first visit.
create function public.touch_player(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d int := (p ->> 'day')::int;
begin
  insert into public.players as cur (
    id, alias, first_day, last_day, source, medium, campaign, referrer,
    device, country, tz
  ) values (
    (p ->> 'id')::uuid, p ->> 'alias', d, d, p ->> 'source', p ->> 'medium',
    p ->> 'campaign', p ->> 'referrer', p ->> 'device', p ->> 'country', p ->> 'tz'
  )
  on conflict (id) do update set
    last_seen = now(),
    device = coalesce(excluded.device, cur.device),
    country = coalesce(excluded.country, cur.country),
    tz = coalesce(excluded.tz, cur.tz),
    days_played = cur.days_played + (d > cur.last_day)::int,
    streak = case
      when d <= cur.last_day then cur.streak
      when d = cur.last_day + 1 then cur.streak + 1
      else 1 end,
    last_day = greatest(cur.last_day, d);
end $$;

-- Rank (1 = fastest) among players with a counted run that day.
create function public.player_standing(p_day int, p_mode text, p_player uuid)
returns table (rank bigint, players bigint, best_ms int)
language sql stable security definer set search_path = '' as $$
  with best as (
    select player_id, total_ms from public.daily_best
    where day = p_day and mode = p_mode
  ), me as (select total_ms from best where player_id = p_player)
  select
    (select count(*) from best where best.total_ms < me.total_ms) + 1,
    (select count(*) from best),
    me.total_ms
  from me;
$$;

revoke all on function public.touch_player(jsonb) from public, anon, authenticated;
revoke all on function public.player_standing(int, text, uuid) from public, anon, authenticated;
grant execute on function public.touch_player(jsonb) to service_role;
grant execute on function public.player_standing(int, text, uuid) to service_role;

-- ---------------------------------------------------------------- analytics

-- One row per day: who played, how fast, how clean.
create view public.daily_summary with (security_invoker = true) as
select
  b.day,
  min(b.date_key) as date_key,
  min(b.course) as course,
  count(*) as players,
  (select count(*) from public.runs r where r.day = b.day and r.mode = 'daily') as runs,
  count(*) filter (where p.first_day = b.day) as new_players,
  min(b.total_ms) as best_ms,
  percentile_disc(0.5) within group (order by b.total_ms) as median_ms,
  round(avg((b.penalty = 0)::int) * 100, 1) as clean_pct,
  round(avg(b.pumps), 2) as avg_pumps,
  count(*) filter (where b.device = 'touch') as touch_players,
  count(distinct b.country) as countries
from public.daily_best b
join public.players p on p.id = b.player_id
where b.mode = 'daily'
group by b.day;

-- How often each shortcut lane shows up in players' best runs, and how fast
-- those runs were. Lanes nobody took have no row.
create view public.daily_lines with (security_invoker = true) as
with totals as (
  select day, count(*) as players from public.daily_best where mode = 'daily' group by day
)
select b.day, l.lane, count(*) as players,
  round(100.0 * count(*) / min(t.players), 1) as pct,
  percentile_disc(0.5) within group (order by b.total_ms) as median_ms
from public.daily_best b
cross join lateral unnest(b.lanes) as l (lane)
join totals t on t.day = b.day
where b.mode = 'daily'
group by b.day, l.lane;

-- Funnel from page view to finished run to share.
create view public.daily_funnel with (security_invoker = true) as
select
  day,
  count(distinct player_id) filter (where kind = 'session') as visitors,
  count(distinct player_id) filter (where kind = 'start') as starters,
  count(*) filter (where kind = 'start') as starts,
  count(*) filter (where kind = 'abandon') as abandons,
  count(distinct player_id) filter (where kind = 'share') as sharers
from public.events
where day is not null
group by day;

-- Share of each first-day cohort that came back on later days.
create view public.retention with (security_invoker = true) as
with played as (select distinct player_id, day from public.runs)
select
  p.first_day as cohort_day,
  count(distinct p.id) as players,
  round(100.0 * count(distinct d1.player_id) / count(distinct p.id), 1) as d1_pct,
  round(100.0 * count(distinct d7.player_id) / count(distinct p.id), 1) as d7_pct,
  round(100.0 * count(distinct d30.player_id) / count(distinct p.id), 1) as d30_pct
from public.players p
left join played d1 on d1.player_id = p.id and d1.day = p.first_day + 1
left join played d7 on d7.player_id = p.id and d7.day = p.first_day + 7
left join played d30 on d30.player_id = p.id and d30.day = p.first_day + 30
group by p.first_day;

-- Where new players come from (utm_source / ref / referrer host).
create view public.acquisition with (security_invoker = true) as
select first_day as day, coalesce(nullif(source, ''), 'direct') as source,
  count(*) as new_players
from public.players
group by 1, 2;

-- Public bucket for the daily video packages read by the studio page.
insert into storage.buckets (id, name, public)
values ('reels', 'reels', true)
on conflict (id) do nothing;
