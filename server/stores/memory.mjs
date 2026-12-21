// A store kept in memory. Pure JavaScript, so it runs in the admin page (for
// rehearsal days) as well as in Node, where file.mjs wraps it to save to a
// folder. Not for production: Supabase is (see supabase.mjs).
const COUNTED = new Set(['verified', 'drift'])

// One row per player: their fastest counted run, ties to the earlier run.
export function bestPerPlayer(runs) {
  const best = new Map()
  for (const r of runs) {
    if (!COUNTED.has(r.status)) continue
    const b = best.get(r.player_id)
    if (!b || r.total_ms < b.total_ms || (r.total_ms === b.total_ms && r.id < b.id))
      best.set(r.player_id, r)
  }
  return [...best.values()].sort((a, b) => a.total_ms - b.total_ms || a.id - b.id)
}

const median = (values) => {
  const s = values.slice().sort((a, b) => a - b)
  return s.length ? s[Math.floor(s.length / 2)] : null
}
const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null)

// The same rows as the Supabase analytics views (supabase/migrations), worked
// out from memory, so the admin page reads alike against either store.
export function overviewOf(runs, players, events) {
  const days = [...new Set(runs.map((r) => r.day))].sort((a, b) => b - a)
  const byId = new Map(players.map((p) => [p.id, p]))
  const summary = days.map((day) => {
    const best = bestPerPlayer(runs.filter((r) => r.day === day && r.mode === 'medium'))
    return {
      day,
      date_key: best[0]?.date_key ?? null,
      course: best[0]?.course ?? null,
      players: best.length,
      runs: runs.filter((r) => r.day === day).length,
      new_players: best.filter((r) => byId.get(r.player_id)?.first_day === day).length,
      best_ms: best[0]?.total_ms ?? null,
      median_ms: median(best.map((r) => r.total_ms)),
      clean_pct: pct(best.filter((r) => r.penalty === 0 && !r.grazes).length, best.length),
      crash_pct: pct(best.filter((r) => r.grazes > 0).length, best.length),
      touch_players: best.filter((r) => r.device === 'touch').length,
      countries: new Set(best.map((r) => r.country).filter(Boolean)).size,
    }
  })
  const funnel = [...new Set(events.map((e) => e.day).filter((d) => d != null))]
    .sort((a, b) => b - a)
    .map((day) => {
      const of = (kind) => events.filter((e) => e.day === day && e.kind === kind)
      const people = (kind) => new Set(of(kind).map((e) => e.player_id)).size
      return {
        day,
        visitors: people('session'),
        starters: people('start'),
        starts: of('start').length,
        abandons: of('abandon').length,
        sharers: people('share'),
      }
    })
  const played = new Set(runs.map((r) => r.player_id + ':' + r.day))
  const cohorts = [...new Set(players.map((p) => p.first_day))].sort((a, b) => b - a)
  const retention = cohorts.map((day) => {
    const cohort = players.filter((p) => p.first_day === day)
    const back = (n) => pct(cohort.filter((p) => played.has(p.id + ':' + (day + n))).length, cohort.length)
    return { cohort_day: day, players: cohort.length, d1_pct: back(1), d7_pct: back(7), d30_pct: back(30) }
  })
  const sources = new Map()
  for (const p of players) {
    const key = p.first_day + ':' + (p.source || 'direct')
    sources.set(key, (sources.get(key) || 0) + 1)
  }
  const acquisition = [...sources]
    .map(([key, n]) => {
      const [day, source] = key.split(/:(.*)/)
      return { day: Number(day), source, new_players: n }
    })
    .sort((a, b) => b.day - a.day || b.new_players - a.new_players)
  return { summary, funnel, retention, acquisition }
}

// persist: optional { players(map), run(row), events(rows) } hooks called
// after each write (file.mjs saves to disk with them).
export function memoryStore({
  players: seedPlayers = [],
  runs: seedRuns = [],
  events: seedEvents = [],
  persist = {},
  kind = 'memory',
} = {}) {
  const players = new Map(seedPlayers.map((p) => [p.id, p]))
  const runs = seedRuns.slice()
  const events = seedEvents.slice()
  let seq = runs.reduce((m, r) => Math.max(m, r.id), 0)
  const forDay = (day, mode) => runs.filter((r) => r.day === day && r.mode === mode)

  return {
    kind,
    async upsertPlayer(p) {
      const now = new Date().toISOString()
      const old = players.get(p.id)
      if (!old) {
        const { day, ...rest } = p
        players.set(p.id, {
          ...rest,
          created_at: now,
          last_seen: now,
          first_day: day,
          last_day: day,
          days_played: 1,
          streak: 1,
        })
      } else {
        const newDay = p.day > old.last_day
        players.set(p.id, {
          ...old,
          last_seen: now,
          device: p.device ?? old.device,
          country: p.country ?? old.country,
          tz: p.tz ?? old.tz,
          last_day: Math.max(old.last_day, p.day),
          days_played: old.days_played + (newDay ? 1 : 0),
          streak: !newDay ? old.streak : p.day === old.last_day + 1 ? old.streak + 1 : 1,
        })
      }
      persist.players?.(players)
    },
    async insertRun(row) {
      const stored = { id: ++seq, created_at: new Date().toISOString(), ...row }
      runs.push(stored)
      persist.run?.(stored)
      return stored
    },
    async standing(day, mode, playerId) {
      const best = bestPerPlayer(forDay(day, mode))
      const i = best.findIndex((r) => r.player_id === playerId)
      if (i < 0) return { rank: null, players: best.length, bestMs: null }
      const rank = best.filter((r) => r.total_ms < best[i].total_ms).length + 1
      return { rank, players: best.length, bestMs: best[i].total_ms }
    },
    async leaderboard(day, mode, limit) {
      return bestPerPlayer(forDay(day, mode)).slice(0, limit)
    },
    async runsForDay(day, mode = 'medium') {
      return forDay(day, mode)
    },
    async playersByIds(ids) {
      return ids.map((id) => players.get(id)).filter(Boolean).map((p) => ({ ...p }))
    },
    async insertEvents(rows) {
      const at = new Date().toISOString()
      const stored = rows.map((r) => ({ created_at: at, ...r }))
      events.push(...stored)
      persist.events?.(stored)
    },
    async overview() {
      return overviewOf(runs, [...players.values()], events)
    },
  }
}
