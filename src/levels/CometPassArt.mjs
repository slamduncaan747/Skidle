// Scenery for Comet Pass, written as plain data for the graphics library.
export function cometPassArt({ length, center, pads, jumps, gates }) {
  const placements = [
    { prop: 'startGate', d: 6, x: 0, half: 6 },
    { prop: 'finishArch', d: length, x: 0, half: 18 },
    {
      prop: 'trackBarrier',
      from: 0,
      to: length + 1,
      offset: 14,
      accent: { from: 575, to: 768, color: 'teal' },
    },
  ]
  for (const g of gates) {
    placements.push({ prop: 'ringArch', d: -g.z, x: g.x })
    if (g.alternate != null)
      placements.push({ prop: 'ringArch', d: -g.z, x: g.alternate })
  }
  for (const { x, d } of pads) placements.push({ prop: 'boostPad', d, x })
  for (const d of jumps) placements.push({ prop: 'jumpRamp', d, x: center(d) })
  // Chevrons on the outside of every sharp bend, pointing into the turn.
  for (let d = 0; d < length; d += 12)
    for (const side of [-1, 1])
      if (side * (center(d + 25) - center(d)) < -3)
        placements.push({
          prop: 'chevronSign',
          d,
          x: center(d) + side * 14,
          dir: -side,
        })
  for (let d = 580; d < 761; d += 10)
    placements.push({
      prop: 'tunnelArch',
      d,
      x: center(d),
      color: d % 20 ? 'teal' : 'lilac',
    })
  // The twin spires split the lane around the fork.
  for (let d = 901; d < 952; d += 7)
    placements.push({
      prop: 'crystal',
      d,
      x: 0,
      size: 11 + 7 * Math.cos(d) ** 2,
      color: 0x663aca,
    })
  for (let d = 12; d < length; d += 21)
    for (const sign of [-1, 1])
      placements.push({
        prop: 'crystal',
        d,
        x: center(d) + sign * (20 + 3 * Math.sin(d)),
        size: 10 + 6 * Math.sin(d * sign),
        color: d % 2 ? 0x3dd5ed : 0x8b79ff,
      })
  return {
    theme: 'comet',
    terrain: { width: 48, pisteHalf: 14 },
    scatter: [
      { prop: 'pine', count: 22, offset: [25, 44], vary: { h: [6, 15] }, from: 0 },
      { prop: 'rock', count: 2, offset: [17, 30], vary: { s: [0.6, 1.5] }, from: 10, seed: 3 },
      { prop: 'pistePole', every: 20, phase: 10, offset: [18, 18], from: 10, set: { color: 'coral' } },
    ],
    placements,
  }
}
