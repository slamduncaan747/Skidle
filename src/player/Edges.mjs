// Steering is digital. Use the time spent turning and the distance the skis
// actually rotate to distinguish small corrections from loaded edges.
const releaseMin = 0.05
export const releaseMax = 10 / 60
export const linkThreshold = 0.56
export function freshEdges() {
  return {
    pressure: 0,
    edgeDir: 0,
    neutral: 0,
    skid: 0,
    transfer: 0,
    entrySpeed: 0,
    recoveryLimit: 0,
    carveEnergy: 0,
    technique: 'Glide',
  }
}

export function clearEdges(p) {
  Object.assign(p, freshEdges())
}

export function setEdge(p, steer, dt) {
  p.skid = Math.max(0, p.skid - dt)
  if (p.braking) {
    clearEdges(p)
    p.technique = steer ? 'Pivot' : 'Brake'
    return steer * 1.38
  }
  if (!steer) {
    p.neutral += dt
    p.pressure = Math.max(0, p.pressure - dt * 10)
    p.transfer = 0
    if (p.neutral > releaseMax) {
      p.carveEnergy = 0
      p.edgeDir = 0
    }
    p.technique = p.skid
      ? 'Skid'
      : p.carveEnergy >= linkThreshold && p.neutral >= releaseMin
        ? 'Switch'
        : p.tucking
          ? 'Tuck'
          : 'Glide'
    return 0
  }

  if (p.edgeDir !== steer) {
    if (p.edgeDir && p.carveEnergy >= linkThreshold) {
      if (p.neutral >= releaseMin && p.neutral <= releaseMax) {
        p.transfer = p.carveEnergy
        p.recoveryLimit = p.entrySpeed
      } else {
        // Force the skis across the line of travel for an emergency pivot.
        p.skid = 0.19
      }
    } else p.transfer = 0
    p.entrySpeed = p.speed
    p.edgeDir = steer
    p.pressure = 0
    p.carveEnergy = 0
  }
  p.neutral = 0
  p.pressure = Math.min(1, p.pressure + dt * 7.5)
  const authority = p.tucking ? 0.56 : 1
  return steer * authority * (p.skid ? 1.22 : 0.44 + 0.48 * p.pressure)
}

export function finishEdge(p, steer, rotation, dt) {
  if (!steer || p.braking) return 0
  const sliding = p.skid > 0 || Math.abs(p.slip) > 0.305
  if (sliding || rotation < 0.001 || p.speed < 9) {
    p.transfer = 0
    p.carveEnergy = Math.max(0, p.carveEnergy - 4 * dt)
    p.technique = sliding ? 'Skid' : 'Glide'
    return 0
  }
  // Build pressure through a real arc, never against the heading stop.
  p.carveEnergy = Math.min(1, p.carveEnergy + rotation * 1.6)
  p.technique = p.carveEnergy >= linkThreshold ? 'Loaded' : 'Carve'
  if (p.transfer && p.pressure >= 0.6) {
    const strength = p.transfer
    p.transfer = 0
    return strength
  }
  return 0
}
