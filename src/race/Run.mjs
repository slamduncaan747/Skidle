import { createSkier, stepSkier } from '../player/SkiController.mjs'
import { inputMask, recordInput } from './Inputs.mjs'

export const tick = 1 / 60
export class Run {
  constructor(course, best) {
    this.course = course
    this.links = 0
    this.boosts = 0
    this.best = best
    this.player = createSkier(course)
    this.frames =
      this.passed =
      this.next =
      this.penalty =
      this.peak =
      this.pumps =
        0
    this.splits = []
    this.ghost = []
    this.hit = new Set()
    this.lanes = new Set()
    this.jumps = this.short = this.bonus = this.crashes = this.scrapes = 0
    // Run-length [mask, count] pairs of every tick's keys, for replays.
    this.input = []
    // One entry per gate reached: true when cleared, false when missed.
    this.gateLog = []
    this.sample()
  }
  get time() {
    return this.frames * tick
  }
  get total() {
    return this.time + this.penalty - this.bonus
  }
  sample() {
    const { x, y, z, heading, crouch, edgeLean } = this.player
    this.ghost.push([x, y, z, heading, crouch, edgeLean])
  }
  replay(alpha = 1) {
    const frame = Math.max(0, this.frames - 1 + alpha)
    const i = Math.floor(frame / 3),
      a = this.best?.ghost[i],
      b = this.best?.ghost[i + 1]
    if (!a || !b) return
    const [x, y, z, heading, crouch, edgeLean] = a.map(
      (v, j) => v + ((b[j] - v) * (frame % 3)) / 3,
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
    if (events.rebound) {
      this.links++
      this.linkFrame = this.frames + 1
    }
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
        events.message = 'Pump +6 MPH'
      }
    }
    for (const t of c.trees) {
      if (!this.hit.has(t) && Math.hypot(p.x - t.x, p.z - t.z) < t.r + 0.55) {
        this.hit.add(t)
        p.x = t.x + Math.sign(p.x - t.x || 1) * (t.r + 0.55)
        p.speed = Math.max(3.5, p.speed * (t.kind === 'rock' ? 0.35 : 0.65))
        this.crashes++
        events.message = t.kind === 'rock' ? 'Rock strike' : 'Tree graze'
        events.graze = true
      }
    }
    // Over the edge of an exposed ridge: fished back onto the lane, +2 s.
    if (c.fallAt && p.grounded && c.fallAt(p.x, d)) {
      const l = c.laneAt(p.x, d).lane
      Object.assign(p, { x: c.laneX(l, d), heading: 0, velAngle: 0, speed: 8, vy: 0 })
      p.y = c.getTerrainHeight(p.x, p.z)
      this.falls = (this.falls || 0) + 1
      this.penalty += 2
      events.message = 'Over the edge  +2 s'
      events.graze = true
    }
    if (c.pads) {
      for (const pad of c.pads) {
        if (
          !this.hit.has(pad) &&
          Math.abs(d - pad.d) < 3.5 &&
          Math.abs(p.x - pad.x) <= 3.4 &&
          p.grounded
        ) {
          this.hit.add(pad)
          this.boosts++
          p.speed = Math.min(43, p.speed + 7)
          events.boost = true
          events.message = 'Groomed lane'
        }
      }
      for (const lip of c.jumps) {
        const at = lip.d ?? lip
        if (
          -oldZ < at &&
          d >= at &&
          p.grounded &&
          (lip.half == null || Math.abs(p.x - lip.x) <= lip.half) &&
          !c.onBridge?.(lip, p.x, at)
        ) {
          p.grounded = false
          p.vy = (lip.pop ?? 2.5) + p.speed * 0.05
          this.jumps++
          events.message = lip.gap ? 'Send it!' : 'Liftoff!'
        }
      }
      // The centre spire splits the lane. Brush past it on the nearer side.
      if (!c.lanes && d > 890 && d < 957) {
        const width = Math.min(4, (d - 890) * 0.32, (957 - d) * 0.32)
        if (Math.abs(p.x) < width) {
          const side = Math.sign(p.x || p.heading || 1)
          p.x = side * width
          p.heading = side * 0.24
          if (!this.hit.has('spire')) {
            this.hit.add('spire')
            p.speed *= 0.65
            events.message = 'Spire graze'
            events.graze = true
          }
        }
      }
    }
    for (const b of c.bonus || []) {
      if (this.hit.has(b) || -oldZ >= b.d || d < b.d) continue
      this.hit.add(b)
      const x = oldX + ((p.x - oldX) * (b.d + oldZ)) / (d + oldZ)
      if (Math.abs(x - b.x) <= b.r && (!b.air || !p.grounded)) {
        this.bonus++
        events.message = b.air ? 'Air bonus  −1 s' : 'Bonus  −1 s'
        events.boost = true
      }
    }
    // Running off the piste into the rough scrubs speed. Count each excursion.
    if (p.scraping && !this.scraping) {
      this.scrapes++
      events.message ||= p.walled ? 'Wall scrape' : 'In the rough'
    }
    this.scraping = p.scraping
    if (c.laneAt && p.grounded) {
      const here = c.laneAt(p.x, d).lane
      const offMain = Math.abs(p.x - c.center(d)) > c.halfAt(c.lanes[0], d)
      if (offMain && here.id !== 'main' && !this.lanes.has(here.id)) {
        this.lanes.add(here.id)
        if (here.secret) this.secrets = (this.secrets || 0) + 1
        events.message = (here.secret ? 'Secret line  ·  ' : '') + here.name + '!'
      }
      // Bumps punish a stiff tuck.
      if (p.tucking && c.inMoguls(p.x, d)) {
        p.speed = Math.max(8, p.speed - 7 * tick)
        if (!this.hit.has('moguls' + Math.floor(d / 60))) {
          this.hit.add('moguls' + Math.floor(d / 60))
          events.message = 'Too stiff for the bumps'
        }
      }
      // A gap jump that comes up short drops the rider into deep snow.
      const inPit = c.inGap ? c.inGap(p.x, d) : this.jumps && p.surface === 'POWDER' && c.jumps.some((j) => j.gap && d > j.d && d < j.d + j.gap)
      if (!this.landed && inPit) {
        this.landed = true
        this.short++
        events.message = 'Came up short'
        events.graze = true
      }
      if (this.landed && !c.jumps.some((j) => j.gap && d > j.d && d < j.d + j.gap + 4)) this.landed = false
    }
    this.frames++
    this.peak = Math.max(this.peak, p.speed * 2.236936)
    if (this.frames % 3 === 0) this.sample()
    const gate = c.gates[this.next]
    if (gate && p.z <= gate.z) {
      const x = oldX + ((p.x - oldX) * (oldZ - gate.z)) / (oldZ - p.z)
      this.next++
      if (
        gate.rings
          ? gate.rings.some((g) => Math.abs(x - g.x) <= g.r)
          : c.pads
          ? Math.abs(x - gate.x) <= 4.5 || Math.abs(x - gate.alternate) <= 4.5
          : gate.side === 'LEFT'
            ? x <= gate.x + 0.8
            : x >= gate.x - 0.8
      ) {
        this.passed++
        this.gateLog.push(true)
        events.message = c.pads ? 'Arch cleared' : 'Clean gate'
      } else {
        this.gateLog.push(false)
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
