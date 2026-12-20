import { createSkier, stepSkier } from '../player/SkiController.mjs'
import { inputMask, recordInput } from './Inputs.mjs'

export const tick = 1 / 60
export class Run {
  constructor(course, best) {
    this.course = course
    this.best = best
    this.player = createSkier(course)
    this.frames =
      this.passed =
      this.next =
      this.penalty =
      this.peak =
      this.pumps =
      this.grazes =
        0
    this.splits = []
    // Run-length [mask, count] pairs of every tick's keys, for replays.
    this.input = []
    // One entry per gate reached: true when cleared, false when missed.
    this.gateLog = []
    this.ghost = []
    this.hit = new Set()
    this.sample()
  }
  get time() {
    return this.frames * tick
  }
  get total() {
    return this.time + this.penalty
  }
  sample() {
    const { x, y, z, heading, crouch, edgeLean } = this.player
    this.ghost.push([x, y, z, heading, crouch, edgeLean])
  }
  replay() {
    const i = Math.floor(this.frames / 3),
      a = this.best?.ghost[i],
      b = this.best?.ghost[i + 1]
    if (!a || !b) return
    const [x, y, z, heading, crouch, edgeLean] = a.map(
      (v, j) => v + ((b[j] - v) * (this.frames % 3)) / 3,
    )
    return { x, y, z, heading, crouch, edgeLean, grounded: true }
  }
  advance(keys) {
    if (this.done) return {}
    recordInput(this.input, inputMask(keys))
    const p = this.player,
      c = this.course,
      oldX = p.x,
      oldZ = p.z
    const events = stepSkier(p, keys, c, tick)
    const d = -p.z
    if (events.rebound) events.message = 'Carve rebound'
    for (const crest of c.rollers) {
      if (
        !this.hit.has(crest) &&
        Math.abs(d - crest) < 4.5 &&
        p.grounded &&
        p.tucking
      ) {
        this.hit.add(crest)
        this.pumps++
        p.speed = Math.min(43, p.speed + 2.8)
        events.message = 'Pump +2.8 m/s'
      }
    }
    for (const t of c.trees) {
      if (!this.hit.has(t) && Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.55) {
        this.hit.add(t)
        this.grazes++
        p.x = t.x + Math.sign(p.x - t.x || 1) * (t.r + 0.55)
        p.speed = Math.max(3.5, p.speed * 0.65)
        events.message = 'Tree graze'
      }
    }
    this.frames++
    this.peak = Math.max(this.peak, p.speed * 3.6)
    if (this.frames % 3 === 0) this.sample()
    const gate = c.gates[this.next]
    if (gate && p.z <= gate.z) {
      const x = oldX + ((p.x - oldX) * (oldZ - gate.z)) / (oldZ - p.z)
      this.next++
      const clean =
        gate.side === 'LEFT' ? x <= gate.x + 0.8 : x >= gate.x - 0.8
      this.gateLog.push(clean)
      if (clean) {
        this.passed++
        events.message = 'Clean gate'
      } else {
        this.penalty += 2
        events.message = 'Miss +2 s'
      }
    }
    if (d >= c.splits[this.splits.length]) {
      const previous = this.best?.splits[this.splits.length]
      this.splits.push(this.total)
      if (previous) this.delta = this.total - previous
    }
    if (d >= c.length) {
      this.done = true
      this.record = !this.best || this.total < this.best.total
      if (this.record)
        this.best = {
          total: this.total,
          ghost: this.ghost,
          splits: this.splits,
        }
    }
    return events
  }
}
