// Every map a bot or RL skier can ski: the hand-built levels plus an endless
// supply of procedural training courses that follow the same course shape.
import { sunridge } from '../levels/Sunridge.mjs'
import { cometPass } from '../levels/Comet.mjs'
import { tracks } from '../tracks/Tracks.mjs'
import { buildTrack } from '../tracks/Track.mjs'
import { dailyTrack } from '../tracks/Daily.mjs'
import { seededRandom } from './Random.mjs'

// Named courses. Each daily track also comes mirrored, as the rotation runs it.
export const courseCatalog = {
  sunridge: () => sunridge(false),
  sprint: () => sunridge(true),
  comet: () => cometPass(),
}
for (const def of tracks) {
  courseCatalog[def.id] = () => buildTrack(def)
  courseCatalog[def.id + '/mirror'] = () => buildTrack(def, true)
}

/**
 * A random course with the same interface as Sunridge. Training on many of
 * these teaches a policy to read gates, ice, powder and rollers in general
 * instead of memorising one hill.
 */
export function trainingCourse(seed = 1, options = {}) {
  const { minLength = 380, maxLength = 1150 } = options
  const rand = seededRandom(seed)
  const range = (a, b) => a + (b - a) * rand()
  const length = Math.round(range(minLength, maxLength) / 10) * 10
  const halfWidth = 46

  // Elevation profile: random pitches, sampled every metre for fast lookup.
  const span = length + 260
  const base = new Float64Array(span + 2)
  let elevation = 40 + length * 0.25,
    nextChange = 0,
    slope = 0.2
  for (let d = 0; d <= span + 1; d++) {
    if (d >= nextChange) {
      slope = d > length ? 0.04 : range(0.15, 0.29)
      nextChange = d + range(90, 220)
    }
    base[d] = elevation
    elevation -= slope
  }

  // Features are placed along the course in order so they never overlap.
  const gates = [],
    rollers = [],
    ice = [],
    powder = [],
    trees = []
  let cursor = range(60, 140)
  let rollerZone = null
  while (cursor < length - 70) {
    const pick = rand()
    if (pick < 0.5) {
      // Slalom section: alternating flags around a drifting centre.
      const count = 3 + Math.floor(rand() * 7)
      const spacing = range(24, 40)
      // Keep the swing rideable: Sunridge uses about 6 m of offset per 30 m of spacing.
      const offset = range(4, Math.min(7.5, spacing * 0.21))
      const centre = range(-3, 3)
      let side = rand() < 0.5 ? -1 : 1
      for (let i = 0; i < count && cursor < length - 50; i++) {
        gates.push({
          z: -cursor,
          x: centre + side * offset,
          side: side < 0 ? 'LEFT' : 'RIGHT',
          color: side < 0 ? 'RED' : 'BLUE',
        })
        side = -side
        cursor += spacing
      }
      cursor += range(20, 60)
    } else if (pick < 0.68 && !rollerZone) {
      const crests = 2 + Math.floor(rand() * 3)
      const wave = range(42, 60)
      rollerZone = { start: cursor, wave, crests, amp: range(0.9, 1.5) }
      for (let i = 0; i < crests; i++) rollers.push(cursor + 10 + wave * (i + 0.25))
      cursor += 20 + wave * crests + 30
    } else if (pick < 0.84) {
      const len = range(80, 170)
      ice.push({ start: cursor, end: cursor + len, sway: range(-5, 5), half: range(6, 11) })
      cursor += len + range(10, 40)
    } else {
      // Powder lane with a few trees on one side; the groomed side stays open.
      const len = range(110, 190)
      const side = rand() < 0.5 ? -1 : 1
      const inner = range(3.5, 7)
      powder.push({ start: cursor, end: cursor + len, side, inner })
      for (let z = cursor + 15; z < cursor + len - 10; z += range(14, 26))
        trees.push({ x: side * range(inner + 3, 18), z: -z, r: 0.85 })
      cursor += len + range(10, 40)
    }
  }
  if (!gates.length) {
    // Every course needs at least a short slalom to be worth racing.
    const start = Math.min(length - 140, 120)
    for (let i = 0; i < 4; i++)
      gates.push({ z: -(start + i * 30), x: i % 2 ? 5.5 : -5.5, side: i % 2 ? 'RIGHT' : 'LEFT', color: i % 2 ? 'BLUE' : 'RED' })
    gates.sort((a, b) => b.z - a.z)
  }

  function smoothEdge(e0, e1, x) {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)
  }
  function getTerrainHeight(x, z) {
    const d = -z
    let y
    if (d <= 0) y = base[0]
    else if (d >= span) y = base[span]
    else {
      const i = Math.floor(d)
      y = base[i] + (base[i + 1] - base[i]) * (d - i)
    }
    y += Math.sin(d * 0.015) * 0.22 + Math.cos(x * 0.065 + d * 0.012) * 0.16
    if (rollerZone) {
      const { start, wave, crests, amp } = rollerZone
      const end = start + 20 + wave * crests
      const mask = smoothEdge(start, start + 20, d) * (1 - smoothEdge(end - 20, end, d))
      if (mask > 0) y += mask * Math.sin(((d - start - 10) / wave) * Math.PI * 2) * amp
    }
    const absX = Math.abs(x)
    if (absX > 21) y += (absX - 21) * (absX - 21) * 0.025
    return y
  }
  function getTerrainNormal(x, z, out) {
    const e = 0.25
    const hL = getTerrainHeight(x - e, z),
      hR = getTerrainHeight(x + e, z)
    const hB = getTerrainHeight(x, z - e),
      hF = getTerrainHeight(x, z + e)
    return out.set(hL - hR, 2 * e, hB - hF).normalize()
  }
  function getSurfaceType(x, z) {
    const d = -z
    for (const p of ice)
      if (d > p.start && d < p.end) {
        const centre = Math.sin(((d - p.start) / (p.end - p.start)) * Math.PI) * p.sway
        if (Math.abs(x - centre) < p.half) return 'ICE'
      }
    for (const p of powder)
      if (d > p.start && d < p.end && x * p.side > p.inner && Math.abs(x) < 22) return 'POWDER'
    if (Math.abs(x) > 22) return 'POWDER'
    return 'GROOMED'
  }
  function getZoneName(z) {
    const d = -z
    if (d >= length) return 'Finish Corral'
    if (rollerZone && d > rollerZone.start && d < rollerZone.start + 20 + rollerZone.wave * rollerZone.crests) return 'Rollers'
    if (ice.some((p) => d > p.start && d < p.end)) return 'Blue ice'
    if (powder.some((p) => d > p.start && d < p.end)) return 'Powder glade'
    if (gates.some((g) => Math.abs(-g.z - d) < 40)) return 'Slalom'
    return 'Cruise'
  }
  const launchFrom = rollerZone ? rollerZone.start + 5 : Infinity
  const launchTo = rollerZone ? rollerZone.start + 15 + rollerZone.wave * rollerZone.crests : -Infinity
  return {
    name: 'Training ' + seed,
    seed,
    length,
    gates,
    trees,
    rollers,
    splits: [0.25, 0.5, 0.75].map((f) => Math.round(length * f)),
    getTerrainHeight,
    getTerrainNormal,
    getSurfaceType,
    getZoneName,
    WORLD_HALF_WIDTH: halfWidth,
    canLaunch: (d) => d > launchFrom && d < launchTo,
  }
}

/**
 * A random daily-style track: a curving main lane with ring gates, maybe a
 * branch lane (a shortcut, a tree run or a gap jump), ice, powder, rollers and
 * kickers. It is plain track data run through the game's own buildTrack, so it
 * behaves exactly like the daily pack. Train on these to ski tracks that do
 * not exist yet.
 */
export function trainingTrack(seed = 1) {
  const rand = seededRandom(seed ^ 0x7a3c19)
  const range = (a, b) => a + (b - a) * rand()
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const round = (v) => Math.round(v)
  const length = round(range(800, 1500) / 10) * 10
  const half = round(range(9, 13))

  const grade = [[0, +range(0.23, 0.3).toFixed(3)]]
  for (let d = range(150, 260); d < length - 100; d += range(150, 300))
    grade.push([round(d), +range(0.2, 0.31).toFixed(3)])

  // Bends: never steeper sideways than the game's own switchbacks.
  const path = [[0, 0], [70, 0]]
  let d = 70,
    x = 0
  while (d < length - 150) {
    const step = range(100, 170)
    const next = rand() < 0.2 ? 0 : Math.max(-46, Math.min(46, x + (rand() < 0.5 ? -1 : 1) * range(16, step * 0.5)))
    d += step
    x = Math.round(next)
    path.push([round(d), x])
  }
  path.push([length, 0])
  const centreAt = (at) => {
    for (let i = 1; i < path.length; i++)
      if (at <= path[i][0]) {
        const [a, xa] = path[i - 1],
          [b, xb] = path[i]
        const t = (at - a) / (b - a)
        return xa + (xb - xa) * t * t * (3 - 2 * t)
      }
    return 0
  }

  // At most one branch. It leaves from and rejoins inside the main lane.
  const lanes = [],
    trees = [],
    jumps = []
  let branch = null
  if (rand() < 0.7 && length > 900) {
    const from = round(range(220, length - 500)),
      to = round(from + range(180, 320))
    const lh = pick([4, 4.5, 5, 6])
    const inside = half - lh - 0.5
    const a = centreAt(from) + range(-inside, inside),
      b = centreAt(to) + range(-inside, inside)
    const kind = pick(['short', 'trees', 'gap'])
    const mid = (from + to) / 2
    // Cut straight across the bends, pushed off the main line so it is a real choice.
    const away = (centreAt(mid) > (a + b) / 2 ? -1 : 1) * range(12, 26)
    const lanePath = [
      [from, round(a)],
      [round(from + (to - from) * 0.3), round(a + (b - a) * 0.3 + away)],
      [round(from + (to - from) * 0.7), round(a + (b - a) * 0.7 + away)],
      [to, round(b)],
    ]
    branch = { id: 'branch', name: kind === 'gap' ? 'Gap Line' : kind === 'trees' ? 'Tree Run' : 'Shortcut', half: lh, path: lanePath, kind, from, to }
    lanes.push({ id: branch.id, name: branch.name, half: lh, path: lanePath })
    if (kind === 'trees')
      for (let t = from + 50, s = 1; t < to - 40; t += range(22, 40), s = -s) trees.push([round(t), +(s * range(1.4, lh - 2)).toFixed(1), 'branch'])
    if (kind === 'gap') jumps.push({ d: round(from + (to - from) * 0.45), lane: 'branch', height: 1.8, gap: round(range(18, 26)), depth: 8, pop: 3.6 })
  }

  // Ring gates on the main lane; a branch gets its own ring at the same distance.
  const gates = []
  for (let g = range(90, 130); g < length - 40; g += range(55, 90)) {
    const at = round(g)
    const r = pick([4.5, 4.5, 3.5, 3.2])
    const offset = r < 4 ? pick([-3, 3]) : pick([-3, 0, 0, 3])
    gates.push(r === 4.5 ? [at, offset] : [at, offset, 'main', r])
    if (branch && at >= branch.from && at <= branch.to) gates.push([at, 0, 'branch'])
  }
  const clearOfGates = (at, gap) => gates.every(([g]) => Math.abs(g - at) > gap)

  // Kickers on the main lane, well clear of gates and the branch.
  for (let k = 0, n = Math.floor(range(0, 2.6)); k < n; k++) {
    const at = round(range(300, length - 80))
    if (!clearOfGates(at, 40) || (branch && at > branch.from - 40 && at < branch.to + 30)) continue
    if (jumps.some((j) => Math.abs(j.d - at) < 150)) continue
    jumps.push({ d: at, height: +range(2.4, 3.2).toFixed(1) })
  }
  const span = () => {
    const a = round(range(150, length - 260))
    return [a, round(a + range(80, 180))]
  }
  const ice = rand() < 0.6 ? [span()] : []
  const powder = rand() < 0.25 ? [span()] : []
  const rollers = []
  if (rand() < 0.6) {
    const from = round(range(250, length - 240))
    rollers.push({ from, to: from + round(range(110, 180)), wave: round(range(40, 50)), amp: +range(1, 1.4).toFixed(1) })
  }

  // Set pieces from the daily tracks: side hits and drops, bonus gates (air
  // ones just past a lip), and a mogul field on the main lane.
  const theme = pick(['alpineDay', 'dusk', 'storm', 'night'])
  const bonus = [],
    moguls = []
  const clearOf = (at, before, after) =>
    !jumps.some((j) => at > j.d - 50 && at < j.d + (j.gap || 0) + 50) &&
    !(branch && at > branch.from - before && at < branch.to + after)
  // A set piece somewhere clear of other jumps and the branch. Gates too close
  // to it are taken out (clear = true) or the spot is passed over.
  const place = (tries, before, after, clear) => {
    for (let t = 0; t < tries; t++) {
      const at = round(range(150, length - 150))
      if (!clearOf(at, before, after)) continue
      const near = (g) => g[0] > at - before && g[0] < at + after
      if (!clear && gates.some(near)) continue
      for (let k = gates.length - 1; k >= 0; k--) if (near(gates[k])) gates.splice(k, 1)
      return at
    }
    return null
  }
  for (const j of jumps) if (!j.lane && rand() < 0.6) bonus.push([j.d + round(range(14, 18)), 0, 'main', 3.5, 'air'])
  if (rand() < 0.55) {
    const side = rand() < 0.5 ? -1 : 1,
      off = half - 5,
      at = place(12, 24, 60, true)
    if (at !== null) {
      jumps.push({ d: at, offset: side * off, width: 3.5, height: 1.6, pop: 1.6 })
      bonus.push([at + 12, side * off, 'main', 3, 'air'])
    }
  }
  if (rand() < 0.35) {
    const at = place(12, 40, 60, true)
    if (at !== null) {
      jumps.push({ d: at, kind: 'drop', height: +range(3, 4.5).toFixed(1) })
      if (rand() < 0.5) bonus.push([at + 16, 0, 'main', 3.5, 'air'])
    }
  }
  if (rand() < 0.5) {
    const at = place(8, 12, 10, false)
    if (at !== null) bonus.push([at, (rand() < 0.5 ? -1 : 1) * (half - 4), 'main', 3])
  }
  if (rand() < 0.45) {
    const from = round(range(200, length - 220)),
      to = from + round(range(60, 120))
    if (!jumps.some((j) => j.d > from - 40 && j.d < to + 30) && !(branch && from < branch.to + 20 && to > branch.from - 20))
      moguls.push([from, to])
  }
  return buildTrack({
    id: 'trail-' + seed,
    name: 'Trail ' + seed,
    tagline: 'A procedural training track',
    tip: 'Generated for training.',
    theme,
    seed,
    length,
    half,
    grade,
    path,
    lanes,
    ice,
    powder,
    gates,
    trees,
    jumps,
    rollers,
    bonus,
    moguls,
    zones: [[length, 'Trail ' + seed]],
  })
}

// 'sunridge', 'corduroy/mirror', 'daily' (today), 'daily:2026-12-24',
// 'training:<seed>' (procedural slalom) or 'trail:<seed>' (procedural track).
export function courseByName(name) {
  if (courseCatalog[name]) return courseCatalog[name]()
  if (name === 'daily') return dailyTrack()
  let m = /^daily:(\d{4})-(\d\d)-(\d\d)$/.exec(name)
  if (m) return dailyTrack(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  m = /^training:(\d+)$/.exec(name)
  if (m) return trainingCourse(Number(m[1]))
  m = /^trail:(\d+)$/.exec(name)
  if (m) return trainingTrack(Number(m[1]))
  throw new Error(
    'Unknown course ' + name + '. Try ' + Object.keys(courseCatalog).join(', ') + ', daily, training:<seed> or trail:<seed>',
  )
}
