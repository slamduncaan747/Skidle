// Scripted skiers for tests and for exercising the pipeline before real
// players exist. Bots drive the same Run as the game, so their recorded
// inputs replay exactly like a player's. Never publish bot runs as players.
//
// The steering follows tests/bot.mjs (the game's own track bot): pick a route
// through the main lane and any branch lanes, pin it through one ring of each
// gate, step around trees, and steer toward a point ahead. Skill adds the
// human part: aim error at gates, a wandering hand, late tucks, nervous brakes,
// the nerve to take shortcuts and go for bonus gates, and stiff legs in moguls.
import { Run } from '../../src/race/Run.mjs'
import { seededRandom } from '../../src/daily/Daily.mjs'

export const PERFECT = Object.freeze({
  daring: 0, // chance of taking each branch lane
  greed: 0, // chance of going for each bonus gate
  stiff: 0, // chance per mogul tick of tucking anyway
  bias: 0, // metres right of the lane centre when cruising
  aimError: 0, // metres of aim error at each gate, either way
  look: 7,
  lookGain: 0.2,
  deadband: 0.03,
  tuckTol: 0.1,
  wobble: 0,
  hesitate: 0,
  brakeChance: 0,
})

// Draw a plausible human skill profile. `level` 0 (beginner) .. 1 (expert).
export function randomSkill(rand, level = rand()) {
  const sloppy = 1 - level
  return {
    daring: Math.min(0.9, 0.1 + level * 0.55 + rand() * 0.3),
    greed: Math.min(0.9, level * 0.7 + rand() * 0.2),
    stiff: sloppy * 0.6 * rand(),
    bias: (rand() - 0.5) * 5,
    aimError: 0.3 + sloppy * (1 + rand() * 4),
    look: 5 + rand() * 4,
    lookGain: 0.14 + rand() * 0.1,
    deadband: 0.02 + sloppy * 0.05 * rand(),
    tuckTol: 0.03 + level * 0.09,
    wobble: sloppy * (0.4 + rand() * 1.8),
    hesitate: sloppy * 0.25 * rand(),
    brakeChance: sloppy * 0.004 * rand(),
  }
}

// Lateral target by downhill distance for one route through the track.
export function routeLine(level, { take = [], bonus = [], bias = 0, aimError = 0, rand = Math.random } = {}) {
  const chosen = level.lanes.filter((l) => l.id === 'main' || take.includes(l.id))
  const laneFor = (d) => {
    let pick = chosen[0]
    for (const l of chosen) if (l.id !== 'main' && d >= l.from && d <= l.to) pick = l
    return pick
  }
  const cruise = (d) => {
    const l = laneFor(d),
      room = Math.max(0, level.halfAt(l, d) - 2)
    return level.laneX(l, d) + Math.max(-room, Math.min(room, bias))
  }
  const knots = []
  for (let d = -20; d <= level.length + 60; d += 6) knots.push([d, cruise(d)])
  const pins = []
  for (const g of level.gates) {
    const d = -g.z
    const l = laneFor(d),
      c = level.laneX(l, d)
    const ring =
      g.rings.find((r) => r.lane === l.id) ??
      g.rings.reduce((a, b) => (Math.abs(a.x - c) < Math.abs(b.x - c) ? a : b))
    pins.push([d, ring.x + (rand() * 2 - 1) * aimError, 9])
  }
  for (const b of bonus) {
    if (b.lane !== laneFor(b.d).id) continue
    const x = b.x + (rand() * 2 - 1) * aimError * 0.6
    // Air gates sit past a kicker: line up with it from well before the lip.
    if (b.air) for (const k of [-30, -18, -8]) pins.push([b.d + k, x, 5])
    pins.push([b.d, x, 5])
  }
  for (const t of level.trees) {
    const d = -t.z,
      l = laneFor(d)
    if (level.laneAt(t.x, d).lane !== l) continue
    const c = level.laneX(l, d),
      half = level.halfAt(l, d)
    const side = t.x > c ? -1 : 1
    let x = t.x + side * 2.6
    if (Math.abs(x - c) > half - 0.8) x = t.x - side * 2.6
    for (const k of [-5, 0, 3]) pins.push([d + k, x, 4])
  }
  const all = knots
    .filter(([d]) => !pins.some(([p, , w]) => Math.abs(p - d) < w))
    .concat(pins.map(([d, x]) => [d, x]))
  all.sort((a, b) => a[0] - b[0])
  return (d) => {
    let i = 1
    while (i < all.length - 1 && all[i][0] < d) i++
    const [d0, x0] = all[i - 1],
      [d1, x1] = all[i]
    const t = Math.max(0, Math.min(1, (d - d0) / (d1 - d0 || 1)))
    return x0 + (x1 - x0) * t
  }
}

// Ski one run. Returns the finished Run, including its recorded inputs.
export function skiBot(course, skill = PERFECT, seed = 1, maxTicks = 60 * 240) {
  const rand = seededRandom(seed)
  const take = course.lanes.slice(1).filter(() => rand() < skill.daring).map((l) => l.id)
  const bonus = (course.bonus || []).filter(() => rand() < skill.greed)
  const line = routeLine(course, { take, bonus, bias: skill.bias, aimError: skill.aimError, rand })
  const run = new Run(course)
  let noise = 0,
    held = null,
    holdFor = 0,
    braking = 0
  for (let i = 0; i < maxTicks && !run.done; i++) {
    const p = run.player,
      d = -p.z
    // Slowly varying aim error, like a wandering hand.
    noise += (-noise * 0.02 + (rand() - 0.5) * 0.35) * skill.wobble
    if (holdFor > 0) {
      holdFor--
      run.advance({ ...held, hop: false })
      continue
    }
    const look = skill.look + p.speed * skill.lookGain
    const err = Math.atan2(line(d + look) + noise - p.x, look) - p.heading
    if (braking > 0) braking--
    else if (rand() < skill.brakeChance) braking = 20 + Math.floor(rand() * 40)
    // Moguls punish a tuck; air bonus gates need the tuck released to pop.
    const bumps = course.inMoguls?.(p.x, d) && rand() >= skill.stiff
    const air = bonus.some((b) => b.air && b.d - d > 0 && b.d - d < 30)
    const keys = {
      left: err < -skill.deadband,
      right: err > skill.deadband,
      tuck: braking === 0 && Math.abs(err) < skill.tuckTol && !bumps && !air,
      brake: braking > 0,
      hop: false,
    }
    run.advance(keys)
    if (rand() < skill.hesitate * 0.05) {
      held = keys
      holdFor = 4 + Math.floor(rand() * 10)
    }
  }
  return run
}
