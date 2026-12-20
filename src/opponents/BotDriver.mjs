// A scripted, human-like skier. It presses the same five keys a player does
// and runs on the unmodified Powder Surf physics, so on screen it moves like
// a person: it taps keys at a human rate, reacts late, wanders off its line,
// tucks on straights, sometimes panics and brakes, and sometimes blows a gate.
import { buildRacingLine } from './RacingLine.mjs'
import { seededRandom, gaussianFrom } from './Random.mjs'

const IDLE_KEYS = Object.freeze({ left: false, right: false, tuck: false, brake: false, hop: false })

export class BotDriver {
  constructor(course, persona) {
    this.course = course
    this.persona = persona
    this.line = buildRacingLine(course, persona.line)
    this.reset()
  }

  reset() {
    this.rand = seededRandom(this.persona.seed ^ 0x5bd1e995)
    this.held = IDLE_KEYS
    this.queue = []
    this.wait = 0
    this.drift = 0
    this.planGate = -1
    this.plan = null
    this.frozen = 0
    this.hopped = -1
    this.mistakes = 0
  }

  // Called once per 60 Hz tick with the live Run. Returns the keys to press.
  keys(run) {
    if (--this.wait <= 0) {
      this.held = this.decide(run)
      const jitter = this.rand() < 0.35 ? (this.rand() < 0.5 ? -1 : 1) : 0
      this.wait = Math.max(1, this.persona.interval + jitter)
    }
    this.queue.push(this.held)
    const out = this.queue.length > this.persona.delay ? this.queue.shift() : IDLE_KEYS
    // A hop is a tap, not a hold.
    if (out.hop) {
      if (this.hopped === run.frames - 1 || !run.player.grounded) return { ...out, hop: false }
      this.hopped = run.frames
    }
    return out
  }

  // Roll the dice as each gate comes into view: most approaches are clean.
  planFor(gateIndex) {
    const P = this.persona
    if (this.rand() >= P.mistakeRate) return null
    this.mistakes++
    const margin = P.line.margin
    // blown: misreads the gate entirely; mostly a beginner's mistake
    if (this.rand() < 0.25 * (1 - P.skill)) return { kind: 'blown', shift: margin + 2 + this.rand() * 2.5 }
    const r = this.rand()
    // late: turns in too late and drifts across the flag line
    if (r < 0.35) return { kind: 'late', look: 2 + this.rand() * 4, shift: margin * (0.5 + this.rand() * 0.6) }
    // tight: shaves the flag, sometimes straddles it
    if (r < 0.65) return { kind: 'tight', shift: margin + this.rand() * 1.8 }
    // wide: plays it safe and loses time
    if (r < 0.85) return { kind: 'wide', shift: -(1.5 + this.rand() * 3) }
    // freeze: hesitates with no steering for a moment
    return { kind: 'freeze', ticks: Math.round(14 + this.rand() * 22), gate: gateIndex }
  }

  decide(run) {
    const P = this.persona,
      c = this.course,
      p = run.player
    const d = -p.z
    // The aim point drifts slowly, like a skier who is never quite on the line.
    this.drift += -this.drift * 0.06 + gaussianFrom(this.rand) * P.wobble * 0.22
    let look = P.look + p.speed * 0.04
    let offset = 0
    const gate = c.gates[run.next]
    const gateAhead = gate ? -gate.z - d : Infinity
    if (gate && gateAhead < 45 && this.planGate !== run.next) {
      this.planGate = run.next
      this.plan = this.planFor(run.next)
    }
    if (this.plan && gate && gateAhead < 45) {
      const side = gate.side === 'LEFT' ? -1 : 1
      if (this.plan.kind === 'late') look -= this.plan.look
      if (this.plan.shift) offset = -side * this.plan.shift
      if (this.plan.kind === 'freeze' && gateAhead < 26) {
        this.frozen = this.plan.ticks
        this.plan = null
      }
    }
    look = Math.max(3.5, look)
    const targetX = this.line.at(d + look) + this.drift + offset
    const desired = Math.max(-1.15, Math.min(1.15, Math.atan2(targetX - p.x, look)))
    const err = desired - p.heading

    let steer = 0
    if (this.frozen > 0) this.frozen -= P.interval
    else if (err > P.deadband) steer = 1
    else if (err < -P.deadband) steer = -1

    // Tuck when the line ahead is nearly straight; pumpers also tuck the rollers.
    const horizon = Math.max(8, p.speed * P.tuckHorizon)
    const demand = this.line.demand(d + 2, d + horizon)
    const onRollers = c.rollers.some((r) => d > r - 30 && d < r + 8)
    let tuck = demand < P.tuckTolerance && Math.abs(err) < 0.3
    if (onRollers && P.pumps) tuck = true
    let hop = false
    if (onRollers && P.hops && !P.pumps) {
      tuck = false
      hop = c.rollers.some((r) => Math.abs(d - r) < 2.5) && this.rand() < 0.5
    }
    // Nervous riders scrub speed before turns; anyone brakes when badly off line.
    const nervous = p.speed > P.comfort && demand > 0.12
    const panic = gateAhead < 18 && Math.abs(err) > 0.75 && P.skill < 0.7
    const brake = (nervous && this.rand() < 0.6) || panic
    if (brake) tuck = false
    return { left: steer < 0, right: steer > 0, tuck, brake, hop }
  }
}
