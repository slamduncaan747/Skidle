// What an RL skier sees, and which buttons it can press.
//
// This file is the single source of truth for both sides of the pipeline:
// the Python gym gets observations from here (through rl/bridge.mjs) and the
// browser computes them here again when a trained policy races. Change a
// feature and you must retrain, so bump OBS_VERSION when you do; exported
// policies record the version they were trained on.
import { isRoughSnow } from './RacingLine.mjs'

export const OBS_VERSION = 1

// Nine actions: steer {left, none, right} x stance {glide, tuck, brake}.
// Hop is left out: it rarely helps the clock and makes learning noisier.
const SKI_STANCES = ['glide', 'tuck', 'brake']
export const SKI_ACTIONS = SKI_STANCES.flatMap((stance) =>
  [-1, 0, 1].map((steer) => ({ steer, stance, name: (steer < 0 ? 'left' : steer > 0 ? 'right' : 'straight') + '+' + stance })),
)

export function actionKeys(index) {
  const a = SKI_ACTIONS[index]
  return { left: a.steer < 0, right: a.steer > 0, tuck: a.stance === 'tuck', brake: a.stance === 'brake', hop: false }
}

// A downhill-aligned grid of snow samples around the skier.
export const LOOK_AHEAD = [4, 10, 18, 30] // metres downhill
export const LOOK_SIDE = [-8, -4, 0, 4, 8] // metres across
const OBS_GATES_SEEN = 3
const OBS_MAX_HEADING = (70 * Math.PI) / 180
const OBS_MAX_SLIP = (35 * Math.PI) / 180

export const OBS_NAMES = [
  'speed', 'heading', 'slip', 'grounded', 'vertical_speed', 'tucking', 'braking',
  'carve_energy', 'carve_dir', 'lateral_x', 'to_finish', 'slope_near', 'slope_far',
  'next_crest', 'on_ice', 'in_powder',
  ...Array.from({ length: OBS_GATES_SEEN }, (_, k) =>
    ['present', 'ahead', 'dx', 'side', 'clearance'].map((f) => `gate${k}_${f}`),
  ).flat(),
  ...LOOK_AHEAD.flatMap((a) => LOOK_SIDE.flatMap((s) => [`ice_${a}_${s}`, `rough_${a}_${s}`])),
]
export const OBS_SIZE = OBS_NAMES.length

const obsClip = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

// Fill `out` with the observation for the current state of a Run.
// Values are scaled to roughly [-1, 1] so a small network can use them raw.
export function encodeObservation(run, out = new Float32Array(OBS_SIZE)) {
  const p = run.player,
    c = run.course
  const d = -p.z,
    h = c.getTerrainHeight
  let i = 0
  out[i++] = p.speed / 40
  out[i++] = p.heading / OBS_MAX_HEADING
  out[i++] = p.slip / OBS_MAX_SLIP
  out[i++] = p.grounded ? 1 : 0
  out[i++] = obsClip(p.vy / 5, -2, 2)
  out[i++] = p.tucking ? 1 : 0
  out[i++] = p.braking ? 1 : 0
  out[i++] = p.carveEnergy
  out[i++] = p.lastCarveDir
  out[i++] = obsClip(p.x / 22, -2.5, 2.5)
  out[i++] = obsClip((c.length - d) / 200, 0, 1)
  const h0 = h(p.x, -d),
    h1 = h(p.x, -(d + 12)),
    h2 = h(p.x, -(d + 30))
  out[i++] = obsClip((h0 - h1) / 12 / 0.3, -2, 2)
  out[i++] = obsClip((h1 - h2) / 18 / 0.3, -2, 2)
  let crest = 1
  for (const r of c.rollers)
    if (r - d > -5) {
      crest = obsClip((r - d) / 40, -0.2, 1)
      break
    }
  out[i++] = crest
  const here = c.getSurfaceType(p.x, p.z)
  out[i++] = here === 'ICE' ? 1 : 0
  out[i++] = here === 'POWDER' ? 1 : 0
  for (let k = 0; k < OBS_GATES_SEEN; k++) {
    const g = c.gates[run.next + k]
    if (!g) {
      out[i++] = 0
      out[i++] = 1.5
      out[i++] = 0
      out[i++] = 0
      out[i++] = 0
      continue
    }
    const side = g.side === 'LEFT' ? -1 : 1 // pass with x below (-1) or above (+1) the flag
    out[i++] = 1
    out[i++] = obsClip((-g.z - d) / 60, -0.1, 1.5)
    out[i++] = obsClip((g.x - p.x) / 15, -2, 2)
    out[i++] = side
    out[i++] = obsClip((side * (p.x - g.x)) / 10, -2, 2) // > 0 means on the correct side
  }
  for (const ahead of LOOK_AHEAD)
    for (const across of LOOK_SIDE) {
      const x = p.x + across,
        dd = d + ahead
      out[i++] = c.getSurfaceType(x, -dd) === 'ICE' ? 1 : 0
      out[i++] = isRoughSnow(c, x, dd, false, 1) ? 1 : 0
    }
  return out
}
