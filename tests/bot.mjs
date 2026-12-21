// A scripted racer for track tests. It follows one route (the main lane plus
// any branch lanes named in `take`), aims through its gates and steps around
// trees in its lane. `brakeBefore` brakes for 40 m before that distance.
import { Run } from '../src/race/Run.mjs'

// Plan a line down the chosen route with dynamic programming: stay inside the
// lanes, keep clear of every tree and rock, and change direction gently.
// The lane a branch leaves from: main, or another branch it splits off.
function parentOf(level, l) {
  const inside = (o, d) => d >= o.from && d <= o.to && Math.abs(level.laneX(l, d) - level.laneX(o, d)) + level.halfAt(l, d) <= level.halfAt(o, d) + 0.5
  return level.lanes.find((o) => o !== l && o.id !== 'main' && inside(o, l.from) && inside(o, l.to)) || level.lanes[0]
}

export function routeLine(level, take = []) {
  // Taking a nested branch means taking the branch it splits off too.
  const ids = new Set(take)
  for (const l of level.lanes) if (ids.has(l.id)) for (let p = parentOf(level, l); p.id !== 'main'; p = parentOf(level, p)) ids.add(p.id)
  const chosen = level.lanes.filter((l) => l.id !== 'main' && ids.has(l.id))
  const main = level.lanes[0]
  const span = (l, d) => [level.laneX(l, d) - level.halfAt(l, d) + 1.4, level.laneX(l, d) + level.halfAt(l, d) - 1.4]
  function corridor(d) {
    // The innermost chosen branch here wins; it blends in from its parent.
    const branch = chosen.filter((l) => d >= l.from && d <= l.to).sort((a, b) => b.from - a.from)[0]
    if (!branch) return [span(main, d)]
    if (d < branch.from + 18 || d > branch.to - 18) {
      const parent = parentOf(level, branch)
      return [span(parent, d), span(branch, d)]
    }
    return [span(branch, d)]
  }
  const step = 3,
    grid = 0.5,
    reach = step * 0.9
  const obstacles = level.trees.map((t) => ({ d: -t.z, x: t.x, r: t.r + 1.8 }))
  const blocked = (x, d) => obstacles.some((o) => Math.abs(o.d - d) < o.r + 2.5 && Math.abs(o.x - x) < o.r)
  const rows = []
  for (let d = 0; d <= level.length + 30; d += step) {
    const xs = []
    for (const [lo, hi] of corridor(d)) for (let x = lo; x <= hi; x += grid) if (!blocked(x, d)) xs.push(x)
    const mid = corridor(d).map(([lo, hi]) => (lo + hi) / 2)
    rows.push({ d, xs, mid })
  }
  let prev = rows[0].xs.map((x) => ({ x, cost: Math.abs(x - level.center(0)) * 10, from: -1 }))
  const table = [prev]
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i],
      out = []
    for (const x of row.xs) {
      let best = null
      for (let j = 0; j < prev.length; j++) {
        const dx = x - prev[j].x
        if (Math.abs(dx) > reach) continue
        const c = prev[j].cost + dx * dx * 0.6
        if (!best || c < best.cost) best = { x, cost: c, from: j }
      }
      if (!best) continue
      const centre = Math.min(...row.mid.map((m) => Math.abs(x - m)))
      best.cost += 0.015 * centre * centre
      out.push(best)
    }
    if (!out.length) throw new Error('no line at ' + row.d + ' on ' + level.id + ' ' + take)
    table.push(out)
    prev = out
  }
  const knots = []
  let k = prev.reduce((a, b, i) => (b.cost < prev[a].cost ? i : a), 0)
  for (let i = table.length - 1; i >= 0; i--) {
    knots.unshift([rows[i].d, table[i][k].x])
    k = table[i][k].from
  }
  return (d) => {
    const i = Math.max(0, Math.min(knots.length - 2, Math.floor(d / step)))
    const [d0, x0] = knots[i],
      [d1, x1] = knots[i + 1]
    const t = Math.max(0, Math.min(1, (d - d0) / (d1 - d0)))
    return x0 + (x1 - x0) * t
  }
}

export function drive(level, { take = [], brakeBefore = [], tuck = true, bonus = false } = {}) {
  const run = new Run(level)
  const line = routeLine(level, take)
  for (let n = 0; n < 9000 && !run.done; n++) {
    const p = run.player,
      d = -p.z,
      look = 7 + p.speed * 0.2
    const err = Math.atan2(line(d + look) - p.x, look) - p.heading
    const brake = brakeBefore.some((b) => d > b - 40 && d < b)
    run.advance({
      tuck:
        tuck &&
        Math.abs(err) < 0.1 &&
        !level.inMoguls?.(p.x, d) &&
        // Roller air needs a released tuck.
        !(bonus && level.bonus?.some((b) => b.air && b.d - d > 0 && b.d - d < 30)),
      brake,
      left: err < -0.03,
      right: err > 0.03,
    })
  }
  return run
}
