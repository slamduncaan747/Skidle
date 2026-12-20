// Smooth centre lines through [d, x] knots. Each span eases in and out, so a
// lane holds its line at every knot and bends between them. Levels and the
// props that follow a lane share this so the art always matches the physics.
export function pathX(knots, d) {
  if (typeof knots === 'number') return knots
  if (d <= knots[0][0]) return knots[0][1]
  for (let i = 1; i < knots.length; i++) {
    const [end, x] = knots[i]
    if (d <= end) {
      const [start, prev] = knots[i - 1]
      const t = (d - start) / (end - start)
      return prev + (x - prev) * t * t * (3 - 2 * t)
    }
  }
  return knots[knots.length - 1][1]
}
