import { freshEdges, clearEdges, setEdge, finishEdge } from './Edges.mjs'
export const powderSurf = Object.freeze({
  gravity: 25.0,
  turnRate: 2.55,
  edgeGrip: 0.8,
  iceGrip: 0.5,
  tuckBoost: 1.18,
  carveRebound: 0.36,
})

const MAX_HEADING = (70 * Math.PI) / 180
const MAX_SLIP = (35 * Math.PI) / 180 // ±35° strict clamp
const ROUGH_START = 1.0 // metres past the piste edge where the rough bites
const ROUGH_CAP = 13 // m/s the rough drags you toward (about 29 MPH)
const ROUGH_DRAG = 1.8 // per second: how fast speed above the cap bleeds off
const ROUGH_FLOOR = 7 // m/s: the rough slows you but never leaves you stuck

export function createSkier(terrain) {
  return {
    x: 0,
    y: terrain.getTerrainHeight(0, 0),
    z: 0,
    vy: 0,
    speed: 8.0,
    heading: 0, // 0 = straight downhill (0, 0, -1). - = Left (-X), + = Right (+X)
    velAngle: 0, // velocity direction angle in XZ plane
    slip: 0, // velAngle - heading
    grounded: true,
    tucking: false,
    braking: false,
    surface: 'GROOMED',
    ...freshEdges(),
    edgeLean: 0,
    crouch: 0,
    slopeDeg: 13,
  }
}

// Coordinates in metres, time in seconds. Consume hop for one tick only.
export function stepSkier(skier, keys, terrain, dt, params = powderSurf) {
  const { getTerrainHeight, getSurfaceType, WORLD_HALF_WIDTH, canLaunch } =
    terrain
  let rebound = false
  let spray = null
  // Steering input: A/Left = -1 (decreases heading -> -X), D/Right = +1 (increases heading -> +X)
  let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
  skier.tucking = keys.tuck && !keys.brake
  skier.braking = keys.brake
  skier.surface = getSurfaceType(skier.x, skier.z)

  // Surface grip & drag properties
  let surfGrip = params.edgeGrip
  let surfDrag = 0.0042
  if (skier.surface === 'ICE') {
    surfGrip = params.iceGrip // ice: fast, low drag, steerable
    surfDrag = 0.002
  } else if (skier.surface === 'POWDER') {
    surfGrip = 0.78 // floaty, higher drag
    surfDrag = 0.0115
  }

  if (skier.grounded) {
    const oldHeading = skier.heading
    const turn = setEdge(skier, steer, dt)
    skier.heading = Math.max(
      -MAX_HEADING,
      Math.min(MAX_HEADING, oldHeading + turn * params.turnRate * dt),
    )
    const rotation = Math.abs(skier.heading - oldHeading)
    // A weighted edge grips. Pivoting lets the skis skid sideways.
    const effectiveGrip =
      surfGrip *
      (skier.braking || skier.skid ? 0.55 : 1 + 0.32 * skier.pressure)
    const trackRate = 2 + effectiveGrip * 9.5
    skier.velAngle +=
      (skier.heading - skier.velAngle) * (1 - Math.exp(-trackRate * dt))

    // Strictly clamp slip angle to [-35°, +35°] so skier never spins out
    let slip = skier.velAngle - skier.heading
    if (slip > MAX_SLIP) {
      slip = MAX_SLIP
      skier.velAngle = skier.heading + MAX_SLIP
    }
    if (slip < -MAX_SLIP) {
      slip = -MAX_SLIP
      skier.velAngle = skier.heading - MAX_SLIP
    }
    skier.slip = slip

    // 3. Pure Gravity & Slope Propulsion along direction of travel (-Z downhill)
    const dirX = Math.sin(skier.velAngle)
    const dirZ = -Math.cos(skier.velAngle)
    const hHere = getTerrainHeight(skier.x, skier.z)
    const hAhead = getTerrainHeight(skier.x + dirX * 0.6, skier.z + dirZ * 0.6)
    const slopeAlongVel = (hHere - hAhead) / 0.6
    skier.slopeDeg = Math.max(
      0,
      Math.round((Math.atan(Math.max(0, slopeAlongVel)) * 180) / Math.PI),
    )

    // Gravity acceleration proportional to slope
    const tuckAccel = skier.tucking ? params.tuckBoost : 1.0
    const gravAccel =
      params.gravity * Math.max(-0.08, slopeAlongVel) * tuckAccel

    // Aerodynamic + snow drag (lower when tucked)
    const aeroDrag = (skier.tucking ? 0.0022 : 0.0038) + surfDrag
    const dragDecel = aeroDrag * skier.speed * skier.speed

    // Skid / Edge Braking friction
    const absSlip = Math.abs(skier.slip)
    const sliding = skier.skid > 0 || skier.braking || absSlip > 0.305
    const skidDecel =
      absSlip * absSlip * (sliding ? 30 : 10) +
      (skier.braking ? 10.5 + skier.speed * 0.45 : skier.skid ? 6 : 0)
    // Keep excess speed from boosts and tucks, then bleed it off naturally.
    const excess = Math.max(0, skier.speed - (skier.tucking ? 41 : 34))
    skier.speed = Math.max(
      3.5,
      Math.min(
        43,
        skier.speed + (gravAccel - dragDecel - skidDecel - excess * 1.6) * dt,
      ),
    )
    // Deep rough snow beyond the piste: speed bleeds away toward a crawl, the
    // deeper you go the harder, like running a kart onto the grass.
    const rough = terrain.offPiste ? terrain.offPiste(skier.x, skier.z * -1) : 0
    skier.offPiste = rough > ROUGH_START
    if (skier.offPiste) {
      const bite = Math.min(1, (rough - ROUGH_START) / 1.5)
      if (skier.speed > ROUGH_CAP) skier.speed -= (skier.speed - ROUGH_CAP) * ROUGH_DRAG * bite * dt
      else skier.speed = Math.max(skier.speed, ROUGH_FLOOR)
    }
    const link = finishEdge(skier, steer, rotation, dt)
    if (link) {
      // Only return momentum lost on the last edge. Never add power to a glide.
      const loss = Math.max(0, skier.recoveryLimit - skier.speed)
      skier.speed += Math.min(loss, params.carveRebound * link)
      rebound = true
    }

    // 5. Controlled Hop on Space
    if (keys.hop) {
      skier.grounded = false
      skier.vy = 4.6
    }

    // 6. Emit snow spray on hard carves, braking, or powder
    if (
      skier.speed > 8 &&
      (sliding || skier.technique === 'Loaded' || absSlip > 0.16 || skier.surface === 'POWDER')
    ) {
      const spraySide = Math.sign(skier.slip || -steer || 1)
      spray = [
        skier.x,
        skier.y,
        skier.z,
        dirX * skier.speed,
        dirZ * skier.speed,
        spraySide,
        sliding || skier.surface === 'POWDER',
      ]
    }
  } else {
    clearEdges(skier)
    // Mid-air: zero steering, controlled gravity arc
    skier.vy -= 18.5 * dt
    skier.y += skier.vy * dt
  }

  // Integrate XZ position
  const vx = Math.sin(skier.velAngle) * skier.speed
  const vz = -Math.cos(skier.velAngle) * skier.speed
  skier.x += vx * dt
  skier.z += vz * dt

  // Limit travel relative to the moving centre of the piste.
  const middle = terrain.center?.(-skier.z) ?? 0
  const half = WORLD_HALF_WIDTH - 6
  // Tracks with several lanes supply their own limit; others use one corridor.
  const bound = terrain.limit
    ? terrain.limit(skier.x, -skier.z)
    : Math.max(middle - half, Math.min(middle + half, skier.x))
  const side = Math.sign(skier.x - bound)
  skier.walled = bound !== skier.x
  skier.scraping = skier.walled || !!(skier.grounded && skier.offPiste)
  if (bound !== skier.x) {
    clearEdges(skier)
    skier.x = bound
    if (terrain.limit) {
      // Glance off the trees: turned back toward the piste, keeping most of
      // your speed, so a wall never pins you.
      if (side * skier.heading > -0.25) skier.heading = -side * 0.25
      if (skier.grounded) {
        skier.velAngle = skier.heading
        skier.speed = Math.max(ROUGH_FLOOR, skier.speed - 0.5 * skier.speed * dt)
      }
    } else {
      if (side * skier.heading > 0) skier.heading = 0
      if (terrain.center && skier.grounded) {
        skier.velAngle = -side * 0.18
        skier.speed = Math.max(5, skier.speed - 0.75 * skier.speed * dt)
      }
    }
  }

  // Ground-Hugging Suspension & terrain Roller Pumping
  const groundY = getTerrainHeight(skier.x, skier.z)
  const distDown = -skier.z
  if (skier.grounded) {
    const drop = skier.y - groundY
    // Only launch briefly on terrain rollers if going fast WITHOUT tucking
    if (
      !skier.tucking &&
      drop > 0.24 * (60 * dt) &&
      skier.speed > 19 &&
      canLaunch(distDown)
    ) {
      skier.grounded = false
      skier.vy = Math.min(3.4, (drop * 3.2) / (60 * dt))
    } else {
      skier.y = groundY
      skier.vy = 0
    }
  } else {
    if (skier.y <= groundY) {
      skier.y = groundY
      skier.vy = 0
      skier.grounded = true
    }
  }
  // Visual lean & crouch smoothing
  const targetLean = skier.grounded
    ? -steer * (skier.braking ? 0.16 : skier.pressure * 0.48) - skier.slip * 0.3
    : 0
  skier.edgeLean += (targetLean - skier.edgeLean) * Math.min(1, dt * 11)
  const targetCrouch = skier.tucking ? 1 : 0
  skier.crouch += (targetCrouch - skier.crouch) * Math.min(1, dt * 12)
  return { rebound, spray }
}
