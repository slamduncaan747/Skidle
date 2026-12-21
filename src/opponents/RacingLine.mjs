// A racing line is the lateral position x a skier aims for at each downhill
// distance d. It is built from the course alone, so every level shape the
// game has gets one: Sunridge-style slaloms (pass left of red, right of blue),
// Comet Pass arches, and the daily tracks with curving lanes, ring gates,
// branch lanes, tree runs and jumps.
//
// How it is built:
// 1. A route: the main lane plus any branch lanes the skier chooses to take.
// 2. A corridor: the snow the skier is willing to ride at each distance.
// 3. Pass points: where to cross each gate, shrunk inside the gate by a margin.
// 4. A first guess that eases between pass points, relative to the lane centre.
// 5. Projected smoothing: smooth the line, clamp it back inside the corridor,
//    repeat. Like pulling a rubber band tight: more passes, tighter line.

const LINE_STEP = 1 // metres between samples
const BONUS_SLOPE = 0.22 // steepest traverse to or from a bonus gate worth riding
const FLIGHT_REACH = 35 // a gate this close past a jump is lined up before the lip
const FLIGHT_LEAD = 15 // metres of straight run-in before the lip
const ROUTE_EDGE_CAP = 20.5 // widest corridor on courses without lanes

// The clean window for one gate: any x in [lo, hi] counts as a pass.
// `near` picks between alternatives (rings or arches), nearest wins.
export function gateWindow(course, g, near = g.x) {
  if (g.rings) {
    let best = g.rings[0]
    for (const r of g.rings) if (Math.abs(r.x - near) < Math.abs(best.x - near)) best = r
    return { kind: 'ring', x: best.x, lo: best.x - best.r, hi: best.x + best.r, lane: best.lane }
  }
  if (course.pads) {
    const x = g.alternate != null && Math.abs(g.alternate - near) < Math.abs(g.x - near) ? g.alternate : g.x
    return { kind: 'arch', x, lo: x - 4.5, hi: x + 4.5 }
  }
  // Flags: LEFT (red) is passed with x below the pole, RIGHT (blue) above.
  return g.side === 'LEFT'
    ? { kind: 'flag', x: g.x, lo: -Infinity, hi: g.x + 0.8, side: -1 }
    : { kind: 'flag', x: g.x, lo: g.x - 0.8, hi: Infinity, side: 1 }
}

// Which ring or arch a skier on this route should aim for.
export function routeGate(course, frame, g) {
  const d = -g.z
  const own = g.rings?.find((r) => r.lane === frame.lane(d).id)
  return gateWindow(course, g, own ? own.x : frame.centre(d))
}

// Lanes that overlap in distance are alternatives: take at most one of them.
function lanesOverlap(a, b) {
  return a.from < b.to && b.from < a.to
}

// Decide which branch lanes to ride. Gap jumps scare most riders; other
// branches are taken more often the better the skier is.
export function pickRoute(course, rand, skill) {
  if (!course.lanes) return []
  const take = []
  for (const l of course.lanes.slice(1)) {
    const chosen = take.map((id) => course.lanes.find((x) => x.id === id))
    if (chosen.some((c) => lanesOverlap(c, l))) continue
    const gap = course.jumps.some((j) => j.lane === l.id && j.gap)
    const p = gap ? (skill < 0.45 ? 0.03 : 0.15 + skill * 0.75) : 0.15 + skill * 0.55
    if (rand() < p) take.push(l.id)
  }
  return take
}

// The lateral frame of a route: centre line and rideable corridor at each d.
// Courses with lanes describe their corridor; older courses are probed for
// groomed snow around their centre line (powder counts as rough unless
// `powder` is set).
export function routeFrame(course, take = [], powder = false) {
  if (course.lanes) {
    const chosen = course.lanes.filter((l) => l.id === 'main' || take.includes(l.id))
    const lane = (d) => {
      let pick = chosen[0]
      for (const l of chosen) if (l.id !== 'main' && d >= l.from && d <= l.to) pick = l
      return pick
    }
    return {
      take,
      lane,
      centre: (d) => course.laneX(lane(d), d),
      bounds(d) {
        const l = lane(d),
          c = course.laneX(l, d),
          h = course.halfAt(l, d)
        return [c - h, c + h]
      },
    }
  }
  const main = { id: 'main' }
  const centre = (d) => course.center?.(d) ?? 0
  const rough = (x, d) => !powder && course.getSurfaceType(x, -d) === 'POWDER'
  return {
    take: [],
    lane: () => main,
    centre,
    bounds(d) {
      const c = centre(d)
      let lo = c - ROUTE_EDGE_CAP,
        hi = c + ROUTE_EDGE_CAP
      for (let off = 0.5; off <= ROUTE_EDGE_CAP; off += 0.5)
        if (rough(c - off, d)) {
          lo = c - off + 0.5
          break
        }
      for (let off = 0.5; off <= ROUTE_EDGE_CAP; off += 0.5)
        if (rough(c + off, d)) {
          hi = c + off - 0.5
          break
        }
      return [lo, hi]
    },
  }
}

// Things to steer around: trees, and the twin spire on Comet Pass.
export function courseObstacles(course) {
  const list = course.trees.map((t) => ({ d: -t.z, from: -t.z - t.r, to: -t.z + t.r, x: () => t.x, half: t.r }))
  if (course.pads && !course.lanes)
    list.push({ d: 923, from: 890, to: 957, x: (d) => course.center?.(d) ?? 0, half: 4 })
  return list
}

// The corridor of a route sampled every metre. Probing snow is the slow part
// of building a line, so it is shared by every skier on the same route.
const corridorCache = new WeakMap()
function corridor(course, frame, powder, n) {
  if (!corridorCache.has(course)) corridorCache.set(course, new Map())
  const cache = corridorCache.get(course),
    key = frame.take.join(',') + (powder ? '|powder' : '') + '|' + n
  if (cache.has(key)) return cache.get(key)
  const lo = new Float32Array(n),
    hi = new Float32Array(n),
    centres = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const d = i * LINE_STEP
    ;[lo[i], hi[i]] = frame.bounds(d)
    centres[i] = frame.centre(d)
  }
  const out = { lo, hi, centres }
  cache.set(key, out)
  return out
}

/**
 * style.margin    metres kept inside a ring, or outside a flag (smaller = tighter)
 * style.cut       projected smoothing passes: 0 rides the lane centre, 40 pulls tight
 * style.smooth    smoothing window in metres
 * style.edge      metres kept clear of the lane edge
 * style.clearance metres kept clear of trees
 * style.exit      metres after the last gate to drift back to the centre
 * style.powder    true to ride powder (never trees) on courses without lanes
 * style.take      branch lane ids to ride (see pickRoute)
 * style.pads      true to ride over boost pads where the course has them
 * style.bonus     true to ride through bonus gates on the route (air ones off their jump)
 * style.bias      metres to ride left (-) or right (+) of the line, inside the corridor
 * style.startX    lateral start position
 */
export function buildRacingLine(course, style = {}) {
  const margin = style.margin ?? 1.2
  const frame = routeFrame(course, style.take ?? [], !!style.powder)
  const end = course.length + 80
  const n = Math.ceil(end / LINE_STEP) + 1
  const base = corridor(course, frame, !!style.powder, n)
  const centres = base.centres
  const lo = new Float32Array(n),
    hi = new Float32Array(n)
  const edge = style.edge ?? 1.4
  for (let i = 0; i < n; i++) {
    const a = base.lo[i],
      b = base.hi[i]
    lo[i] = a + edge
    hi[i] = b - edge
    if (lo[i] > hi[i]) lo[i] = hi[i] = (a + b) / 2
  }
  const index = (d) => Math.max(0, Math.min(n - 1, Math.round(d / LINE_STEP)))
  const clampTo = (i, a, b) => {
    // Narrow the corridor at sample i, never past what is possible.
    const na = Math.max(lo[i], a),
      nb = Math.min(hi[i], b)
    if (na <= nb) (lo[i] = na), (hi[i] = nb)
    else if (b < lo[i]) lo[i] = hi[i] = Math.max(b, lo[i] - 3)
    else lo[i] = hi[i] = Math.min(a, hi[i] + 3)
  }

  // Pass points. Flags pin the line just outside the pole. Rings and arches
  // only narrow the corridor, so the line may cut across them.
  const passes = course.gates.map((g, k) => {
    const d = -g.z
    const w = routeGate(course, frame, g)
    if (w.kind === 'flag') {
      const x = w.x + w.side * margin
      return { k, d, x, kind: w.kind, side: w.side, lo: w.lo, hi: w.hi, pole: w.x }
    }
    // Riders cut a ring's inside a little at speed, so keep more room there.
    const m = Math.min(margin + 0.6, ((w.hi - w.lo) / 2) * 0.8)
    return { k, d, x: w.x, kind: w.kind, lo: w.lo, hi: w.hi, inner: [w.lo + m, w.hi - m], ring: w.x }
  })

  // First guess: ease between pass points, measured from the route centre so
  // the guess follows the lane through its bends.
  const points = [{ d: 0, off: (style.startX ?? centres[0]) - centres[0] }]
  for (const p of passes) points.push({ d: p.d, off: p.x - frame.centre(p.d) })
  const lastD = passes.length ? passes[passes.length - 1].d : 0
  points.push({ d: Math.min(end - 1, lastD + (style.exit ?? 45)), off: 0 })
  points.push({ d: end, off: 0 })
  const xs = new Float32Array(n)
  let k = 0
  for (let i = 0; i < n; i++) {
    const d = i * LINE_STEP
    while (k < points.length - 2 && d > points[k + 1].d) k++
    const a = points[k],
      b = points[k + 1]
    const t = Math.max(0, Math.min(1, (d - a.d) / Math.max(1e-6, b.d - a.d)))
    xs[i] = centres[i] + a.off + ((b.off - a.off) * (1 - Math.cos(Math.PI * t))) / 2
  }

  for (const p of passes) {
    if (p.kind === 'flag')
      for (let j = -5; j <= 2; j++) {
        const i = index(p.d) + j
        lo[i] = hi[i] = p.x
      }
    else for (let j = -1; j <= 1; j++) clampTo(index(p.d) + j, p.inner[0], p.inner[1])
  }

  // Flights: nobody steers in the air, so a gate just past a jump has to be
  // lined up before the lip. Ride straight at it from well before the jump.
  for (const j of course.jumps ?? []) {
    if (j.lane && j.lane !== frame.lane(j.d).id) continue
    const p = passes.find((q) => q.d > j.d && q.d - j.d < FLIGHT_REACH)
    if (!p) continue
    const target = p.kind === 'flag' ? p.x : (p.inner[0] + p.inner[1]) / 2
    if (Math.abs(target - j.x) > (j.width ?? j.half ?? Infinity)) continue
    const tol = p.kind === 'flag' ? 0.3 : Math.min(0.5, (p.inner[1] - p.inner[0]) / 2)
    for (let i = index(j.d - FLIGHT_LEAD); i <= index(p.d); i++) clampTo(i, target - tol, target + tol)
  }

  // Obstacles on the route: pass on the side the first guess is already on.
  const clear = style.clearance ?? 1.4
  for (const o of courseObstacles(course)) {
    const i0 = index(o.from - clear - 4),
      i1 = index(o.to + clear + 2)
    const im = index(o.d)
    const ox = o.x(o.d)
    // Ignore obstacles outside this route's corridor.
    if (ox + o.half + clear < lo[im] - edge || ox - o.half - clear > hi[im] + edge) continue
    const room = (side, i) => (side < 0 ? o.x(i * LINE_STEP) - o.half - clear - lo[i] : hi[i] - o.x(i * LINE_STEP) - o.half - clear)
    let side = xs[im] < ox ? -1 : 1
    if (room(side, im) < 0 && room(-side, im) > room(side, im)) side = -side
    for (let i = i0; i <= i1; i++) {
      const x = o.x(i * LINE_STEP)
      if (side < 0) clampTo(i, -Infinity, x - o.half - clear)
      else clampTo(i, x + o.half + clear, Infinity)
    }
  }

  // Boost pads (Comet Pass): racers who know the hill ride over them.
  if (style.pads && course.pads?.length) {
    const used = new Set()
    for (const pad of course.pads) {
      const i = index(pad.d)
      const twin = course.pads.find((q) => q !== pad && q.d === pad.d && Math.abs(q.x - xs[i]) < Math.abs(pad.x - xs[i]))
      if (twin || used.has(pad.d)) continue
      used.add(pad.d)
      if (pad.x + 2.4 < lo[i] || pad.x - 2.4 > hi[i]) continue
      for (let j = -3; j <= 3; j++) clampTo(i + j, pad.x - 2.4, pad.x + 2.4)
    }
  }

  // Bonus gates: racers who want the second go between the posts. An air
  // bonus sits just past a jump, so they ride the ramp straight at it.
  const bonus = []
  if (style.bonus && course.bonus?.length) {
    for (const b of course.bonus) {
      if (frame.lane(b.d).id !== b.lane) continue
      const jump = b.air
        ? course.jumps.find((j) => j.d < b.d && b.d - j.d < 40 && Math.abs(j.x - b.x) < (j.width ?? j.half) + b.r)
        : null
      if (b.air && !jump) continue
      const tol = Math.min(b.r, jump?.width ?? b.r) * 0.45
      const from = jump ? jump.d - (jump.run ?? 16) - 2 : b.d - 2
      // Not worth a gate: skip it when the gates either side are too far across.
      const x0 = jump ? jump.x : b.x
      let prev = null
      for (const q of passes) if (q.d < from) prev = q
      const next = passes.find((q) => q.d > b.d)
      const across = (q, x) => Math.max(0, (q.lo ?? q.x) - x, x - (q.hi ?? q.x))
      if (prev && across(prev, x0) / Math.max(1, from - prev.d) > BONUS_SLOPE) continue
      if (next && across(next, b.x) / Math.max(1, next.d - b.d - (jump ? 10 : 0)) > BONUS_SLOPE) continue
      const i0 = index(from),
        i1 = index(b.d + 2)
      if (b.x + tol < lo[index(b.d)] || b.x - tol > hi[index(b.d)]) continue
      for (let i = i0; i <= i1; i++) {
        const d = i * LINE_STEP
        const x = jump && d < jump.d ? jump.x : jump ? jump.x + ((b.x - jump.x) * (d - jump.d)) / (b.d - jump.d) : b.x
        clampTo(i, x - tol, x + tol)
      }
      bonus.push(b)
    }
  }

  for (let i = 0; i < n; i++) xs[i] = Math.max(lo[i], Math.min(hi[i], xs[i]))

  // Projected smoothing (see the top of the file).
  const sums = new Float64Array(n + 1)
  function smoothPass(w) {
    sums[0] = 0
    for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + xs[i]
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - w),
        b = Math.min(n - 1, i + w)
      const v = (sums[b + 1] - sums[a]) / (b - a + 1)
      xs[i] = v < lo[i] ? lo[i] : v > hi[i] ? hi[i] : v
    }
  }
  const cut = Math.round(style.cut ?? 12)
  for (let it = 0; it < cut; it++) smoothPass(Math.max(2, Math.round(8 / LINE_STEP)))
  const w = Math.max(1, Math.round((style.smooth ?? 6) / LINE_STEP))
  for (let it = 0; it < 3; it++) smoothPass(w)
  // A personal habit: some ride a little left of everyone else, some right.
  if (style.bias) {
    for (let i = 0; i < n; i++) xs[i] = Math.max(lo[i], Math.min(hi[i], xs[i] + style.bias))
    smoothPass(w)
  }

  function at(d) {
    const f = Math.max(0, Math.min(n - 1.001, d / LINE_STEP))
    const i = Math.floor(f)
    return xs[i] + (xs[i + 1] - xs[i]) * (f - i)
  }
  // Steepest lateral demand |dx/dd| between two distances: how hard the line turns.
  function demand(d0, d1) {
    let peak = 0
    for (let d = d0; d <= d1; d += 2) peak = Math.max(peak, Math.abs(at(d + 1) - at(d - 1)) / 2)
    return peak
  }
  // Sharpest change of direction (radians over 10 m) between two distances.
  // A line can run across the fall line and still be straight enough to tuck.
  function bend(d0, d1) {
    let peak = 0
    for (let d = d0; d <= d1; d += 2) {
      const a = Math.atan((at(d + 1) - at(d - 1)) / 2),
        b = Math.atan((at(d + 11) - at(d + 9)) / 2)
      peak = Math.max(peak, Math.abs(b - a))
    }
    return peak
  }
  // Gap jumps need speed: tuck all the way in.
  const tuckZones = (course.jumps || [])
    .filter((j) => j.gap && (j.lane === 'main' || frame.take.includes(j.lane)))
    .map((j) => [j.d - 140, j.d])
  return { at, demand, bend, passes, frame, tuckZones, bonus, length: end }
}
