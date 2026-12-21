// Turns a day's stored runs into the video's cast list and the day's stats.
// Every run is replayed again here, so the video only shows runs that the
// current simulation reproduces exactly.
import { dailyCourse, dateKeyForPuzzle } from '../../src/daily/Daily.mjs'
import { playerAlias } from '../../src/daily/Alias.mjs'
import { replayRun, simFingerprint } from '../../src/race/Replay.mjs'
import { bestPerPlayer } from '../../server/stores/memory.mjs'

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

export function analyzeDay(input) {
  const steps = analyzeDaySteps(input)
  let step = steps.next()
  while (!step.done) step = steps.next()
  return step.value
}

// The same, one replayed run per step, so a browser can spread the work out:
// call next() until done; the final value is { course, stats, cast }. Each
// step's value is [runs replayed, runs to replay]. totalRuns: when only the
// counted runs were fetched, how many runs the day had in all.
export function* analyzeDaySteps({ day, runs, players = [], mode = 'medium', totalRuns }) {
  const dateKey = dateKeyForPuzzle(day)
  const course = dailyCourse(dateKey, mode === 'daily' ? 'medium' : mode)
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
  const toReplay = runs.filter((r) => COUNTED.has(r.status))
  for (const r of toReplay) {
    yield [counted.length + diverged, toReplay.length]
    const replay = replayRun(course, r.inputs)
    if (
      !replay.done ||
      replay.frames !== r.frames ||
      replay.penalty !== r.penalty ||
      (replay.bonus || 0) !== (r.bonus || 0)
    ) {
      diverged++
      continue
    }
    // Trees and rocks this run hit (indices into course.trees), and walls.
    const obstacles = [...replay.hit].filter((t) => t.kind === 'tree' || t.kind === 'rock')
    counted.push({
      ...r,
      hits: obstacles.map((t) => course.trees.indexOf(t)),
      scrapes: replay.scrapes || 0,
      short: replay.short || 0, // jumps that came up short, into a pit or crevasse
    })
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
      d: -g.z,
      rings: g.rings.length,
      tight: g.rings.every((r) => r.r < 4),
      missPct: pct(missAll, counted.length),
      firstTryMissPct: pct(missFirst, firsts.length),
    }
  })
  const hardest = gates.reduce((a, b) => (b.missPct > a.missPct ? b : a), gates[0])
  // Where best runs hit trees and rocks, by the course's named sections.
  const zoneHits = new Map()
  for (const r of best) {
    const zones = new Set(r.hits.map((i) => course.getZoneName(course.trees[i].z)))
    for (const zone of zones) zoneHits.set(zone, (zoneHits.get(zone) || 0) + 1)
  }
  const crashZones = [...zoneHits]
    .map(([zone, n]) => ({ zone, players: n, pct: pct(n, best.length) }))
    .sort((a, b) => b.players - a.players)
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
  // Branch lanes: how many players' best runs used each, and whether it paid.
  const median = (rows) => quantile(rows.map((r) => r.total_ms).sort((a, b) => a - b), 0.5)
  const lines = course.lanes.slice(1).map((l) => {
    const took = best.filter((r) => (r.lanes || []).includes(l.id))
    const skipped = best.filter((r) => !(r.lanes || []).includes(l.id))
    return {
      lane: l.id,
      name: l.name,
      players: took.length,
      pct: pct(took.length, best.length),
      medianMs: median(took),
      skippedMedianMs: median(skipped),
      winner: !!best[0] && (best[0].lanes || []).includes(l.id),
      secret: !!l.secret,
    }
  })
  const stats = {
    day,
    dateKey,
    mode,
    course: course.courseId,
    track: { id: course.def.id, name: course.name, mirrored: course.mirrored, tagline: course.tagline },
    fingerprint,
    players: best.length,
    runs: totalRuns ?? runs.length,
    countedRuns: counted.length,
    attemptsPerPlayer: best.length ? Math.round((counted.length / best.length) * 10) / 10 : 0,
    newPlayers: dayPlayers.filter((p) => p.first_day === day).length,
    bestMs: times[0] ?? null,
    p10Ms: quantile(times, 0.1),
    medianMs: quantile(times, 0.5),
    p90Ms: quantile(times, 0.9),
    histogram: { fromMs: times.length ? Math.floor(times[0] / 2000) * 2000 : 0, binMs: 2000, counts: histogram },
    // Clean: no missed gate and no tree or rock hit.
    cleanPct: pct(
      best.filter((r) => r.penalty === 0 && r.hits.length === 0).length,
      best.length,
    ),
    allPumpsPct: course.rollers.length
      ? pct(best.filter((r) => r.pumps === course.rollers.length).length, best.length)
      : null,
    crashPct: pct(counted.filter((r) => r.hits.length > 0).length, counted.length),
    scrapePct: pct(counted.filter((r) => r.scrapes > 0).length, counted.length),
    // Runs that fell into a crevasse, on tracks that have them.
    crevassePct: course.jumps.some((j) => j.crevasse)
      ? pct(counted.filter((r) => r.short > 0).length, counted.length)
      : null,
    crashZones,
    hardestZone: crashZones[0] && crashZones[0].players > 1 ? crashZones[0] : null,
    bonusGates: (course.bonus || []).length,
    allBonusPct: (course.bonus || []).length
      ? pct(best.filter((r) => (r.bonus || 0) === course.bonus.length).length, best.length)
      : null,
    topSpeedMph: counted.reduce((m, r) => Math.max(m, r.peak_mph), 0),
    lines,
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
    lanes: r.lanes || [],
  }))
  return { course, stats, cast }
}
