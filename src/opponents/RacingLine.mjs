// A racing line is the lateral position x a skier aims for at each downhill
// distance d. It is built from the course alone (gates, trees and surfaces),
// so any level that follows the Sunridge course shape gets one for free.

const LINE_STEP = 1 // metres between samples

// Is this spot slow or dangerous? Powder drags, trees stop you, banks tip you.
// Set skipPowder to judge trees and banks only.
export function isRoughSnow(course, x, d, skipPowder = false, clearance = 1.6) {
  if (Math.abs(x) > 20.5) return true
  if (!skipPowder && course.getSurfaceType(x, -d) === 'POWDER') return true
  for (const t of course.trees)
    if (Math.abs(-t.z - d) < t.r + clearance && Math.abs(t.x - x) < t.r + clearance)
      return true
  return false
}

// Gate pass points: flag x plus a clearance on the side the rules require.
// LEFT gates (red) are passed with x below the flag, RIGHT gates (blue) above.
export function gatePassPoints(course, margin = 1.2) {
  return course.gates.map((g) => ({
    d: -g.z,
    x: g.x + (g.side === 'LEFT' ? -margin : margin),
    side: g.side === 'LEFT' ? -1 : 1,
  }))
}

/**
 * style.margin    clearance outside each flag in metres (smaller = tighter, riskier)
 * style.margins   optional per-gate margins (overrides margin)
 * style.exit      metres after the last gate to drift back to the centre
 * style.powder    true to ignore powder (but never trees) when choosing a line
 * style.startX    lateral start position
 */
export function buildRacingLine(course, style = {}) {
  const margin = style.margin ?? 1.2
  const passes = gatePassPoints(course, margin)
  if (style.margins)
    passes.forEach((p, i) => {
      const m = style.margins[i] ?? margin
      const flag = p.x - p.side * margin
      p.x = flag + p.side * m
    })
  const end = course.length + 80
  const points = [{ d: 0, x: style.startX ?? 0 }]
  for (const p of passes) points.push({ d: p.d, x: p.x })
  const lastD = passes.length ? passes[passes.length - 1].d : 0
  points.push({ d: Math.min(end - 1, lastD + (style.exit ?? 45)), x: 0 })
  points.push({ d: end, x: 0 })

  const n = Math.ceil(end / LINE_STEP) + 1
  const xs = new Float32Array(n)
  const fixed = new Uint8Array(n) // samples pinned near a gate
  // Cosine easing between control points: zero lateral speed at each pass point,
  // the S-curve a skier makes between alternating flags.
  let k = 0
  for (let i = 0; i < n; i++) {
    const d = i * LINE_STEP
    while (k < points.length - 2 && d > points[k + 1].d) k++
    const a = points[k],
      b = points[k + 1]
    const t = Math.max(0, Math.min(1, (d - a.d) / Math.max(1e-6, b.d - a.d)))
    xs[i] = a.x + ((b.x - a.x) * (1 - Math.cos(Math.PI * t))) / 2
  }
  for (const p of passes)
    for (let j = -5; j <= 2; j++) {
      const i = Math.round(p.d / LINE_STEP) + j
      if (i >= 0 && i < n) fixed[i] = 1
    }

  // Steer around rough snow: shift to the nearest smooth x, searching outward.
  const avoid = (x, d) => isRoughSnow(course, x, d, !!style.powder)
  for (let i = 0; i < n; i++) {
    if (fixed[i] || !avoid(xs[i], i * LINE_STEP)) continue
    for (let off = 0.5; off <= 18; off += 0.5) {
      const r = xs[i] + off,
        l = xs[i] - off
      // Prefer the side nearer the centre on a tie.
      const order = Math.abs(r) < Math.abs(l) ? [r, l] : [l, r]
      const pick = order.find((x) => !avoid(x, i * LINE_STEP))
      if (pick !== undefined) {
        xs[i] = pick
        break
      }
    }
  }
  // Gentle smoothing so detours ease in and out instead of snapping.
  const smoothed = Float32Array.from(xs)
  const w = Math.max(0, Math.round((style.smooth ?? 6) / LINE_STEP))
  for (let pass = 0; pass < 2 && w > 0; pass++)
    for (let i = 0; i < n; i++) {
      if (fixed[i]) continue
      let sum = 0,
        count = 0
      for (let j = -w; j <= w; j++) {
        const q = i + j
        if (q >= 0 && q < n) {
          sum += smoothed[q]
          count++
        }
      }
      smoothed[i] = sum / count
    }

  function at(d) {
    const f = Math.max(0, Math.min(n - 1.001, d / LINE_STEP))
    const i = Math.floor(f)
    return smoothed[i] + (smoothed[i + 1] - smoothed[i]) * (f - i)
  }
  // Steepest lateral demand |dx/dd| between two distances: how hard the line turns.
  function demand(d0, d1) {
    let peak = 0
    for (let d = d0; d <= d1; d += 2) peak = Math.max(peak, Math.abs(at(d + 1) - at(d - 1)) / 2)
    return peak
  }
  return { at, demand, passes, length: end }
}
