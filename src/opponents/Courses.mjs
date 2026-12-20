// Every map a bot or RL skier can ski: the hand-built levels plus an endless
// supply of procedural training courses that follow the same course shape.
import { sunridge } from '../levels/Sunridge.mjs'
import { seededRandom } from './Random.mjs'

export const courseCatalog = {
  sunridge: () => sunridge(false),
  sprint: () => sunridge(true),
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

// 'sunridge', 'sprint' or 'training:<seed>'.
export function courseByName(name) {
  if (courseCatalog[name]) return courseCatalog[name]()
  const m = /^training:(\d+)$/.exec(name)
  if (m) return trainingCourse(Number(m[1]))
  throw new Error('Unknown course ' + name + '. Try ' + Object.keys(courseCatalog).join(', ') + ' or training:<seed>')
}
