// Race framing stays aligned with the downhill axis. Only position enters
// this filter. The skier's edge, heading, velocity angle and boosts do not.
export const racePitch = -0.325
const back = 9.6
const lift = 5.65
const fields = [
  'x',
  'y',
  'z',
  'heading',
  'edgeLean',
  'crouch',
  'pitch',
  'cameraX',
  'cameraY',
]

export class FollowCamera {
  constructor(course) {
    this.height = course.getTerrainHeight
    this.previous = {}
    this.current = {}
    this.frame = {}
  }

  reset(player) {
    this.smoothX = player.x
    this.smoothY = player.y
    this.pitch = 0
    this.advance(player, 0)
    Object.assign(this.previous, this.current)
  }

  // The camera updates on simulation ticks so its response is independent
  // of display refresh rate. Bound the lag for narrow portrait screens.
  advance({ x, y, z, heading, edgeLean, crouch, grounded }, dt) {
    const swap = this.previous
    this.previous = this.current
    this.current = swap
    const h = this.height
    const ground = h(x, z)
    this.smoothX += (x - this.smoothX) * (1 - Math.exp(-dt * 10))
    const cameraX = x - 1.25 * Math.tanh((x - this.smoothX) / 1.25)
    // Look across small bumps. Follow the flight arc without snapping
    // back to the ground on the first tick of a jump.
    const surface = (h(x, z - 3) + 2 * ground + h(x, z + 3)) / 4
    const target = surface + 0.77 * Math.max(0, y - ground)
    this.smoothY += (target - this.smoothY) * (1 - Math.exp(-dt * 8))
    const cameraY = Math.max(
      this.smoothY + lift,
      h(cameraX, z + back) + 1.45,
      y + 3.6,
    )
    const dx = Math.sin(heading),
      dz = -Math.cos(heading)
    const pitch = grounded
      ? Math.atan((h(x + dx, z + dz) - h(x - dx, z - dz)) * 0.5)
      : -0.08
    this.pitch += (pitch - this.pitch) * (dt ? 1 - Math.exp(-dt * 16) : 1)
    Object.assign(this.current, {
      x,
      y,
      z,
      heading,
      edgeLean,
      crouch,
      pitch: this.pitch,
      cameraX,
      cameraY,
    })
  }

  sample(alpha) {
    const a = this.previous,
      b = this.current,
      f = this.frame
    for (const k of fields) f[k] = a[k] + (b[k] - a[k]) * alpha
    f.cameraZ = f.z + back
    return f
  }
}
