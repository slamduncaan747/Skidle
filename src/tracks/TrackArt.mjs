import { randomStream } from '../gfx/Random.mjs'

// Scenery for a track, generated from the built level as plain data.
// Forest and rocks fill the ground outside every lane, so the ridges
// between a shortcut and the main run read as tree lines. Nothing decorative
// is ever placed where a rider can go.
export function trackArt(level) {
  const { def, length, lanes, laneX, halfAt, edgeDistance, center } = level
  // Riders can run out into the rough verge, so solid scenery starts past it.
  const verge = level.rough ?? 2
  const rand = randomStream(def.seed ?? 4040)
  const main = lanes[0]
  const placements = [
    { prop: 'startGate', d: 6, x: center(6), half: Math.min(halfAt(main, 6), 8) },
    { prop: 'finishArch', d: length, x: center(length), half: halfAt(main, length) + 3 },
  ]
  const put = (p) => placements.push(p)

  // A gate is a pair of flags; pass between them. Tight gates fly red.
  for (const g of level.gates)
    for (const ring of g.rings) {
      const color = ring.r < 4 ? 'red' : 'blue'
      put({ prop: 'slalomGate', d: -g.z, x: ring.x - ring.r - 2.3, side: 'LEFT', color })
      put({ prop: 'slalomGate', d: -g.z, x: ring.x + ring.r + 2.3, side: 'RIGHT', color })
    }
  // Bonus gates are wooden posts strung with bunting.
  for (const b of level.bonus) put({ prop: 'ringArch', d: b.d, x: b.x, r: b.r })
  for (const j of level.jumps) {
    const l = lanes.find((l) => l.id === j.lane)
    const path = j.offset ? l.path.map(([d, x]) => [d, x + j.offset]) : l.path
    const half = Math.round(j.width ?? halfAt(l, j.d))
    if (j.kind === 'drop') {
      // A cliff band: boulders frame the lip and spill down the face.
      for (const side of [-1, 1])
        for (let k = 0; k < 3; k++)
          put({ prop: 'rock', d: j.d + 1 + k * 1.5, x: laneX(l, j.d) + j.offset + side * (half + verge + 0.6 + k * 1.2), s: 1.6 - k * 0.3 })
      put({ prop: 'jumpRamp', d: j.d, path, half, length: 6 })
    } else put({ prop: 'jumpRamp', d: j.d, path, half })
    if (j.crevasse) {
      // Snow bridges span the pit; seracs stand at its ends.
      const span = Math.max(4, j.gap - 4)
      for (const [offset, half] of j.bridges)
        put({ prop: 'snowBridge', d: j.d + 2, x: laneX(l, j.d) + j.offset + offset, half, length: span, depth: j.depth })
      const w = halfAt(l, j.d + j.gap / 2)
      for (const side of [-1, 1]) put({ prop: 'serac', d: j.d + j.gap / 2, x: laneX(l, j.d + j.gap / 2) + side * (w + verge + 2), s: 1.6 + rand() })
    }
    if (j.gap) {
      // Red marker poles either side of the landing show how far to fly.
      const land = j.d + j.gap
      for (const side of [-1, 1])
        put({ prop: 'pistePole', d: land, x: laneX(l, land) + side * (halfAt(l, land) + 1), color: 'coral' })
    }
  }
  for (const t of level.trees)
    put(
      t.kind === 'rock'
        ? def.rockProp === 'serac'
          ? { prop: 'serac', d: -t.z, x: t.x, s: t.r * 1.5, solo: true }
          : { prop: 'rock', d: -t.z, x: t.x, s: t.r * 0.95, solo: true }
        : { prop: def.treeProp ?? 'pine', d: -t.z, x: t.x, h: 5 + rand() * 2.5 },
    )
  // Free-form scenery: [prop, d, offset from the main lane centre, params].
  for (const [prop, d, offset = 0, params = {}] of def.decor || []) put({ prop, d, x: center(d) + offset, ...params })
  for (const pad of level.pads) put({ prop: 'boostPad', d: pad.d, x: pad.x, color: 'gold' })
  for (const d of level.rollers) put({ prop: 'crestLine', d, x: center(d), half: halfAt(main, d) })
  // Snow caves: a run of ice arches over a lane.
  for (const [from, to, id = 'main'] of def.tunnels || []) {
    const l = lanes.find((l) => l.id === id)
    for (let d = from; d <= to; d += 3) put({ prop: 'tunnelArch', d, x: laneX(l, d), r: halfAt(l, d) + 1.2 })
  }
  for (const [d, offset = 30, ry = 0] of def.cabins || []) {
    const x = center(d) + offset
    if (edgeDistance(x, d) > 6) put({ prop: 'cabin', d, x, ry, s: 1.1 })
  }

  // Piste poles along every lane edge. Skip any
  // stretch that runs through another lane, so branch mouths stay open.
  const blocked = (x, d, self) =>
    lanes.some((o) => o !== self && d >= o.from && d <= o.to && Math.abs(x - laneX(o, d)) < halfAt(o, d) + 1)
  for (const l of lanes) {
    if (l.secret) {
      // A secret line has no poles or signs, just a cairn beside its mouth.
      const dir = Math.sign(laneX(l, l.from + 30) - center(l.from + 30)) || 1
      const d = l.from + 14
      put({ prop: 'cairn', d, x: laneX(l, d) + dir * (halfAt(l, d) + 1.2) })
      continue
    }
    const from = Math.max(0, l.from),
      to = Math.min(length + 30, l.to)
    for (const side of [-1, 1]) {
      let open = null
      for (let d = from; d <= to + 1; d++) {
        const ok = d <= to && !blocked(laneX(l, d) + side * halfAt(l, d), d, l)
        if (ok && open == null) open = d
        if (!ok && open != null) {
          if (d - open > 3) {
            for (let p = Math.ceil(open / 16) * 16; p < d - 1; p += 16)
                put({ prop: 'pistePole', d: p, x: laneX(l, p) + side * (halfAt(l, p) + 0.6) })
          }
          open = null
        }
      }
    }
    // Exposed edges get close-set coral poles: past them the ground falls away.
    for (const [a, b] of l.exposed || [])
      for (let d = Math.ceil(a / 8) * 8; d <= b; d += 8)
        for (const side of [-1, 1]) {
          const x = laneX(l, d) + side * (halfAt(l, d) + 0.9)
          if (!blocked(x, d, l)) put({ prop: 'pistePole', d, x, color: 'coral' })
        }
    if (l.id === 'main') continue
    // Mark each branch mouth with a sign pointing into it.
    const dir = Math.sign(laneX(l, l.from + 30) - center(l.from + 30)) || 1
    for (const d of [l.from - 30, l.from - 12])
      put({ prop: 'chevronSign', d, x: center(d) - dir * (halfAt(main, d) + verge + 0.8), dir, color: 'orange' })
  }

  // Bends on the main lane get chevrons on the outside of the turn.
  let lastSign = -99
  for (let d = 30; d < length - 20; d += 7)
    for (const side of [-1, 1])
      if (side * (center(d + 25) - center(d)) < -7 && d - lastSign > 30) {
        lastSign = d
        const x = center(d) + side * (halfAt(main, d) + verge + 0.8)
        if (edgeDistance(x, d) > verge) put({ prop: 'chevronSign', d, x, dir: -side, color: 'orange' })
      }

  // Fill the mountain outside the lanes.
  for (let d = -30; d < length + 90; d += 2.2) {
    for (let k = 0; k < 2; k++) {
      const x = center(d) + (rand() * 2 - 1) * 58
      const out = edgeDistance(x, d)
      if (out < verge + 1.5) continue
      // Below a knife edge the slope falls away: keep its face bare.
      if (out < 14 && level.exposedAt(level.laneAt(x, d).lane, d)) continue
      const r = rand()
      if (r < 0.03 && out > verge + 2 && out < verge + 11) put({ prop: 'spire', d, x, size: 7 + rand() * 4, width: 2.6 + rand() })
      else if (r < 0.06) put({ prop: 'bush', d, x, s: 0.8 + rand() * 0.8 })
      else if (r < 0.14) put({ prop: 'rock', d, x, s: 0.6 + rand() * 1.1 })
      else if (r < 0.14 + (def.forest ?? 0.6)) {
        const kind = def.forestMix && rand() < def.forestMix[1] ? def.forestMix[0] : 'pine'
        put({ prop: kind, d, x, h: 6 + rand() * 9 + Math.min(out, 20) * 0.2 })
      }
    }
  }
  return {
    theme: def.theme,
    terrain: { width: 72, pisteHalf: halfAt(main, 0) },
    scatter: [],
    placements,
  }
}
