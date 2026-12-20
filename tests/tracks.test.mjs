import test from 'node:test'
import assert from 'node:assert/strict'
import { props } from '../src/gfx/Props.mjs'
import { themes } from '../src/gfx/Themes.mjs'
import { tracks } from '../src/tracks/Tracks.mjs'
import { buildTrack } from '../src/tracks/Track.mjs'
import { dailyPick, dayNumber } from '../src/tracks/Daily.mjs'
import { Run } from '../src/race/Run.mjs'
import { drive } from './bot.mjs'

test('the daily pack has seven tracks with unique ids', () => {
  assert.equal(tracks.length, 7)
  assert.equal(new Set(tracks.map((t) => t.id)).size, 7)
})

test('daily rotation starts on 20 December 2026 and mirrors alternate weeks', () => {
  assert.equal(dayNumber(new Date(2026, 11, 20, 23, 30)), 1)
  assert.equal(dailyPick(new Date(2026, 11, 20)).def, tracks[0])
  assert.equal(dailyPick(new Date(2026, 11, 26)).def, tracks[6])
  const week2 = dailyPick(new Date(2026, 11, 27))
  assert.equal(week2.def, tracks[0])
  assert.ok(week2.mirrored)
  assert.ok(!dailyPick(new Date(2027, 0, 3)).mirrored)
})

for (const def of tracks)
  for (const mirrored of [false, true]) {
    const level = buildTrack(def, mirrored)
    const name = level.name
    test(name + ': art is plain data using known props and theme', () => {
      assert.ok(themes[level.art.theme], 'theme ' + level.art.theme)
      for (const item of level.art.placements) assert.ok(props[item.prop], item.prop)
      assert.deepEqual(JSON.parse(JSON.stringify(level.art)), level.art)
      assert.deepEqual(JSON.parse(JSON.stringify(def)), def)
    })
    test(name + ': clean main line and every shortcut', () => {
      const main = drive(level)
      assert.ok(main.done)
      assert.equal(main.penalty, 0, 'main line penalties')
      for (const l of level.lanes.slice(1)) {
        const r = drive(level, { take: [l.id] })
        assert.ok(r.done, l.id + ' finishes')
        assert.equal(r.penalty, 0, l.id + ' penalties')
        assert.ok(r.lanes.has(l.id), l.id + ' was taken')
        assert.equal(r.short, 0, l.id + ' clears its gaps')
      }
    })
    test(name + ': a straight tuck misses gates', () => {
      const r = new Run(level)
      for (let i = 0; i < 9000 && !r.done; i++) r.advance({ tuck: true })
      assert.ok(r.penalty >= 12)
    })
  }

test('a gap jump taken slowly comes up short and costs time', () => {
  for (const def of tracks)
    for (const j of def.jumps || [])
      if (j.gap) {
        const level = buildTrack(def),
          take = j.lane ? [j.lane] : []
        const fast = drive(level, { take }),
          slow = drive(level, { take, brakeBefore: [j.d] })
        assert.equal(fast.short, 0, def.id)
        assert.equal(slow.short, 1, def.id)
        assert.ok(slow.total > fast.total + 3, def.id)
      }
})

test('the best shortcut on each track beats the main line', () => {
  for (const def of tracks) {
    const level = buildTrack(def)
    if (level.lanes.length < 2) continue
    const main = drive(level).total
    const best = Math.min(...level.lanes.slice(1).map((l) => drive(level, { take: [l.id] }).total))
    assert.ok(best < main, def.id + ' ' + best + ' vs ' + main)
  }
})

test('riders stay inside the lanes and cannot cross ridges', () => {
  const level = buildTrack(tracks[0])
  const fox = level.lanes[1]
  const d = 205,
    between = level.laneX(fox, d) + fox.half + 2.2
  assert.ok(level.edgeDistance(between, d) > 1.5)
  assert.notEqual(level.limit(between, d), between)
})

test('track authoring errors are caught', () => {
  const bad = { ...tracks[0], gates: [...tracks[0].gates, [300, 0, 'nope']] }
  assert.throws(() => buildTrack(bad), /unknown lane/)
  const orphan = { ...tracks[0], gates: tracks[0].gates.filter(([, , lane]) => lane !== 'fox') }
  assert.throws(() => buildTrack(orphan), /no gate on lane fox/)
})

test('bonus gates take a second off, air bonuses only count in the air', () => {
  const level = buildTrack(tracks[0])
  const plain = drive(level),
    hunting = drive(level, { bonus: true })
  assert.ok(hunting.bonus > plain.bonus)
  assert.ok(Math.abs(hunting.total - (hunting.time + hunting.penalty - hunting.bonus)) < 1e-9)
  const ground = level.bonus.find((b) => !b.air)
  assert.ok(ground && level.bonus.some((b) => b.air))
})

test('tucking through moguls is slower than standing up', () => {
  const level = buildTrack(tracks[0])
  const [from, to] = tracks[0].moguls[0]
  const ride = (tuck) => {
    const r = new Run(level)
    Object.assign(r.player, { z: -from, x: level.center(from), speed: 30 })
    while (-r.player.z < to) r.advance({ tuck })
    return r.time
  }
  assert.ok(ride(true) > ride(false))
})

test('cliff drops and side hits launch the rider', () => {
  for (const def of tracks)
    for (const j of buildTrack(def).jumps.filter((j) => j.lane === 'main')) {
      const level = buildTrack(def)
      const r = new Run(level)
      Object.assign(r.player, { z: -(j.d - 3), x: j.x, speed: 30, heading: 0, velAngle: 0 })
      r.player.y = level.getTerrainHeight(j.x, -(j.d - 3))
      for (let i = 0; i < 20; i++) r.advance({})
      assert.ok(r.jumps === 1, def.id + ' ' + j.d)
    }
})
