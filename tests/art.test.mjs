import test from 'node:test'
import assert from 'node:assert/strict'
import { props } from '../src/gfx/Props.mjs'
import { themes } from '../src/gfx/Themes.mjs'
import { cometPass } from '../src/levels/Comet.mjs'
import { sunridge } from '../src/levels/Sunridge.mjs'

const levels = [cometPass(), sunridge(), sunridge(true)]
test('level art only uses catalog props and known themes', () => {
  for (const level of levels) {
    const { art } = level
    assert.ok(themes[art.theme], level.name + ' theme')
    for (const item of [...art.placements, ...art.scatter])
      assert.ok(props[item.prop], level.name + ' uses unknown prop ' + item.prop)
    for (const item of art.placements)
      assert.ok(
        Number.isFinite(item.d) || (Number.isFinite(item.from) && Number.isFinite(item.to)),
        item.prop + ' needs a distance',
      )
  }
})
test('every gate and hazard the race checks is drawn', () => {
  for (const level of levels) {
    const at = (prop) => level.art.placements.filter((p) => p.prop === prop)
    const gates = level.pads ? at('ringArch') : at('slalomGate')
    const expected = level.gates.reduce((n, g) => n + (g.alternate != null ? 2 : 1), 0)
    assert.equal(gates.length, expected, level.name + ' gates')
    for (const g of level.gates)
      assert.ok(gates.some((p) => p.d === -g.z && Math.abs(p.x - g.x) < 1e-9))
    for (const t of level.trees)
      assert.ok(at('pine').some((p) => p.d === -t.z && p.x === t.x))
    assert.equal(at('crestLine').length, level.rollers.length)
    if (level.pads) {
      assert.equal(at('boostPad').length, level.pads.length)
      assert.equal(at('jumpRamp').length, level.jumps.length)
    }
  }
})
test('art is plain data a level designer can save', () => {
  for (const level of levels)
    assert.deepEqual(JSON.parse(JSON.stringify(level.art)), level.art)
})
