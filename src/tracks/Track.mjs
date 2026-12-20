import { pathX } from '../gfx/Path.mjs'
import { trackArt } from './TrackArt.mjs'

// Turns a track definition (plain JSON data, see Tracks.mjs) into a level the
// race, controller and renderer understand.
//
// A track is a main lane plus optional branch lanes. Each lane is a smooth
// centre line through [d, x] knots with a half width. Branches leave and rejoin
// the main lane; the ground between lanes rises into a ridge, so a branch is a
// real alternative line: a shortcut, a gap jump or a tree run.
//
// def = {
//   id, name, tagline, tip, theme, length,
//   grade: [[d, slope], ...],          // slope applies from d onward
//   path: [[d, x], ...], half,         // main lane
//   lanes: [{ id, name, path, half, ice, powder }],
//   ice: [[from, to]], powder: [[from, to]],   // main lane surfaces
//   gates: [[d, offset, lane, r]] (pass within r of the centre),
//   jumps: [{ d, lane, height, gap, depth, pop }],
//   rollers: [{ from, to, wave, amp }], trees: [[d, offset, lane]],
//   zones: [[end, name]], splits: [d, ...], forest: 0..1, seed,
// }
const BANK = 1.6 // metres a rider can climb the bank before the wall holds them

export function buildTrack(source, mirrored = false) {
  const def = mirrored ? mirrorTrack(source) : source
  const length = def.length
  const lanes = [
    { id: 'main', name: def.name, path: def.path, half: def.half ?? 13, ice: def.ice, powder: def.powder },
    ...(def.lanes || []),
  ].map((l) => ({
    half: 5,
    ice: [],
    powder: [],
    ...l,
    from: l.id === 'main' ? -80 : l.path[0][0],
    to: l.id === 'main' ? length + 400 : l.path[l.path.length - 1][0],
  }))
  const lane = Object.fromEntries(lanes.map((l) => [l.id, l]))
  const main = lane.main
  const laneX = (l, d) => pathX(l.path, d)
  const halfAt = (l, d) => pathX(l.half, d)
  const center = (d) => laneX(main, d)
  const active = (d) => lanes.filter((l) => d >= l.from && d <= l.to)
  const at = (id = 'main') => {
    if (!lane[id]) throw new Error(def.id + ': unknown lane ' + id)
    return lane[id]
  }

  // Nearest lane and how far x sits outside its piste (negative is inside).
  function laneAt(x, d) {
    let best = main,
      out = Infinity
    for (const l of active(d)) {
      const e = Math.abs(x - laneX(l, d)) - halfAt(l, d)
      if (e < out) (out = e), (best = l)
    }
    return { lane: best, out }
  }
  const edgeDistance = (x, d) => laneAt(x, d).out

  // Elevation along the fall line from piecewise grades.
  const grades = def.grade || [[0, 0.24]]
  const drops = [0]
  for (let i = 1; i < grades.length; i++)
    drops[i] = drops[i - 1] + (grades[i][0] - grades[i - 1][0]) * grades[i - 1][1]
  function fall(d) {
    if (d <= 0) return 0
    let i = grades.length - 1
    while (i > 0 && grades[i][0] > d) i--
    const g = d > length + 20 ? 0.05 : grades[i][1]
    if (d > length + 20) return fall(length + 20) + (d - length - 20) * g
    return drops[i] + (d - grades[i][0]) * g
  }
  const ease = (a, b, v) => {
    const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }

  // Jumps: a kicker on one lane, optionally followed by a gap to clear.
  const jumps = (def.jumps || []).map((j) => {
    const l = at(j.lane)
    return {
      d: j.d,
      lane: l.id,
      x: laneX(l, j.d),
      half: halfAt(l, j.d) + BANK,
      height: j.height ?? 3,
      gap: j.gap ?? 0,
      depth: j.depth ?? 6,
      pop: j.pop ?? 2.5,
    }
  })
  function jumpLift(x, d) {
    let h = 0
    for (const j of jumps) {
      const a = d - j.d
      if (a < -16 || a > j.gap + 10) continue
      const l = lane[j.lane]
      const side = 1 - ease(halfAt(l, d), halfAt(l, d) + 5, Math.abs(x - laneX(l, d)))
      if (side <= 0) continue
      if (a <= 0) h += side * j.height * ((16 + a) / 16) ** 2
      else if (a < 8) h += side * j.height * (1 - a / 8)
      if (j.gap && a > 0) h -= side * j.depth * ease(1, 4, a) * (1 - ease(j.gap - 2, j.gap + 2, a))
    }
    return h
  }
  const inGap = (x, d) =>
    jumps.some(
      (j) =>
        j.gap &&
        d > j.d + 3 &&
        d < j.d + j.gap &&
        Math.abs(x - laneX(lane[j.lane], d)) < halfAt(lane[j.lane], d) + 2,
    )

  const rollers = []
  for (const r of def.rollers || []) {
    const wave = r.wave ?? 50
    for (let d = r.from + wave / 4; d < r.to - wave / 4; d += wave) rollers.push(d)
  }
  function rollerLift(d) {
    let h = 0
    for (const r of def.rollers || []) {
      if (d < r.from || d > r.to) continue
      const wave = r.wave ?? 50
      const mask = ease(r.from, r.from + 12, d) * (1 - ease(r.to - 12, r.to, d))
      h += mask * (r.amp ?? 1.4) * Math.sin(((d - r.from) / wave) * Math.PI * 2)
    }
    return h
  }

  const top = 420
  function getTerrainHeight(x, z) {
    const d = -z
    let y = top - fall(d) + 0.5 * Math.sin(d * 0.021) + 0.18 * Math.cos(x * 0.07 + d * 0.013)
    const out = edgeDistance(x, d)
    if (out > 0) {
      const e = Math.min(out, 18)
      y += e * e * 0.05 + Math.max(0, out - 18) * 0.7
    }
    return y + rollerLift(d) + jumpLift(x, d)
  }
  function getTerrainNormal(x, z, out) {
    const h = getTerrainHeight
    return out
      .set(h(x - 0.2, z) - h(x + 0.2, z), 0.4, h(x, z - 0.2) - h(x, z + 0.2))
      .normalize()
  }
  const within = (ranges = [], d) => ranges.some(([a, b]) => d >= a && d <= b)
  function getSurfaceType(x, z) {
    const d = -z
    const { lane: l, out } = laneAt(x, d)
    if (out > 0.5 || inGap(x, d)) return 'POWDER'
    if (within(l.ice, d)) return 'ICE'
    if (within(l.powder, d)) return 'POWDER'
    return 'GROOMED'
  }
  // Keep the rider inside the union of the lanes at this distance.
  function limit(x, d) {
    let best = x,
      gap = Infinity
    for (const l of active(d)) {
      const c = laneX(l, d),
        w = halfAt(l, d) + BANK
      if (Math.abs(x - c) <= w) return x
      const edge = c + Math.sign(x - c) * w
      if (Math.abs(x - edge) < gap) (gap = Math.abs(x - edge)), (best = edge)
    }
    return best
  }

  // Rings at the same distance form one gate; any of its rings counts.
  const byD = new Map()
  for (const [d, offset = 0, id, r = 4.5] of def.gates || []) {
    const l = at(id)
    if (!byD.has(d)) byD.set(d, [])
    byD.get(d).push({ x: laneX(l, d) + offset, r, lane: l.id })
  }
  const gates = [...byD.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, rings]) => ({
      z: -d,
      x: rings[0].x,
      r: rings[0].r,
      rings,
      options: rings.slice(1).map((g) => g.x),
    }))
  // Branches must leave from and rejoin the main lane.
  for (const l of lanes.slice(1))
    for (const d of [l.from, l.to])
      if (Math.abs(laneX(l, d) - center(d)) + halfAt(l, d) > halfAt(main, d) + 0.5)
        throw new Error(`${def.id}: lane ${l.id} is outside the main lane at ${d} m`)
  // Whichever lane a rider picks, every gate must be makeable from it.
  for (const g of gates) {
    const d = -g.z
    for (const l of active(d)) {
      const apart = Math.abs(laneX(l, d) - center(d)) > main.half - 2
      if ((l === main || apart) && !g.rings.some((r) => r.lane === l.id))
        throw new Error(`${def.id}: gate at ${d} m has no gate on lane ${l.id}`)
    }
  }
  const pads = [] // backcountry tracks have no boost strips
  const trees = (def.trees || []).map(([d, offset = 0, id]) => ({
    z: -d,
    x: laneX(at(id), d) + offset,
    r: 0.85,
  }))
  const zones = [...(def.zones || []), [Infinity, 'Finish']]
  const level = {
    id: def.id,
    name: def.name + (mirrored ? ' (mirror)' : ''),
    tagline: def.tagline,
    tip: def.tip,
    mirrored,
    def,
    length,
    lanes,
    center,
    laneX,
    halfAt,
    laneAt,
    edgeDistance,
    limit,
    pads,
    jumps,
    gates,
    trees,
    rollers,
    splits: def.splits || [0.2, 0.4, 0.6, 0.8].map((f) => Math.round(length * f)),
    WORLD_HALF_WIDTH: main.half + 6 + BANK,
    getTerrainHeight,
    getTerrainNormal,
    getSurfaceType,
    getZoneName: (z) => zones.find(([end]) => -z < end)[1],
    canLaunch: (d) => (def.rollers || []).some((r) => d > r.from && d < r.to),
    hint: (run) => trackHint(level, run),
  }
  level.art = trackArt(level)
  return level
}

// Flip a track left to right. Daily tracks alternate between the two.
export function mirrorTrack(def) {
  const flipPath = (p) => (typeof p === 'number' ? 0 - p : p.map(([d, x]) => [d, 0 - x]))
  const flipRow = (r) => r.map((v, i) => (i === 1 && typeof v === 'number' ? 0 - v : v))
  return {
    ...def,
    path: flipPath(def.path),
    lanes: (def.lanes || []).map((l) => ({ ...l, path: flipPath(l.path) })),
    gates: (def.gates || []).map(flipRow),
    trees: (def.trees || []).map(flipRow),
  }
}

function trackHint(level, run) {
  const p = run.player,
    d = -p.z
  if (!p.grounded) return 'Airborne'
  if (d < 40) return 'Pass between the flags'
  const here = level.laneAt(p.x, d).lane
  const jump = level.jumps.find(
    (j) => j.d - d > 0 && j.d - d < 48 && (j.lane === 'main' || j.lane === here.id || j.d - d > 30),
  )
  if (jump && (jump.lane === here.id || jump.lane === 'main'))
    return jump.gap ? 'Gap jump  ·  Tuck for speed' : 'Jump ahead  ·  Line up'
  const branch = level.lanes.find((l) => l.id !== 'main' && l.from - d > 0 && l.from - d < 75)
  if (branch) {
    const dir = level.laneX(branch, branch.from + 25) - level.center(branch.from + 25)
    const label = branch.name + '  ·  ' + Math.ceil(branch.from - d) + ' m'
    return dir < 0 ? '‹  ' + label : label + '  ›'
  }
  if (here.id !== 'main') return here.name
  const g = level.gates[run.next]
  if (!g) return 'Finish  ·  ' + Math.max(0, Math.ceil(level.length - d)) + ' m'
  const ahead = -g.z - d
  if (ahead > 80) return level.getZoneName(p.z)
  if (g.rings.length > 1) return 'Either gate  ·  ' + Math.ceil(ahead) + ' m'
  const dx = g.x - p.x
  return (dx > 3 ? 'Right  ›' : dx < -3 ? '‹  Left' : 'Ahead') + '  ·  ' + Math.ceil(ahead) + ' m'
}
