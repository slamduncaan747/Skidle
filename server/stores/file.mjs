// A store kept in memory and, when given a folder, appended to JSON files.
// For local development, tests and offline pipeline runs. Not for production.
import fs from 'node:fs'
import path from 'node:path'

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

export function fileStore(dir) {
  const files = dir && {
    players: path.join(dir, 'players.json'),
    runs: path.join(dir, 'runs.jsonl'),
    events: path.join(dir, 'events.jsonl'),
  }
  const read = (file) =>
    fs.existsSync(file)
      ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      : []
  if (dir) fs.mkdirSync(dir, { recursive: true })
  const players = new Map(
    dir && fs.existsSync(files.players)
      ? Object.entries(JSON.parse(fs.readFileSync(files.players, 'utf8')))
      : [],
  )
  const runs = dir ? read(files.runs) : []
  let seq = runs.reduce((m, r) => Math.max(m, r.id), 0)
  const append = (file, rows) => {
    if (dir) fs.appendFileSync(file, rows.map((r) => JSON.stringify(r) + '\n').join(''))
  }
  const savePlayers = () => {
    if (dir) fs.writeFileSync(files.players, JSON.stringify(Object.fromEntries(players)))
  }
  const forDay = (day, mode) => runs.filter((r) => r.day === day && r.mode === mode)

  return {
    kind: 'file',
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
      savePlayers()
    },
    async insertRun(row) {
      const stored = { id: ++seq, created_at: new Date().toISOString(), ...row }
      runs.push(stored)
      append(files?.runs, [stored])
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
    async runsForDay(day, mode = 'daily') {
      return forDay(day, mode)
    },
    async playersByIds(ids) {
      return ids.map((id) => players.get(id)).filter(Boolean).map((p) => ({ ...p }))
    },
    async insertEvents(rows) {
      const at = new Date().toISOString()
      append(files?.events, rows.map((r) => ({ created_at: at, ...r })))
    },
  }
}
