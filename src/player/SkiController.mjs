export const powderSurf = Object.freeze({
  gravity: 25.0,
  turnRate: 2.55,
  edgeGrip: 0.8,
  iceGrip: 0.5,
  tuckBoost: 1.18,
  carveRebound: 2.1,
})

const MAX_HEADING = (70 * Math.PI) / 180
export const momentum = Object.freeze({ ...powderSurf, speedSteering: true })
export function steeringAt(speed, params = powderSurf) {
  if (!params.speedSteering)
    return { limit: MAX_HEADING, rate: params.turnRate }
  const f = Math.min(1, Math.max(0, (speed - 7) / 33))
  const t = f * f * (3 - 2 * f)
  return { limit: ((68 - 46 * t) * Math.PI) / 180, rate: 3.25 - 2.35 * t }
}
const MAX_SLIP = (35 * Math.PI) / 180 // ±35° strict clamp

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
    carveEnergy: 0, // 0..1
    lastCarveDir: 0,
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
    // 1. Update ski heading (wider turning radius when tucking)
    const turnMult = skier.tucking ? 0.56 : skier.braking ? 1.15 : 1.0
    const { limit, rate } = steeringAt(skier.speed, params)
    skier.heading += steer * rate * turnMult * dt
    skier.heading = Math.max(-limit, Math.min(limit, skier.heading))

    // 2. Coupled velocity tracking toward ski heading based on surface grip
    const effectiveGrip = skier.braking ? surfGrip * 0.42 : surfGrip
    const trackRate = 2.0 + effectiveGrip * 9.5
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
    const skidDecel =
      absSlip * absSlip * (params.speedSteering ? 12 : 26) +
      (skier.braking ? 10.5 + skier.speed * 0.45 : 0)

    skier.speed += (gravAccel - dragDecel - skidDecel) * dt
    const maxSpeed = params.speedSteering ? 46 : skier.tucking ? 41.0 : 34.0
    skier.speed = Math.max(3.5, Math.min(maxSpeed, skier.speed))

    // 4. Clean Carving & Carve Rebound
    const isCleanCarve =
      Math.abs(steer) > 0.1 &&
      !skier.braking &&
      absSlip < 0.26 &&
      skier.speed > 10
    if (isCleanCarve) {
      const steerDir = Math.sign(steer)
      // Detect smooth edge-to-edge transition when Carve Energy >= 55%
      if (
        skier.lastCarveDir !== 0 &&
        steerDir !== skier.lastCarveDir &&
        skier.carveEnergy >= 0.55
      ) {
        const boost = params.carveRebound * skier.carveEnergy
        skier.speed = Math.min(
          params.speedSteering ? 46 : 43,
          skier.speed + boost,
        )
        skier.carveEnergy = 0
        rebound = true
      }
      skier.lastCarveDir = steerDir
      skier.carveEnergy = Math.min(1, skier.carveEnergy + 0.52 * dt)
    } else {
      skier.carveEnergy = Math.max(0, skier.carveEnergy - 0.65 * dt)
      if (skier.carveEnergy < 0.05) skier.lastCarveDir = 0
    }

    // 5. Controlled Hop on Space
    if (keys.hop) {
      skier.grounded = false
      skier.vy = 4.6
    }

    // 6. Emit snow spray on hard carves, braking, or powder
    if (
      skier.speed > 8 &&
      (skier.braking || absSlip > 0.1 || skier.surface === 'POWDER')
    ) {
      const spraySide = Math.sign(skier.slip || -steer || 1)
      spray = [
        skier.x,
        skier.y,
        skier.z,
        dirX * skier.speed,
        dirZ * skier.speed,
        spraySide,
        skier.braking || skier.surface === 'POWDER',
      ]
    }
  } else {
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
  const side = Math.sign(skier.x - middle)
  if (Math.abs(skier.x - middle) > half) {
    skier.x = middle + side * half
    if (side * skier.heading > 0) skier.heading = 0
    if (terrain.center && skier.grounded) {
      skier.velAngle = -side * 0.18
      skier.speed = Math.max(5, skier.speed - 0.75 * skier.speed * dt)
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
  const targetLean = -steer * 0.42 - skier.slip * 0.45
  skier.edgeLean += (targetLean - skier.edgeLean) * Math.min(1, dt * 11)
  const targetCrouch = skier.tucking ? 1 : 0
  skier.crouch += (targetCrouch - skier.crouch) * Math.min(1, dt * 12)
  return { rebound, spray }
}
