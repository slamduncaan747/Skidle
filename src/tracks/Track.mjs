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
//   lanes: [{ id, name, path, half, ice, powder, secret }],
//     secret lanes get no signs or hints: their mouths hide in the trees.
//   ice: [[from, to]], powder: [[from, to]],   // main lane surfaces
//   gates: [[d, offset, lane, r]] (pass within r of the centre),
//   jumps: [{ d, lane, kind, offset, width, height, run, land, gap, depth, pop,
//             crevasse, bridges: [[offset, half]] }],
//     a crevasse is a gap with an ice pit; bridges are flat snow bridges
//     across it that you can ride instead of jumping.
//   rollers: [{ from, to, wave, amp }], trees: [[d, offset, lane]],
//   rocks: [[d, offset, lane, r]], moguls: [[from, to, lane]], berms: gain,
//   bonus: [[d, offset, lane, r, 'air']], tunnels, cabins,
//   boosts: [[d, offset, lane]] groomed strips that add speed,
//   walls: height of the ground beside the piste (1 normal, 0.4 open bowl, 2.5 canyon),
//   exposed: [[from, to]] knife-edge stretches where the ground falls away,
//   gates are optional: a track without them is a pure race.
//   zones: [[end, name]], splits: [d, ...], forest: 0..1, seed,
// }
const BANK = 1.6 // metres of bank a jump lip spreads onto beyond its lane
// Past the piste edge is deep, rough snow, like the grass verge on a kart
// track: you can ride out into it, but it drags you down to a crawl. The trees
// ROUGH metres out are the only hard wall.
export const ROUGH = 6
const FALL = 1.4 // metres past an exposed edge before you go over

export function buildTrack(source, mirrored = false) {
  const def = mirrored ? mirrorTrack(source) : source
  const length = def.length
  const lanes = [
    { id: 'main', name: def.name, path: def.path, half: def.half ?? 13, ice: def.ice || [], powder: def.powder || [], exposed: def.exposed || [] },
    ...(def.lanes || []),
  ].map((l) => ({
    half: 5,
    ice: [],
    powder: [],
    exposed: [],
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
  // How deep into the rough verge x sits (0 on the piste).
  const offPiste = (x, d) => Math.max(0, laneAt(x, d).out)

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

  // Jumps on one lane. kind 'kicker' (default) is a ramp with a landing;
  // 'drop' is a cliff: a long gentle rise to a lip, then a sheer step down.
  // offset and width make a side hit that covers only part of the lane.
  // gap digs a pit after the lip that a slow rider falls into.
  const jumps = (def.jumps || []).map((j) => {
    const l = at(j.lane),
      drop = j.kind === 'drop'
    const width = j.width ?? null
    return {
      d: j.d,
      kind: drop ? 'drop' : 'kicker',
      lane: l.id,
      offset: j.offset ?? 0,
      width,
      x: laneX(l, j.d) + (j.offset ?? 0),
      half: (width ?? halfAt(l, j.d)) + BANK,
      height: j.height ?? (drop ? 4 : 3),
      run: j.run ?? (drop ? 36 : 16),
      land: j.land ?? (drop ? 1.5 : 8),
      gap: j.gap ?? 0,
      depth: j.depth ?? 6,
      pop: j.pop ?? (drop ? 1.2 : 2.5),
      crevasse: !!j.crevasse,
      bridges: j.bridges || [],
    }
  })
  // 1 on a snow bridge across a jump's pit, 0 away from every bridge.
  function bridgeMask(j, x, d) {
    let m = 0
    for (const [offset, half] of j.bridges) {
      const u = Math.abs(x - laneX(lane[j.lane], d) - j.offset - offset)
      m = Math.max(m, 1 - ease(half, half + 0.8, u))
    }
    return m
  }
  const onBridge = (j, x, d) => j.bridges.length > 0 && bridgeMask(j, x, d) > 0.5
  function jumpLift(x, d) {
    let h = 0
    for (const j of jumps) {
      const a = d - j.d
      if (a < -j.run || a > Math.max(j.gap, j.land) + 10) continue
      const l = lane[j.lane]
      const w = j.width ?? halfAt(l, d)
      const u = Math.abs(x - laneX(l, d) - j.offset)
      let side = 1 - ease(w, w + (j.width ? 2.5 : 5), u)
      // A full-width gap is a chasm: its pit runs out under the rough as well.
      let pit = j.width ? side : 1 - ease(w + ROUGH, w + ROUGH + 3, u)
      if (j.bridges.length) (side *= 1 - bridgeMask(j, x, d)), (pit *= 1 - bridgeMask(j, x, d))
      if (side <= 0 && pit <= 0) continue
      if (a <= 0) h += side * j.height * ((j.run + a) / j.run) ** 2
      else if (a < j.land) h += side * j.height * (1 - a / j.land)
      if (j.gap && a > 0) h -= pit * j.depth * ease(1, 4, a) * (1 - ease(j.gap - 2, j.gap + 2, a))
    }
    return h
  }

  // Mogul fields: a lane-wide egg-crate of bumps. Tucking through them is slow.
  const moguls = (def.moguls || []).map(([from, to, id, amp = 0.75]) => ({ from, to, lane: at(id), amp }))
  function mogulLift(x, d) {
    let h = 0
    for (const m of moguls) {
      if (d < m.from || d > m.to) continue
      const c = laneX(m.lane, d),
        w = halfAt(m.lane, d)
      const mask = ease(m.from, m.from + 8, d) * (1 - ease(m.to - 8, m.to, d)) * (1 - ease(w - 1, w + 2, Math.abs(x - c)))
      h += mask * m.amp * Math.sin(d * 0.52) * Math.cos((x - c) * 0.95 + d * 0.11)
    }
    return h
  }
  const inMoguls = (x, d) =>
    moguls.some((m) => d > m.from && d < m.to && Math.abs(x - laneX(m.lane, d)) < halfAt(m.lane, d) + 1)

  // Banked berms: the main lane tilts into its bends, outside edge high.
  const bermGain = def.berms ?? 7
  function bermLift(x, d) {
    if (!bermGain) return 0
    const c = center(d),
      u = x - c
    const curve = (center(d + 8) - 2 * c + center(d - 8)) / 64
    const tilt = Math.max(-0.2, Math.min(0.2, -curve * bermGain * 10))
    const w = halfAt(main, d)
    return tilt * u * (1 - ease(w, w + 14, Math.abs(u)))
  }

  // Bonus gates: optional. Pass between the wooden posts for a second off.
  // Air bonus gates only count while airborne.
  const bonus = (def.bonus || []).map(([d, offset = 0, id, r = 3, air]) => ({
    d,
    x: laneX(at(id), d) + offset,
    r,
    air: air === 'air',
    lane: at(id).id,
  }))
  const gapAt = (x, d) =>
    jumps.find(
      (j) =>
        j.gap &&
        d > j.d + 3 &&
        d < j.d + j.gap &&
        Math.abs(x - laneX(lane[j.lane], d) - j.offset) < (j.width ?? halfAt(lane[j.lane], d) + ROUGH) + 2 &&
        !onBridge(j, x, d),
    )
  const inGap = (x, d) => !!gapAt(x, d)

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

  // Exposed stretches of a lane run along a knife edge: past the rough lip the
  // ground falls away, and a rider who goes over is fished out with a penalty.
  const exposure = (l, d) =>
    l.exposed.reduce((m, [a, b]) => Math.max(m, ease(a - 30, a, d) * (1 - ease(b, b + 30, d))), 0)
  const exposedAt = (l, d) => l.exposed.length > 0 && exposure(l, d) > 0.5
  function fallAt(x, d) {
    const { lane: l, out } = laneAt(x, d)
    return out > FALL && exposedAt(l, d)
  }
  const top = 420
  const walls = def.walls ?? 1
  function getTerrainHeight(x, z) {
    const d = -z
    let y = top - fall(d) + 0.5 * Math.sin(d * 0.021) + 0.18 * Math.cos(x * 0.07 + d * 0.013)
    const { lane: near, out } = laneAt(x, d)
    if (out > 0) {
      // The rough verge stays almost level, so a rider who runs wide can always
      // ski back out. The slope only rears up past it, behind the trees.
      // `walls` shapes that slope: low for an open bowl, high for a canyon.
      const r = Math.min(out, ROUGH),
        u = Math.max(0, out - ROUGH),
        e = Math.min(u, 18)
      const rise = r * r * 0.02 + (e * e * 0.05 + Math.max(0, u - 18) * 0.7 + u * 0.12) * walls
      const m = near.exposed.length ? exposure(near, d) : 0
      y += rise * (1 - m) - m * (ease(FALL - 0.4, FALL + 4, out) * 18 - Math.max(0, out - 26) * 0.5)
    }
    return y + rollerLift(d) + jumpLift(x, d) + mogulLift(x, d) + bermLift(x, d)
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
    const pit = gapAt(x, d)
    if (pit) return pit.crevasse ? 'ICE' : 'POWDER'
    if (out > 0.5) return 'POWDER'
    if (within(l.ice, d)) return 'ICE'
    if (within(l.powder, d)) return 'POWDER'
    return 'GROOMED'
  }
  // Keep the rider inside the union of the lanes and their rough verges.
  function limit(x, d) {
    let best = x,
      gap = Infinity
    for (const l of active(d)) {
      const c = laneX(l, d),
        w = halfAt(l, d) + ROUGH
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
  // Branches must leave from and rejoin another lane (main or a branch).
  for (const l of lanes.slice(1))
    for (const d of [l.from, l.to]) {
      const inside = lanes.some(
        (o) =>
          o !== l &&
          d >= o.from &&
          d <= o.to &&
          Math.abs(laneX(l, d) - laneX(o, d)) + halfAt(l, d) <= halfAt(o, d) + 0.5,
      )
      if (!inside) throw new Error(`${def.id}: lane ${l.id} is outside the other lanes at ${d} m`)
    }
  // Whichever lane a rider picks, every gate must be makeable from it.
  for (const g of gates) {
    const d = -g.z
    for (const l of active(d)) {
      const c = laneX(l, d),
        w = halfAt(l, d)
      if (!g.rings.some((r) => r.lane === l.id || Math.abs(r.x - c) <= w + r.r - 3))
        throw new Error(`${def.id}: gate at ${d} m has no gate on lane ${l.id}`)
    }
  }
  // Freshly groomed corduroy strips: ride over one for a burst of speed.
  const pads = (def.boosts || []).map(([d, offset = 0, id]) => ({ d, x: laneX(at(id), d) + offset, lane: at(id).id }))
  // Obstacles: trees and boulders. Grazing a tree costs a third of your speed;
  // a boulder stops you almost dead.
  const trees = [
    ...(def.trees || []).map(([d, offset = 0, id]) => ({ z: -d, x: laneX(at(id), d) + offset, r: 0.85, kind: 'tree' })),
    ...(def.rocks || []).map(([d, offset = 0, id, r = 1.1]) => ({ z: -d, x: laneX(at(id), d) + offset, r, kind: 'rock' })),
  ]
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
    offPiste,
    fallAt,
    exposedAt,
    rough: ROUGH,
    limit,
    pads,
    jumps,
    bonus,
    inMoguls,
    inGap,
    onBridge,
    gates,
    trees,
    rollers,
    splits: def.splits || [0.2, 0.4, 0.6, 0.8].map((f) => Math.round(length * f)),
    WORLD_HALF_WIDTH: main.half + 6 + ROUGH,
    getTerrainHeight,
    getTerrainNormal,
    getSurfaceType,
    getZoneName: (z) => zones.find(([end]) => -z < end)[1],
    canLaunch: (d) =>
      (def.rollers || []).some((r) => d > r.from && d < r.to) || moguls.some((m) => d > m.from && d < m.to),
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
    jumps: (def.jumps || []).map((j) => ({
      ...j,
      ...(j.offset ? { offset: 0 - j.offset } : {}),
      ...(j.bridges ? { bridges: j.bridges.map(([o, h]) => [0 - o, h]) } : {}),
    })),
    bonus: (def.bonus || []).map(flipRow),
    cabins: (def.cabins || []).map(flipRow),
    gates: (def.gates || []).map(flipRow),
    trees: (def.trees || []).map(flipRow),
    boosts: (def.boosts || []).map(flipRow),
    rocks: (def.rocks || []).map(flipRow),
  }
}

function trackHint(level, run) {
  const p = run.player,
    d = -p.z
  if (!p.grounded) return 'Airborne'
  if (d < 40) return level.gates.length ? 'Pass between the flags' : 'Race  ·  Find the fastest line'
  const here = level.laneAt(p.x, d).lane
  const jump = level.jumps.find(
    (j) => j.d - d > 0 && j.d - d < 48 && (j.lane === 'main' || j.lane === here.id || j.d - d > 30),
  )
  if (jump && (jump.lane === here.id || jump.lane === 'main')) {
    const side = jump.width ? (jump.x > p.x + 2 ? '  ›' : jump.x < p.x - 2 ? '  ‹' : '') : ''
    if (jump.kind === 'drop') return (jump.gap ? 'Cliff gap  ·  Carry speed' : 'Cliff drop  ·  Commit') + side
    if (jump.crevasse) return jump.bridges.length ? 'Crevasse  ·  Jump it or ride a bridge' : 'Crevasse  ·  Tuck and send it'
    return (jump.gap ? 'Gap jump  ·  Tuck for speed' : jump.width ? 'Side hit' : 'Jump ahead  ·  Line up') + side
  }
  if (level.inMoguls(p.x, d)) return 'Moguls  ·  Stand up, no tuck'
  const near = level.trees.filter((t) => -t.z - d > 0 && -t.z - d < 40 && Math.abs(t.x - p.x) < 4)
  if (near.length) return near.some((t) => t.kind === 'rock') ? 'Rocks  ·  Pick a gap' : 'Trees  ·  Pick a gap'
  const b = level.bonus.find((b) => b.d - d > 0 && b.d - d < 45 && !run.hit.has(b))
  if (b && (b.lane === here.id || b.lane === 'main'))
    return (b.air ? 'Air bonus  ·  ' : 'Bonus gate  ·  ') + (b.x > p.x + 2 ? '›' : b.x < p.x - 2 ? '‹' : '↓')
  const branch = level.lanes.find((l) => l.id !== 'main' && !l.secret && l.from - d > 0 && l.from - d < 75)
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
