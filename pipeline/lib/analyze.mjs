// Turns a day's stored runs into the video's cast list and the day's stats.
// Every run is replayed again here, so the video only shows runs that the
// current simulation reproduces exactly.
import { dailyCourse, dateKeyForDay } from '../../src/daily/Daily.mjs'
import { playerAlias } from '../../src/daily/Alias.mjs'
import { replayRun, simFingerprint } from '../../src/race/Replay.mjs'
import { bestPerPlayer } from '../../server/stores/file.mjs'

const COUNTED = new Set(['verified', 'drift'])

function quantile(sorted, q) {
  if (!sorted.length) return null
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]
}

function tally(values) {
  const counts = {}
  for (const v of values) counts[v || 'unknown'] = (counts[v || 'unknown'] || 0) + 1
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([key, count]) => ({ key, count }))
}

const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : 0)

export function analyzeDay({ day, runs, players = [], mode = 'daily' }) {
  const dateKey = dateKeyForDay(day)
  const course = dailyCourse(dateKey, mode === 'sprint')
  const fingerprint = simFingerprint()
  const warnings = []
  const otherRules = runs.filter((r) => r.fingerprint && r.fingerprint !== fingerprint)
  if (otherRules.length)
    warnings.push(
      `${otherRules.length} of ${runs.length} runs were recorded with different ` +
        `simulation code (fingerprint ≠ ${fingerprint}). They are replayed with ` +
        `today's code and dropped if they no longer match.`,
    )
  // Replay counted runs; keep the ones that still reproduce their result.
  const counted = []
  let diverged = 0
  for (const r of runs) {
    if (!COUNTED.has(r.status)) continue
    const replay = replayRun(course, r.inputs)
    if (!replay.done || replay.frames !== r.frames || replay.penalty !== r.penalty) {
      diverged++
      continue
    }
    counted.push(r)
  }
  if (diverged) warnings.push(`${diverged} runs no longer replay to their stored result.`)

  const best = bestPerPlayer(counted)
  const byId = new Map(players.map((p) => [p.id, p]))
  const firstAttempt = new Map()
  for (const r of counted)
    if (!firstAttempt.has(r.player_id) || r.id < firstAttempt.get(r.player_id).id)
      firstAttempt.set(r.player_id, r)

  const gates = course.gates.map((g, i) => {
    const missAll = counted.filter((r) => r.gate_log[i] === '0').length
    const firsts = [...firstAttempt.values()]
    const missFirst = firsts.filter((r) => r.gate_log[i] === '0').length
    return {
      gate: i + 1,
      side: g.side,
      missPct: pct(missAll, counted.length),
      firstTryMissPct: pct(missFirst, firsts.length),
    }
  })
  const hardest = gates.reduce((a, b) => (b.missPct > a.missPct ? b : a), gates[0])
  const times = best.map((r) => r.total_ms)
  const histogram = []
  if (times.length) {
    const lo = Math.floor(times[0] / 2000) * 2000
    for (const t of times) {
      const i = Math.floor((t - lo) / 2000)
      histogram[i] = (histogram[i] || 0) + 1
    }
    for (let i = 0; i < histogram.length; i++) histogram[i] ||= 0
  }
  const dayPlayers = best.map((r) => byId.get(r.player_id) || {})
  const stats = {
    day,
    dateKey,
    mode,
    course: course.id,
    fingerprint,
    players: best.length,
    runs: runs.length,
    countedRuns: counted.length,
    attemptsPerPlayer: best.length ? Math.round((counted.length / best.length) * 10) / 10 : 0,
    newPlayers: dayPlayers.filter((p) => p.first_day === day).length,
    bestMs: times[0] ?? null,
    p10Ms: quantile(times, 0.1),
    medianMs: quantile(times, 0.5),
    p90Ms: quantile(times, 0.9),
    histogram: { fromMs: times.length ? Math.floor(times[0] / 2000) * 2000 : 0, binMs: 2000, counts: histogram },
    cleanPct: pct(best.filter((r) => r.penalty === 0).length, best.length),
    allPumpsPct: pct(best.filter((r) => r.pumps === course.rollers.length).length, best.length),
    treeGrazePct: pct(counted.filter((r) => r.grazes > 0).length, counted.length),
    topSpeedKmh: counted.reduce((m, r) => Math.max(m, r.peak_kmh), 0),
    gates,
    hardestGate: hardest && hardest.missPct > 0 ? hardest : null,
    devices: tally(best.map((r) => r.device)),
    countries: tally(dayPlayers.map((p) => p.country)).filter((c) => c.key !== 'unknown'),
    sources: tally(dayPlayers.map((p) => p.source)),
    leaderboard: best.slice(0, 10).map((r, i) => ({
      rank: i + 1,
      alias: playerAlias(r.player_id),
      totalMs: r.total_ms,
      penalty: r.penalty,
    })),
    warnings,
  }
  // Everyone's best run, fastest first, ready to replay in the video.
  const cast = best.map((r, i) => ({
    rank: i + 1,
    id: r.player_id,
    alias: playerAlias(r.player_id),
    inputs: r.inputs,
    frames: r.frames,
    totalMs: r.total_ms,
    penalty: r.penalty,
  }))
  return { course, stats, cast }
}
