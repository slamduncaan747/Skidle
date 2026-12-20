// Scripted skiers for tests and for exercising the pipeline before real
// players exist. Bots drive the same Run as the game, so their recorded
// inputs replay exactly like a player's. Never publish bot runs as players.
import { Run } from '../../src/race/Run.mjs'
import { seededRandom } from '../../src/daily/Daily.mjs'

const easeCos = (t) => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t)))) / 2

// Target lateral position by downhill distance: swing outside each gate by
// `margin`, ease between gates, then settle on `cruise` (and `glade` through
// the trees section when given).
function racingLine(course, { margin, cruise, glade }) {
  const points = [{ d: 0, x: 0 }]
  for (const g of course.gates)
    points.push({ d: -g.z, x: g.x + (g.side === 'LEFT' ? -margin : margin) })
  const lastGate = points[points.length - 1].d
  points.push({ d: lastGate + 30, x: cruise })
  if (glade != null && course.trees.length) {
    points.push({ d: 760, x: cruise }, { d: 790, x: glade })
    points.push({ d: 920, x: glade }, { d: 950, x: cruise })
  }
  points.push({ d: course.length + 50, x: cruise })
  return (d) => {
    let i = 1
    while (i < points.length - 1 && points[i].d < d) i++
    const a = points[i - 1],
      b = points[i]
    return a.x + (b.x - a.x) * easeCos((d - a.d) / (b.d - a.d || 1))
  }
}

export const PERFECT = Object.freeze({
  margin: 1.4,
  lead: 8,
  aim: 7,
  deadband: 0.021,
  wobble: 0,
  slalomTuck: false,
  rollerTuck: true,
  hopChance: 0,
  cruise: 0,
  glade: null,
  hesitate: 0,
  brakeChance: 0,
})

// Draw a plausible human skill profile. `level` 0 (beginner) .. 1 (expert).
export function randomSkill(rand, level = rand()) {
  const sloppy = 1 - level
  return {
    margin: 0.4 + rand() * 1.8 + sloppy * 0.6,
    lead: 4 + rand() * 6 + level * 2,
    aim: 6 + rand() * 4,
    deadband: 0.015 + sloppy * 0.05 * rand(),
    wobble: sloppy * (0.6 + rand() * 2.2),
    slalomTuck: rand() < level * 0.5,
    rollerTuck: rand() < 0.35 + level * 0.6,
    hopChance: rand() < 0.15 ? 0.02 : 0,
    cruise: (rand() - 0.5) * 6,
    glade: rand() < 0.25 ? -8 - rand() * 8 : null,
    hesitate: sloppy * 0.25 * rand(),
    brakeChance: sloppy * 0.004 * rand(),
  }
}

// Ski one run. Returns the finished Run, including its recorded inputs.
export function skiBot(course, skill = PERFECT, seed = 1, maxTicks = 60 * 240) {
  const rand = seededRandom(seed)
  const line = racingLine(course, skill)
  const run = new Run(course)
  let noise = 0,
    held = null,
    holdFor = 0,
    braking = 0
  const lastGateD = -course.gates[course.gates.length - 1].z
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
    const target = line(d + skill.lead) + noise
    const err = Math.atan2(target - p.x, skill.aim) - p.heading
    const inSlalom = d > 120 && d < lastGateD + 15
    const onRollers = d > 585 && d < 760
    if (braking > 0) braking--
    else if (rand() < skill.brakeChance) braking = 20 + Math.floor(rand() * 40)
    const keys = {
      left: err < -skill.deadband,
      right: err > skill.deadband,
      tuck: inSlalom ? skill.slalomTuck : onRollers ? skill.rollerTuck : true,
      brake: braking > 0,
      hop: onRollers && rand() < skill.hopChance,
    }
    if (keys.brake) keys.tuck = false
    run.advance(keys)
    if (rand() < skill.hesitate * 0.05) {
      held = keys
      holdFor = 4 + Math.floor(rand() * 10)
    }
  }
  return run
}
