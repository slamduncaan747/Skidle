import test from 'node:test'
import assert from 'node:assert/strict'
import { createSkier, stepSkier } from '../src/player/SkiController.mjs'
import { cometPass } from '../src/levels/Comet.mjs'
import { Run, tick } from '../src/race/Run.mjs'
test('releasing tuck keeps excess momentum', () => {
  const c = cometPass(),
    p = createSkier(c)
  p.speed = 41
  stepSkier(p, { right: true }, c, tick)
  assert.ok(p.speed > 40)
})
for (const side of [-1, 1])
  test(
    'Comet Pass clean run through ' + (side < 0 ? 'left' : 'right') + ' fork',
    () => {
      const c = cometPass(),
        r = new Run(c)
      let jumps = 0
      function line(d) {
        return (
          c.center(d) +
          (d > 868 && d < 983
            ? side * Math.min(8, (d - 868) * 0.34, (983 - d) * 0.34)
            : 0)
        )
      }
      for (let n = 0; n < 6000 && !r.done; n++) {
        const p = r.player,
          d = -p.z,
          look = 10 + p.speed * 0.18
        const err = Math.atan2(line(d + look) - p.x, look) - p.heading
        const ev = r.advance({
          tuck: d < 92 || d > 1240,
          left: err < -0.02,
          right: err > 0.02,
        })
        if (ev.message === 'Liftoff!') jumps++
        assert.ok(Number.isFinite(p.y))
      }
      assert.ok(r.done)
      assert.equal(r.passed, 14)
      assert.equal(r.penalty, 0)
      assert.equal(jumps, 2)
      assert.ok(r.boosts >= 7)
      assert.ok(!r.hit.has('spire'))
    },
  )
