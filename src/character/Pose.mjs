// Pure pose maths for the skier rig. No Three.js here so it runs under Node tests.
// Root space: metres, +Y up, the rider faces -Z (downhill), +X is the rider's right.

export const riderBody = Object.freeze({
  thigh: 0.46,
  shin: 0.45,
  upperArm: 0.31,
  forearm: 0.3,
  hipX: 0.12, // hip joints either side of the pelvis
  footY: 0.2, // ankle height above the ski base
  stanceX: 0.22, // ski centre either side of the root
  standY: 0.98, // relaxed hip height
  shoulder: [0.31, 0.47, 0.01], // in chest space, X mirrored per side
  head: [0, 0.79, -0.03],
})

// Two-bone solve. Returns the middle joint and the reachable end point.
export function solveLimb(a, b, from, to, hint) {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
  let len = Math.hypot(d[0], d[1], d[2]) || 1e-6
  const dir = d.map((v) => v / len)
  len = Math.min((a + b) * 0.999, Math.max(Math.abs(a - b) + 1e-4, len))
  const cos = Math.min(1, Math.max(-1, (a * a + len * len - b * b) / (2 * a * len)))
  const along = a * cos,
    out = a * Math.sqrt(1 - cos * cos)
  const dot = hint[0] * dir[0] + hint[1] * dir[1] + hint[2] * dir[2]
  let bend = [hint[0] - dir[0] * dot, hint[1] - dir[1] * dot, hint[2] - dir[2] * dot]
  const bl = Math.hypot(bend[0], bend[1], bend[2])
  bend = bl < 1e-6 ? [0, 0, -1] : bend.map((v) => v / bl)
  const mid = [0, 1, 2].map((i) => from[i] + dir[i] * along + bend[i] * out)
  const end = [0, 1, 2].map((i) => from[i] + dir[i] * len)
  return { mid, end, reach: len }
}

export function newPoseMemory() {
  return {
    t: 0,
    brake: 0,
    air: 0,
    tuck: 0,
    lean: 0,
    slip: 0,
    grounded: true,
    vy: 0,
    land: 0,
    landT: 9,
    leanSide: 0,
    plantSide: 0,
    plantT: 9,
    bobT: 9,
    boostT: 9,
    stumbleT: 9,
    stumbleSide: 1,
    finishT: 0,
  }
}

const poseEase = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt))
const poseMix = (a, b, t) => a + (b - a) * t
const poseBump = (t, length) => (t < length ? Math.sin((Math.PI * t) / length) : 0)

/**
 * player: SkiController state (or a ghost echo with fewer fields).
 * cues: one frame of events { rebound, boost, graze }.
 * phase: 'ready' | 'push' | 'race' | 'finish'.
 * m: memory from newPoseMemory(), updated in place.
 */
export function riderPose(player, cues = {}, phase = 'race', m, dt = 1 / 60) {
  const p = player
  m.t += dt
  const grounded = p.grounded !== false
  if (!m.grounded && grounded && phase !== 'ready') {
    m.land = Math.min(1, Math.max(0.25, -m.vy / 7))
    m.landT = 0
  }
  m.grounded = grounded
  m.vy = p.vy ?? 0
  m.landT += dt
  m.plantT += dt
  m.bobT += dt
  m.boostT += dt
  m.stumbleT += dt
  m.finishT = phase === 'finish' ? m.finishT + dt : 0
  if (cues.rebound) m.bobT = 0
  if (cues.boost) m.boostT = 0
  if (cues.graze) {
    m.stumbleT = 0
    m.stumbleSide = Math.sign(p.edgeLean || 1)
  }

  m.brake = poseEase(m.brake, p.braking && grounded ? 1 : 0, 10, dt)
  m.air = poseEase(m.air, grounded ? 0 : 1, grounded ? 14 : 7, dt)
  m.tuck = p.crouch ?? 0
  m.lean = p.edgeLean ?? 0
  m.slip = poseEase(m.slip, p.slip ?? 0, 12, dt)

  // A pole plant on the new inside hand each time the lean swaps side.
  const leanSide = Math.abs(m.lean) > 0.14 ? Math.sign(m.lean) : 0
  if (leanSide && leanSide !== m.leanSide) {
    if (m.leanSide && grounded && (p.speed ?? 10) > 7 && m.tuck < 0.5) {
      m.plantSide = -leanSide // negative lean is a right turn, so the right hand plants
      m.plantT = 0
    }
    m.leanSide = leanSide
  }

  const tuck = m.tuck,
    brake = m.brake,
    air = m.air
  const land = m.land * poseBump(m.landT, 0.32)
  const bob = poseBump(m.bobT, 0.3)
  const lunge = poseBump(m.boostT, 0.5)
  const stumble = poseBump(m.stumbleT, 0.45)
  const fin = Math.min(1, m.finishT / 0.6)
  const speed = p.speed ?? 15
  const powder = p.surface === 'POWDER' && grounded ? 1 : 0
  const ice = p.surface === 'ICE' && grounded ? 1 : 0
  const pushT = phase === 'push' ? m.t % 0.75 : 0
  const pushing = phase === 'push' ? 1 : 0
  const ready = phase === 'ready' ? 1 : 0

  // Lower body
  let hipsY =
    riderBody.standY -
    tuck * 0.3 -
    brake * 0.08 -
    land * 0.26 -
    air * 0.12 -
    Math.abs(m.lean) * 0.1 +
    bob * 0.06 +
    powder * Math.sin(m.t * 9) * 0.02 -
    pushing * poseBump(pushT, 0.75) * 0.1
  hipsY = poseMix(hipsY, riderBody.standY + 0.02, fin)
  const hipsZ = tuck * 0.07 + brake * 0.12 + land * 0.05
  const lean = m.lean * (1 - fin)
  const wedge = brake * (1 - air)
  const chatter = ice * Math.min(1, Math.abs(m.slip) * 8) * Math.sin(m.t * 57) * 0.04
  const skiY = -powder * 0.06 + air * 0.18
  const skis = {}
  for (const [k, side] of [
    ['L', -1],
    ['R', 1],
  ])
    skis[k] = {
      x: side * (riderBody.stanceX + wedge * 0.14 - air * 0.03),
      y: skiY,
      z: 0,
      yaw: side * 0.3 * wedge + m.slip * 0.15 * (1 - air),
      roll: lean * 0.85 + side * wedge * 0.22 + chatter,
    }

  // Upper body. Negative rx bends forward.
  const spine = {
    rx: -(
      0.12 +
      tuck * 0.95 +
      brake * 0.12 +
      land * 0.35 +
      air * 0.15 +
      lunge * 0.22 +
      pushing * poseBump(pushT, 0.75) * 0.55
    ),
    ry: -m.slip * 0.6,
    rz: -lean * 0.5 + stumble * m.stumbleSide * 0.35,
  }
  spine.rx = poseMix(spine.rx, 0.05, fin) + ready * 0.08
  const head = {
    rx: -spine.rx * 0.75,
    ry: m.slip * 0.45 - lean * 0.35 + stumble * 0.25,
  }

  // Hands in chest space, poles as world pitch (+ tips forward, - tips back).
  const pull = Math.min(1, Math.max(0, (speed - 15) / 25)) * (1 - tuck)
  const hands = {},
    poles = {}
  for (const [k, side] of [
    ['L', -1],
    ['R', 1],
  ]) {
    let h = [side * (0.42 - pull * 0.06), 0.1, -0.3 + pull * 0.03]
    let pole = -0.6
    const blend = (to, toPole, w) => {
      h = h.map((v, i) => poseMix(v, to[i], w))
      pole = poseMix(pole, toPole, w)
    }
    blend([side * 0.13, 0.24, -0.4], -1.75, tuck)
    blend([side * 0.56, 0.15, -0.22], -0.35, brake)
    blend([side * 0.64, 0.4, -0.12], -0.95, air)
    if (m.plantSide === side) blend([side * 0.4, 0.06, -0.5], 0.28, poseBump(m.plantT, 0.42))
    if (pushing) {
      const s = pushT / 0.75
      blend(
        [side * 0.36, poseMix(0.35, -0.12, s), poseMix(-0.48, 0.22, s)],
        poseMix(0.3, -1.25, s),
        1,
      )
    }
    if (ready) blend([side * 0.4, 0.06, -0.36], 0.1, 1)
    blend([side * (0.6 + stumble * 0.2), 0.45 + stumble * 0.2, -0.1], -1.1, stumble * 0.8)
    blend([side * 0.34, 1.05, -0.08], -3.05, fin)
    hands[k] = h
    poles[k] = pole - spine.rx // relative to the chest
  }

  return {
    hips: { y: hipsY, z: hipsZ },
    lean,
    spine,
    head,
    hands,
    poles,
    skis,
    state:
      phase === 'finish'
        ? 'finish'
        : phase === 'ready' || phase === 'push'
          ? phase
          : !grounded
            ? 'air'
            : m.landT < 0.32
              ? 'land'
              : m.stumbleT < 0.45
                ? 'stumble'
                : 'skiing',
  }
}

// Joint positions in root space, shared by the renderer and the tests.
export function hipPoint(pose, side) {
  const x = side * riderBody.hipX,
    y = pose.hips.y,
    c = Math.cos(pose.lean),
    s = Math.sin(pose.lean)
  return [x * c - y * s, x * s + y * c, pose.hips.z]
}

export function footPoint(ski) {
  const fx = -riderBody.footY * Math.sin(ski.roll),
    fy = riderBody.footY * Math.cos(ski.roll)
  return [
    ski.x + fx * Math.cos(ski.yaw),
    ski.y + fy,
    ski.z - fx * Math.sin(ski.yaw),
  ]
}

export function legChain(pose, side) {
  const ski = pose.skis[side < 0 ? 'L' : 'R']
  const hip = hipPoint(pose, side)
  const { mid, end } = solveLimb(
    riderBody.thigh,
    riderBody.shin,
    hip,
    footPoint(ski),
    [side * 0.15, 0, -1],
  )
  return { hip, knee: mid, ankle: end }
}

export function armChain(pose, side) {
  const [sx, sy, sz] = riderBody.shoulder
  const shoulder = [side * sx, sy, sz]
  const { mid, end } = solveLimb(
    riderBody.upperArm,
    riderBody.forearm,
    shoulder,
    pose.hands[side < 0 ? 'L' : 'R'],
    [side * 0.8, -0.35, 0.6],
  )
  return { shoulder, elbow: mid, hand: end }
}
