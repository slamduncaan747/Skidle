import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, tick } from '../src/race/Run.mjs'
import { sunridge } from '../src/levels/Sunridge.mjs'
import { FollowCamera } from '../src/view/FollowCamera.mjs'

function runAtSpeed() {
  const r = new Run(sunridge())
  r.player.speed = 25
  return r
}
function hold(r, keys, frames) {
  for (let i = 0; i < frames; i++) r.advance(keys)
}
test('release then switch retains speed while pushing across turns sooner', () => {
  const clean = runAtSpeed(),
    push = runAtSpeed()
  for (const r of [clean, push]) {
    hold(r, { left: true }, 15)
    assert.equal(r.player.technique, 'Loaded')
  }
  hold(clean, {}, 6)
  hold(push, { right: true }, 6)
  assert.equal(push.player.technique, 'Skid')
  assert.equal(clean.player.technique, 'Switch')
  for (const r of [clean, push]) hold(r, { right: true }, 15)
  assert.equal(clean.links, 1)
  assert.equal(push.links, 0)
  // Reversal still costs speed even without the former additive boost.
  assert.ok(clean.player.speed > push.player.speed + 1)
  assert.ok(clean.player.speed < 26)
  assert.ok(push.player.heading > clean.player.heading + 0.25)
})
test('tiny corrections, late switches and steering at the stop cannot earn links', () => {
  for (const [turn, rest] of [
    [3, 6],
    [15, 21],
    [60, 5],
  ]) {
    const r = runAtSpeed()
    hold(r, { left: true }, turn)
    hold(r, {}, rest)
    hold(r, { right: true }, 12)
    assert.equal(r.links, 0)
  }
})
test('brake pivots the skis faster at a speed cost', () => {
  const carve = runAtSpeed(),
    pivot = runAtSpeed()
  hold(carve, { right: true }, 14)
  hold(pivot, { right: true, brake: true }, 14)
  assert.ok(pivot.player.heading > carve.player.heading)
  assert.ok(pivot.player.speed < carve.player.speed)
  assert.equal(pivot.player.technique, 'Pivot')
})
test('camera location does not depend on heading, slip or velocity angle', () => {
  const course = sunridge(),
    a = new FollowCamera(course),
    b = new FollowCamera(course)
  const r = runAtSpeed()
  a.reset(r.player)
  b.reset(r.player)
  for (let i = 0; i < 180; i++) {
    r.advance({ left: i % 40 < 20, right: i % 40 >= 20 })
    a.advance(r.player, tick)
    b.advance({ ...r.player, heading: 0, velAngle: 0, edgeLean: 0 }, tick)
    for (const k of ['cameraX', 'cameraY', 'cameraZ'])
      assert.equal(a.sample(0.5)[k], b.sample(0.5)[k])
  }
})
test('30, 60, 90, 120 and 144 Hz sample the same continuous follow path', () => {
  function trace(hz) {
    const r = runAtSpeed(),
      f = new FollowCamera(r.course)
    f.reset(r.player)
    let last = 0
    const samples = []
    for (let i = 1; i <= hz * 2; i++) {
      const time = (i * 60) / hz
      while (r.frames < Math.floor(time)) {
        r.advance({ left: r.frames % 40 < 20, right: r.frames % 40 >= 20 })
        f.advance(r.player, tick)
      }
      const p = f.sample(time % 1)
      if (time > 1) assert.ok(p.z < last)
      assert.ok(Math.abs(p.x - p.cameraX) <= 1.25)
      last = p.z
      if (i % (hz / 6) === 0) samples.push([p.cameraX, p.cameraY, p.cameraZ])
    }
    return samples
  }
  const reference = trace(60)
  for (const hz of [30, 90, 120, 144]) assert.deepEqual(trace(hz), reference)
})

test('only 3–10 neutral ticks qualify for a link', () => {
  for (let gap = 0; gap <= 20; gap++) {
    const r = runAtSpeed()
    hold(r, { left: true }, 15)
    hold(r, {}, gap)
    hold(r, { right: true }, 6)
    assert.equal(r.links, Number(gap >= 3 && gap <= 10), 'gap ' + gap)
  }
})

test('links refund lost speed up to 0.36 m/s and cannot boost an accelerating skier', () => {
  for (const initial of [17, 34]) {
    const r = runAtSpeed()
    r.player.speed = initial
    hold(r, { left: true }, 15)
    hold(r, {}, 6)
    hold(r, { right: true }, 4)
    const reference = runAtSpeed()
    Object.assign(reference.player, r.player, { transfer: 0 })
    reference.advance({ right: true })
    r.advance({ right: true })
    assert.equal(r.links, 1)
    const recovered = r.player.speed - reference.player.speed
    assert.ok(recovered >= 0 && recovered <= 0.360001)
    if (initial === 17) assert.equal(recovered, 0)
    else {
      assert.ok(recovered > 0)
      assert.ok(r.player.speed <= initial)
    }
  }
})
