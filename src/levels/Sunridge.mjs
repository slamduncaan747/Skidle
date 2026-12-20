import { sunridgeArt } from './SunridgeArt.mjs'
const COURSE_LENGTH = 1120
const PISTE_HALF_WIDTH = 22
const WORLD_HALF_WIDTH = 46

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/**
 * Base elevation by downhill distance d = -z (0..1120m+)
 */
function getBaseElevation(d) {
  if (d <= 0) return 260
  let y = 260
  const segments = [
    { end: 140, slope: 0.24 }, // Zone 1: Start Gate Drop (steep groomed ramp)
    { end: 400, slope: 0.22 }, // Zone 2: Carving S-Turns
    { end: 580, slope: 0.24 }, // Zone 3: Blue Ice Chute
    { end: 760, slope: 0.21 }, // Zone 4: 3-Roller Pump Zone
    { end: 940, slope: 0.155 }, // Zone 5: Flat Traverse & Deep Powder Shortcut
    { end: 1120, slope: 0.28 }, // Zone 6: Final Steep Pitch
    { end: 1320, slope: 0.04 }, // Finish outrun
  ]
  let prev = 0
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i]
    if (d <= s.end) {
      y -= (d - prev) * s.slope
      break
    } else {
      y -= (s.end - prev) * s.slope
      prev = s.end
    }
  }
  return y
}

/**
 * Analytical terrain height y(x, z)
 */
function getTerrainHeight(x, z) {
  const d = -z
  let y = getBaseElevation(d)

  // Subtle natural mountain undulation
  y += Math.sin(d * 0.015) * 0.22 + Math.cos(x * 0.065 + d * 0.012) * 0.16

  // Zone 4 (d = 580..760): 3 smooth sinusoidal rollers
  const rollerMask = smoothstep(585, 605, d) * (1 - smoothstep(740, 760, d))
  if (rollerMask > 0) {
    const phase = ((d - 595) / 52) * Math.PI * 2
    y += rollerMask * Math.sin(phase) * 1.45
  }

  // Gently banked outer snow walls beyond |x| > 21m
  const absX = Math.abs(x)
  if (absX > 21) {
    const edge = absX - 21
    y += edge * edge * 0.025
  }
  return y
}

function getTerrainNormal(x, z, out) {
  const e = 0.25
  const hL = getTerrainHeight(x - e, z)
  const hR = getTerrainHeight(x + e, z)
  const hB = getTerrainHeight(x, z - e)
  const hF = getTerrainHeight(x, z + e)
  return out.set(hL - hR, 2 * e, hB - hF).normalize()
}

/**
 * Surface type lookup: 'GROOMED' | 'ICE' | 'POWDER'
 */
function getSurfaceType(x, z) {
  const d = -z
  // Zone 3 (-400 to -580): Blue Ice Chute across the main line
  if (d > 408 && d < 572) {
    const iceCenter = Math.sin(((d - 408) / 164) * Math.PI) * -4.5
    if (Math.abs(x - iceCenter) < 10.5) return 'ICE'
  }
  // Zone 5 (-760 to -940): Deep Powder Tree Shortcut on the left (x < -3.5)
  if (d > 768 && d < 932 && x < -3.5 && x > -22) {
    return 'POWDER'
  }
  // Off-piste deep powder outside main groomed corridor
  if (Math.abs(x) > PISTE_HALF_WIDTH) return 'POWDER'
  return 'GROOMED'
}

function getZoneName(z) {
  const d = -z
  if (d < 140) return 'Summit drop'
  if (d < 400) return 'Slalom'
  if (d < 580) return 'Blue ice'
  if (d < 760) return 'Rollers'
  if (d < 940) return 'Powder glade'
  if (d < 1120) return 'Final pitch'
  return 'Finish Corral'
}

// =========================================================================
// 3. COURSE DATA: 8 SLALOM GATES, ROLLER CRESTS, SECTORS
const GATES_DATA = [
  { z: -165, x: -5.5, side: 'LEFT', color: 'RED' },
  { z: -195, x: 5.5, side: 'RIGHT', color: 'BLUE' },
  { z: -225, x: -6.0, side: 'LEFT', color: 'RED' },
  { z: -255, x: 6.0, side: 'RIGHT', color: 'BLUE' },
  { z: -285, x: -6.0, side: 'LEFT', color: 'RED' },
  { z: -315, x: 6.0, side: 'RIGHT', color: 'BLUE' },
  { z: -345, x: -5.5, side: 'LEFT', color: 'RED' },
  { z: -375, x: 5.5, side: 'RIGHT', color: 'BLUE' },
]

// 3 Roller Crests in Zone 4 (sin(phase) peaks at phase = PI/2 -> d = 608, 660, 712)
const ROLLER_CRESTS_D = [608, 660, 712]
const SECTORS_D = [400, 580, 760, 940]

const trees = [-13, -8, -17, -11, -7, -16, -10].map((x, i) => ({
  x,
  z: -784 - i * 22,
  r: 0.85,
}))
export function sunridge(sprint = false) {
  const level = {
    name: sprint ? 'Slalom sprint' : 'Sunridge',
    length: sprint ? 400 : COURSE_LENGTH,
    gates: GATES_DATA,
    trees: sprint ? [] : trees,
    rollers: sprint ? [] : ROLLER_CRESTS_D,
    splits: sprint ? [140, 260] : SECTORS_D,
    getTerrainHeight,
    getTerrainNormal,
    getSurfaceType,
    getZoneName,
    WORLD_HALF_WIDTH,
    canLaunch: (d) => d > 585 && d < 755,
  }
  level.art = sunridgeArt(level)
  return level
}
