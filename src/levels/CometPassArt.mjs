// Scenery for Comet Pass, written as plain data for the graphics library.
// A high pass at golden hour: timber gates hung with bunting, groomed lanes,
// an ice-rock tunnel and a granite pinnacle that splits the route.
export function cometPassArt({ length, center, pads, jumps, gates }) {
  const placements = [
    { prop: 'startGate', d: 6, x: 0, half: 6 },
    { prop: 'cabin', d: 14, x: -21, ry: 0.5, s: 1.1 },
    { prop: 'finishArch', d: length, x: 0, half: 18 },
    { prop: 'cabin', d: length + 18, x: 24, ry: -0.6, s: 1.2 },
    { prop: 'trackBarrier', from: 20, to: length - 10, offset: 14 },
  ]
  for (const g of gates) {
    placements.push({ prop: 'ringArch', d: -g.z, x: g.x })
    if (g.alternate != null)
      placements.push({ prop: 'ringArch', d: -g.z, x: g.alternate })
  }
  for (const { x, d } of pads) placements.push({ prop: 'boostPad', d, x })
  for (const d of jumps) placements.push({ prop: 'jumpRamp', d, x: center(d) })
  // Trail signs on the outside of sharp bends, pointing into the turn.
  for (let d = 0; d < length; d += 24)
    for (const side of [-1, 1])
      if (side * (center(d + 25) - center(d)) < -3)
        placements.push({ prop: 'chevronSign', d, x: center(d) + side * 15.5, dir: -side })
  // Glacier Tunnel: an ice gorge with seracs on both walls and three snow bridges.
  for (const d of [600, 680, 752]) placements.push({ prop: 'tunnelArch', d, x: center(d) })
  for (let d = 584; d < 766; d += 9)
    for (const side of [-1, 1])
      placements.push({ prop: 'crystal', d: d + (side > 0 ? 4 : 0), x: center(d) + side * (18 + 2 * Math.abs(Math.sin(d))), size: 4 + 4 * Math.abs(Math.sin(d * side)) })
  // The tree island that splits the lane around the fork.
  for (let d = 901; d < 952; d += 9)
    placements.push({ prop: 'spire', d, x: 0, size: 7 + 5 * Math.cos(d) ** 2, width: 3.4, tree: true })
  // Granite landmarks along the walls of the pass.
  for (let d = 30; d < length; d += 42)
    for (const sign of [-1, 1]) {
      const x = center(d) + sign * (22 + 4 * Math.abs(Math.sin(d)))
      if ((d / 42 + (sign > 0 ? 1 : 0)) % 3 === 0)
        placements.push({ prop: 'spire', d, x, size: 7 + 5 * Math.abs(Math.sin(d * sign)), width: 3, tree: true })
      else placements.push({ prop: 'rock', d, x, s: 1.6 + Math.abs(Math.cos(d))})
    }
  return {
    theme: 'goldenHour',
    terrain: { width: 48, pisteHalf: 14 },
    scatter: [
      { prop: 'pine', count: 26, offset: [24, 44], vary: { h: [6, 14] }, from: 0 },
      { prop: 'bush', count: 8, offset: [16, 30], vary: { s: [0.7, 1.4] }, from: 10, seed: 11 },
      { prop: 'rock', count: 2, offset: [18, 30], vary: { s: [0.6, 1.4] }, from: 10, seed: 3 },
    ],
    placements,
  }
}
