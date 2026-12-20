// A scripted racer for track tests. It follows one route (the main lane plus
// any branch lanes named in `take`), aims through its gates and steps around
// trees in its lane. `brakeBefore` brakes for 40 m before that distance.
import { Run } from '../src/race/Run.mjs'

export function routeLine(level, take = []) {
  const chosen = level.lanes.filter((l) => l.id === 'main' || take.includes(l.id))
  const laneFor = (d) => {
    let pick = chosen[0]
    for (const l of chosen) if (l.id !== 'main' && d >= l.from && d <= l.to) pick = l
    return pick
  }
  const knots = []
  for (let d = -20; d <= level.length + 60; d += 6) knots.push([d, level.laneX(laneFor(d), d)])
  const pins = []
  for (const g of level.gates) {
    const d = -g.z
    const l = laneFor(d),
      c = level.laneX(l, d)
    const ring =
      g.rings.find((r) => r.lane === l.id) ??
      g.rings.reduce((a, b) => (Math.abs(a.x - c) < Math.abs(b.x - c) ? a : b))
    pins.push([d, ring.x, 9])
  }
  for (const t of level.trees) {
    const d = -t.z,
      l = laneFor(d)
    if (level.laneAt(t.x, d).lane !== l) continue
    const c = level.laneX(l, d),
      half = level.halfAt(l, d)
    const side = t.x > c ? -1 : 1
    let x = t.x + side * 2.6
    if (Math.abs(x - c) > half - 0.8) x = t.x - side * 2.6
    for (const k of [-5, 0, 3]) pins.push([d + k, x, 4])
  }
  const all = knots.filter(([d]) => !pins.some(([p, , w]) => Math.abs(p - d) < w)).concat(pins.map(([d, x]) => [d, x]))
  all.sort((a, b) => a[0] - b[0])
  return (d) => {
    let i = 1
    while (i < all.length - 1 && all[i][0] < d) i++
    const [d0, x0] = all[i - 1],
      [d1, x1] = all[i]
    const t = Math.max(0, Math.min(1, (d - d0) / (d1 - d0 || 1)))
    return x0 + (x1 - x0) * t
  }
}

export function drive(level, { take = [], brakeBefore = [], tuck = true } = {}) {
  const run = new Run(level)
  const line = routeLine(level, take)
  for (let n = 0; n < 9000 && !run.done; n++) {
    const p = run.player,
      d = -p.z,
      look = 7 + p.speed * 0.2
    const err = Math.atan2(line(d + look) - p.x, look) - p.heading
    const brake = brakeBefore.some((b) => d > b - 40 && d < b)
    run.advance({
      tuck: tuck && Math.abs(err) < 0.1,
      brake,
      left: err < -0.03,
      right: err > 0.03,
    })
  }
  return run
}
