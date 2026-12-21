// A scripted, human-like skier. It presses the same five keys a player does
// and runs on the unmodified game physics, so on screen it moves like a
// person: it taps keys at a human rate, reacts late, wanders off its line,
// tucks on straights, links its turns if it has the technique, sometimes
// panics and brakes, and sometimes blows a gate.
import { buildRacingLine, courseObstacles, pickRoute } from './RacingLine.mjs'
import { seededRandom, gaussianFrom } from './Random.mjs'

const IDLE_KEYS = Object.freeze({ left: false, right: false, tuck: false, brake: false, hop: false })
// Carve energy at which reversing straight into the next turn skids (Edges.mjs).
const LINK_READY = 0.5
// Line slope still ridden standing up through moguls.
const MOGUL_STRAIGHT = 0.1
// Tuck while the line ahead turns less than this times the persona's tuck
// tolerance (radians of direction change over 10 m).
const BEND_TUCK = 1.2
// Obstacle mistakes: a tree or rock this close to the line (metres past its
// edge) is a hazard, and hazards closer together than HAZARD_GAP count once.
const HAZARD_NEAR = 3
const HAZARD_GAP = 20
// Squaring up for a jump: seconds before the lip, and how far past it the
// skis aim (metres).
const LIP_TIME = 0.55
const LIP_AIM = 20

export class BotDriver {
  constructor(course, persona) {
    this.course = course
    this.persona = persona
    this.plan0 = persona.take ?? pickRoute(course, seededRandom(persona.seed ^ 0x2545f491), persona.skill)
    this.line0 = buildRacingLine(course, { ...persona.line, take: this.plan0 })
    this.reset()
  }

  reset() {
    this.take = this.plan0
    this.line = this.line0
    this.rand = seededRandom(this.persona.seed ^ 0x5bd1e995)
    this.held = IDLE_KEYS
    this.queue = []
    this.wait = 0
    this.drift = 0
    this.planGate = -1
    this.hazardD = -Infinity
    this.plan = null
    this.frozen = 0
    this.hopped = -1
    this.mistakes = 0
    this.lastDir = 0 // last direction steered, as queued
    this.flat = 99 // ticks of no steering queued since then
    this.pause = 0
  }

  // Called once per 60 Hz tick with the live Run. Returns the keys to press.
  keys(run) {
    if (--this.wait <= 0) {
      this.pause = 0
      this.held = this.decide(run)
      const jitter = this.rand() < 0.35 ? (this.rand() < 0.5 ? -1 : 1) : 0
      this.wait = this.pause || Math.max(1, this.persona.interval + jitter)
    }
    const dir = this.held.right ? 1 : this.held.left ? -1 : 0
    if (dir) (this.lastDir = dir), (this.flat = 0)
    else this.flat++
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
  // A mistake pushes the aim point towards the side where the gate is lost.
  planFor(gateIndex) {
    const P = this.persona
    if (this.rand() >= P.mistakeRate) return null
    this.mistakes++
    const pass = this.line.passes[gateIndex]
    // Which way is "missed", and how much room there is before it.
    let danger, room
    if (pass.kind === 'flag') {
      danger = -pass.side
      room = Math.abs(pass.x - pass.pole) + 0.8
    } else {
      const prev = this.line.passes[gateIndex - 1]
      const from = prev ? prev.x : this.line.at(Math.max(0, pass.d - 40))
      danger = Math.sign(pass.x - from) || (this.rand() < 0.5 ? -1 : 1)
      room = danger > 0 ? pass.hi - this.line.at(pass.d) : this.line.at(pass.d) - pass.lo
    }
    room = Math.max(0.5, room)
    // blown: misreads the gate entirely; mostly a beginner's mistake
    if (this.rand() < 0.25 * (1 - P.skill)) return { kind: 'blown', danger, shift: room + 1 + this.rand() * 2.5 }
    const r = this.rand()
    // late: turns in too late and drifts across the gate line
    if (r < 0.35) return { kind: 'late', danger, look: 2 + this.rand() * 4, shift: room * (0.5 + this.rand() * 0.6) }
    // tight: shaves the gate, sometimes loses it
    if (r < 0.65) return { kind: 'tight', danger, shift: room * (0.6 + this.rand() * 0.7) }
    // wide: plays it safe and loses time
    if (r < 0.85) return { kind: 'wide', danger, shift: -Math.min(room, 1 + this.rand() * 2.5) }
    // freeze: hesitates with no steering for a moment
    return { kind: 'freeze', ticks: Math.round(14 + this.rand() * 22), gate: gateIndex }
  }

  // Tracks without gates: the same dice for each tree or rock the line passes
  // close to (a cluster within HAZARD_GAP metres counts once). A mistake
  // pushes the aim point towards the obstacle, or away from it ("wide").
  planForObstacle(o) {
    const P = this.persona
    if (this.rand() >= P.mistakeRate) return null
    this.mistakes++
    const lineX = this.line.at(o.d)
    const danger = Math.sign(o.x(o.d) - lineX) || 1
    const room = Math.max(0.5, Math.abs(o.x(o.d) - lineX) - o.half - 0.55)
    if (this.rand() < 0.25 * (1 - P.skill)) return { kind: 'blown', danger, shift: room + 0.6 + this.rand() * 1.5, at: o.d }
    const r = this.rand()
    if (r < 0.35) return { kind: 'late', danger, look: 2 + this.rand() * 4, shift: room * (0.5 + this.rand() * 0.6), at: o.d }
    if (r < 0.65) return { kind: 'tight', danger, shift: room * (0.6 + this.rand() * 0.7), at: o.d }
    if (r < 0.85) return { kind: 'wide', danger, shift: -Math.min(room + 1, 1 + this.rand() * 2.5), at: o.d }
    return { kind: 'freeze', ticks: Math.round(14 + this.rand() * 22), at: o.d }
  }

  // The next tree or rock within 45 m that the line passes close to.
  hazardAhead(d) {
    this.obstacles ??= courseObstacles(this.course).sort((a, b) => a.d - b.d)
    for (const o of this.obstacles) {
      if (o.d <= d) continue
      if (o.d - d > 45) return null
      if (Math.abs(this.line.at(o.d) - o.x(o.d)) < o.half + HAZARD_NEAR) return o
    }
    return null
  }

  // The next jump the skis will go over within `reach` metres, if any.
  lipAhead(d, x, reach) {
    for (const j of this.course.jumps ?? []) {
      if (j.d > d && j.d - d < reach && Math.abs(x - j.x) < (j.width ?? j.half ?? Infinity)) return j
    }
    return null
  }

  // Carried past a branch entrance, or into a branch by mistake: ride on down
  // the lane the skis are in, like a person would, instead of fighting the
  // wall between lanes.
  reroute(run) {
    const c = this.course,
      p = run.player,
      d = -p.z
    const want = this.line.frame.lane(d)
    const outside = Math.abs(p.x - c.laneX(want, d)) - c.halfAt(want, d)
    if (outside < 2.5) return
    const here = c.laneAt(p.x, d).lane
    if (here === want) return
    let take = this.take.filter((id) => id !== want.id)
    if (here.id !== 'main') {
      const overlaps = (id) => {
        const l = c.lanes.find((x) => x.id === id)
        return l.from < here.to && here.from < l.to
      }
      take = [...take.filter((id) => !overlaps(id)), here.id]
    }
    this.take = take
    this.line = buildRacingLine(c, { ...this.persona.line, take })
  }

  decide(run) {
    const P = this.persona,
      c = this.course,
      p = run.player
    if (c.lanes && p.grounded) this.reroute(run)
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
    // No gates: the trees and rocks near the line are where mistakes happen.
    let hazardAhead = Infinity
    if (!c.gates.length) {
      const o = this.hazardAhead(d)
      if (o && o.d - this.hazardD > HAZARD_GAP) {
        this.hazardD = o.d
        this.plan = this.planForObstacle(o)
      }
      if (this.plan && this.plan.at < d) this.plan = null
      if (this.plan) hazardAhead = this.plan.at - d
    }
    const ahead0 = Math.min(gateAhead, hazardAhead)
    if (this.plan && ahead0 < 45) {
      if (this.plan.kind === 'late') look -= this.plan.look
      if (this.plan.shift) offset = this.plan.danger * this.plan.shift
      if (this.plan.kind === 'freeze' && ahead0 < 26) {
        this.frozen = this.plan.ticks
        this.plan = null
      }
    }
    look = Math.max(3.5, look)
    // Aim from where the skis will be once the keys take effect, along the
    // line's own direction there, plus a pull back onto the line. Chasing a
    // point far ahead alone would cut every corner, and corners hold the gates.
    const lead = (p.speed * (P.delay + P.interval * 0.5)) / 60
    const ahead = d + lead
    const turnIn = ahead + look * 0.25 // start the turn a little early
    const slope = (this.line.at(turnIn + 2) - this.line.at(turnIn - 2)) / 4
    const predicted = p.x + Math.sin(p.velAngle) * lead
    const targetX = this.line.at(ahead) + this.drift + offset
    let desired = Math.atan(slope) + Math.atan2(targetX - predicted, look)
    // Square up for a lip: nobody steers in the air, so in the last half
    // second the skis point at the line well past the jump, and hold it.
    const lip = p.grounded && this.lipAhead(d, predicted, Math.max(8, Math.min(20, p.speed * LIP_TIME)))
    if (lip) desired = Math.atan2(this.line.at(lip.d + LIP_AIM) + this.drift - predicted, lip.d + LIP_AIM - ahead)
    desired = Math.max(-1.15, Math.min(1.15, desired))
    const err = desired - p.heading

    let steer = 0
    if (this.frozen > 0) this.frozen -= P.interval
    else if (err > P.deadband) steer = 1
    else if (err < -P.deadband) steer = -1
    // Linking turns: a skier with technique lets the skis run flat for a beat
    // before rolling onto the new edge, and gets the carve's energy back.
    // Without it they throw the skis across and skid.
    const wanted = P.release - this.flat
    if (steer && steer === -this.lastDir && wanted > 0 && P.links && p.grounded && p.carveEnergy >= LINK_READY) {
      this.pause = wanted
      return { ...IDLE_KEYS, tuck: this.held.tuck && !this.held.brake }
    }

    // Tuck when the line ahead is nearly straight; pumpers also tuck the rollers.
    const horizon = Math.max(8, p.speed * P.tuckHorizon)
    const demand = this.line.demand(d + 2, d + horizon)
    const onRollers = c.rollers.some((r) => d > r - 30 && d < r + 20)
    let tuck = this.line.bend(d + 2, d + horizon) < P.tuckTolerance * BEND_TUCK && Math.abs(err) < 0.3
    if (onRollers && P.pumps) tuck = true
    if (this.line.tuckZones.some(([a, b]) => d > a && d < b) && Math.abs(err) < 0.45) tuck = true
    // Riders who know the hill stand up for the moguls, unless a turn is
    // coming: standing up at speed pops them off the bumps, and nobody steers
    // in the air. The rest find out the hard way.
    if (P.bumps && c.inMoguls?.(predicted, ahead + 3))
      tuck = this.line.demand(d, d + p.speed * 1.4) > MOGUL_STRAIGHT && p.speed > 19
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
