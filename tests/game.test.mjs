import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createSkier,
  powderSurf,
  stepSkier,
} from '../src/player/SkiController.mjs'
import { sunridge } from '../src/levels/Sunridge.mjs'
import { Run, tick } from '../src/race/Run.mjs'
const mountain = sunridge()
test('Powder Surf values are locked', () => {
  assert.deepEqual(powderSurf, {
    gravity: 25,
    turnRate: 2.55,
    edgeGrip: 0.8,
    iceGrip: 0.5,
    tuckBoost: 1.18,
    carveRebound: 0.36,
  })
  assert.ok(Object.isFrozen(powderSurf))
})
test('turning has a cap and braking overrides tuck', () => {
  const p = createSkier(mountain)
  for (let i = 0; i < 120; i++)
    stepSkier(p, { right: true, tuck: true, brake: true }, mountain, tick)
  assert.equal(p.tucking, false)
  assert.equal(p.heading, (70 * Math.PI) / 180)
  assert.ok(Math.abs(p.slip) <= (35 * Math.PI) / 180)
})
test('hop locks steering until landing', () => {
  const p = createSkier(mountain)
  stepSkier(p, { hop: true }, mountain, tick)
  assert.ok(!p.grounded)
  for (let i = 0; i < 150 && !p.grounded; i++)
    stepSkier(p, { left: true }, mountain, tick)
  assert.equal(p.heading, 0)
  assert.ok(p.grounded)
})
test('ice and powder are sampled from level data', () => {
  assert.equal(mountain.getSurfaceType(0, -500), 'ICE')
  assert.equal(mountain.getSurfaceType(-15, -800), 'POWDER')
  assert.equal(mountain.getSurfaceType(0, -800), 'GROOMED')
})
test('full tuck run counts every miss and pump once and replays in sync', () => {
  const run = new Run(mountain)
  for (let i = 0; i < 5000 && !run.done; i++) run.advance({ tuck: true })
  assert.ok(run.done)
  assert.equal(run.penalty, 16)
  assert.equal(run.pumps, 3)
  assert.equal(run.splits.length, 4)
  const retry = new Run(mountain, run.best)
  for (let i = 0; i < 300; i++) retry.advance({ tuck: true })
  assert.equal(retry.player.z, retry.replay().z)
  assert.equal(retry.penalty, 0)
})
test('a continuous steering line can clear all eight sprint gates', () => {
  const run = new Run(sunridge(true))
  for (let i = 0; i < 4000 && !run.done; i++) {
    const p = run.player,
      d = -p.z
    const target =
      d < 126 || d > 375 ? 0 : -7 * Math.cos(((d + 9 - 165) * Math.PI) / 30)
    const err = Math.atan2(target - p.x, 7) - p.heading
    run.advance({
      left: err < -0.021,
      right: err > 0.021,
      tuck: d < 120 || d > 390,
    })
  }
  assert.ok(run.done)
  assert.equal(run.frames, 1051)
  assert.equal(run.passed, 8)
  assert.equal(run.penalty, 0)
})
