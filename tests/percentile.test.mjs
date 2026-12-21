import test from 'node:test'
import assert from 'node:assert/strict'
import { fasterThan, percentLabel, MIN_REAL } from '../src/daily/Percentile.mjs'
import { dailyCourse, DAILY_TIERS } from '../src/daily/Daily.mjs'

test('modelled percentiles are stable, monotonic and anchored to the medals', () => {
  for (const tier of DAILY_TIERS) {
    const course = dailyCourse('2026-12-21', tier),
      [gold, silver, bronze] = course.def.medals
    let prev = 1
    for (let t = gold - 6; t < bronze + 30; t += 0.25) {
      const share = fasterThan(course, t)
      assert.ok(share <= prev, tier + ' faster never ranks lower at ' + t)
      prev = share
    }
    assert.equal(fasterThan(course, silver), fasterThan(dailyCourse('2026-12-21', tier), silver))
    assert.ok(fasterThan(course, gold) > 0.88 && fasterThan(course, gold) < 0.97, tier + ' gold')
    assert.ok(fasterThan(course, bronze) > 0.35 && fasterThan(course, bronze) < 0.6, tier + ' bronze')
  }
})

test('real times replace the model once there are enough of them', () => {
  const course = dailyCourse('2026-12-21', 'medium')
  const field = Array.from({ length: MIN_REAL }, (_, i) => 40 + i)
  assert.equal(fasterThan(course, 40 + MIN_REAL / 2 - 0.5, field), 0.5)
  assert.equal(percentLabel(0.823), '82%')
  assert.equal(percentLabel(0.9961), '99.6%')
  assert.equal(percentLabel(0.004), '<1%')
})
