// What an RL skier sees, and which buttons it can press.
//
// This file is the single source of truth for both sides of the pipeline:
// the Python gym gets observations from here (through rl/bridge.mjs) and the
// browser computes them here again when a trained policy races. Change a
// feature and you must retrain, so bump OBS_VERSION when you do; exported
// policies record the version they were trained on.
//
// v2 reads every level shape in the game: Sunridge-style flags, Comet Pass
// arches and boost pads, and the daily tracks' curving lanes, ring gates,
// branch lanes, trees, kickers, side hits, cliff drops, bonus gates and mogul
// fields. It also sees the edge state the physics uses to link turns
// (pressure, carve energy, how long the skis have been flat).
import { gateWindow } from './RacingLine.mjs'

export const OBS_VERSION = 2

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
// Where the skier's lane goes next, metres downhill.
export const LANE_AHEAD = [10, 25, 45]
const OBS_GATES_SEEN = 3
const OBS_MAX_HEADING = (70 * Math.PI) / 180
const OBS_MAX_SLIP = (35 * Math.PI) / 180
const OBS_RELEASE = 10 / 60 // longest flat-ski gap that still links a turn (Edges.mjs)

export const OBS_NAMES = [
  'speed', 'heading', 'slip', 'grounded', 'vertical_speed', 'tucking', 'braking',
  'edge_pressure', 'carve_energy', 'edge_dir', 'flat_time', 'skidding',
  'lane_offset', 'lane_half', 'to_finish', 'slope_near', 'slope_far', 'next_crest', 'on_ice', 'in_powder',
  ...LANE_AHEAD.map((a) => `lane_dx_${a}`),
  'branch_ahead', 'branch_dx', 'branch_gap',
  ...Array.from({ length: OBS_GATES_SEEN }, (_, k) =>
    ['present', 'ahead', 'dx', 'width', 'side', 'clearance'].map((f) => `gate${k}_${f}`),
  ).flat(),
  'jump_ahead', 'jump_gap', 'jump_dx', 'jump_width', 'jump_drop',
  'bonus_ahead', 'bonus_dx', 'bonus_width', 'bonus_air',
  'moguls_here', 'moguls_ahead', 'launch_zone',
  'pad_ahead', 'pad_dx',
  ...LOOK_AHEAD.flatMap((a) => LOOK_SIDE.flatMap((s) => [`ice_${a}_${s}`, `rough_${a}_${s}`])),
]
export const OBS_SIZE = OBS_NAMES.length

const obsClip = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

// The lane under the skier: its centre line and half width. Courses without
// lanes have one corridor around their centre (or x = 0) up to the powder.
function laneHere(c, x, d) {
  if (c.laneAt) {
    const lane = c.laneAt(x, d).lane
    return { lane, centre: (at) => c.laneX(lane, at), half: c.halfAt(lane, d) }
  }
  return { lane: null, centre: (at) => c.center?.(at) ?? 0, half: c.pads ? 14 : 22 }
}

// Powder, out-of-lane snow or a tree trunk: anything that slows you down.
function roughAt(c, x, d) {
  if (c.getSurfaceType(x, -d) === 'POWDER') return true
  for (const t of c.trees) if (Math.abs(-t.z - d) < t.r + 1 && Math.abs(t.x - x) < t.r + 1) return true
  return false
}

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
  out[i++] = p.pressure ?? 0
  out[i++] = p.carveEnergy ?? 0
  out[i++] = p.edgeDir ?? 0
  out[i++] = obsClip((p.neutral ?? 0) / OBS_RELEASE, 0, 2)
  out[i++] = p.skid > 0 ? 1 : 0

  const here = laneHere(c, p.x, d)
  out[i++] = obsClip((p.x - here.centre(d)) / here.half, -2.5, 2.5)
  out[i++] = obsClip(here.half / 12, 0, 2)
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
  const surface = c.getSurfaceType(p.x, p.z)
  out[i++] = surface === 'ICE' ? 1 : 0
  out[i++] = surface === 'POWDER' ? 1 : 0
  for (const a of LANE_AHEAD) out[i++] = obsClip((here.centre(d + a) - p.x) / 15, -2.5, 2.5)

  // The next branch lane that forks off ahead: how far, which way, and
  // whether it holds a gap jump.
  let branch = null
  if (c.lanes)
    for (const l of c.lanes)
      if (l.id !== 'main' && l.from > d - 5 && (!branch || l.from < branch.from)) branch = l
  if (branch) {
    const at = branch.from + 25
    out[i++] = obsClip((branch.from - d) / 100, -0.05, 1.5)
    out[i++] = obsClip((c.laneX(branch, at) - c.center(at)) / 15, -2.5, 2.5)
    out[i++] = c.jumps.some((j) => j.lane === branch.id && j.gap) ? 1 : 0
  } else {
    out[i++] = 1.5
    out[i++] = 0
    out[i++] = 0
  }

  // Gates: the window to cross. Rings and arches are two-sided (width > 0),
  // flags one-sided (side says which way). Clearance > 0 means a clean line.
  for (let k = 0; k < OBS_GATES_SEEN; k++) {
    const g = c.gates[run.next + k]
    if (!g) {
      out[i++] = 0
      out[i++] = 1.5
      out[i++] = 0
      out[i++] = 0
      out[i++] = 0
      out[i++] = 0
      continue
    }
    const w = gateWindow(c, g, p.x)
    const flag = w.kind === 'flag'
    const clearance = flag ? w.side * (p.x - w.x) + 0.8 : Math.min(p.x - w.lo, w.hi - p.x)
    out[i++] = 1
    out[i++] = obsClip((-g.z - d) / 60, -0.1, 1.5)
    out[i++] = obsClip((w.x - p.x) / 15, -2, 2)
    out[i++] = flag ? 0 : obsClip((w.hi - w.lo) / 10, 0, 1)
    out[i++] = flag ? w.side : 0
    out[i++] = obsClip(clearance / 10, -2, 2)
  }

  // The next jump: kickers launch you, gaps need speed to clear, side hits
  // are narrow, drops are cliffs.
  let jump = null
  for (const j of c.jumps ?? []) {
    const at = j.d ?? j
    if (at > d - 2 && (!jump || at < (jump.d ?? jump))) jump = j
  }
  if (jump) {
    const at = jump.d ?? jump
    out[i++] = obsClip((at - d) / 100, -0.02, 1.5)
    out[i++] = jump.gap ? 1 : 0
    out[i++] = obsClip(((jump.x ?? here.centre(at)) - p.x) / 15, -2.5, 2.5)
    out[i++] = obsClip((jump.width ?? jump.half ?? 12) / 12, 0, 1.5)
    out[i++] = jump.kind === 'drop' ? 1 : 0
  } else {
    out[i++] = 1.5
    out[i++] = 0
    out[i++] = 0
    out[i++] = 0
    out[i++] = 0
  }

  // The next bonus gate not yet passed: a second off the clock, air ones
  // only while airborne.
  let bonus = null
  for (const b of c.bonus ?? []) if (b.d > d - 1 && !run.hit.has(b) && (!bonus || b.d < bonus.d)) bonus = b
  out[i++] = bonus ? obsClip((bonus.d - d) / 60, -0.02, 1.5) : 1.5
  out[i++] = bonus ? obsClip((bonus.x - p.x) / 15, -2, 2) : 0
  out[i++] = bonus ? obsClip(bonus.r / 5, 0, 1) : 0
  out[i++] = bonus?.air ? 1 : 0

  // Moguls: a tuck there costs speed, standing up can pop you into the air.
  out[i++] = c.inMoguls?.(p.x, d) ? 1 : 0
  let moguls = 1.5
  for (let a = 5; a <= 60; a += 5)
    if (c.inMoguls?.(here.centre(d + a), d + a)) {
      moguls = a / 60
      break
    }
  out[i++] = moguls
  out[i++] = c.canLaunch?.(d) ? 1 : 0

  // Boost pads (Comet Pass).
  let pad = null
  for (const q of c.pads ?? [])
    if (q.d > d - 2 && (!pad || q.d < pad.d || (q.d === pad.d && Math.abs(q.x - p.x) < Math.abs(pad.x - p.x)))) pad = q
  out[i++] = pad ? obsClip((pad.d - d) / 60, -0.05, 1.5) : 1.5
  out[i++] = pad ? obsClip((pad.x - p.x) / 15, -2, 2) : 0

  for (const ahead of LOOK_AHEAD)
    for (const across of LOOK_SIDE) {
      const x = p.x + across,
        dd = d + ahead
      out[i++] = c.getSurfaceType(x, -dd) === 'ICE' ? 1 : 0
      out[i++] = roughAt(c, x, dd) ? 1 : 0
    }
  return out
}
