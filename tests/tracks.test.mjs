import test from 'node:test'
import assert from 'node:assert/strict'
import { props } from '../src/gfx/Props.mjs'
import { themes } from '../src/gfx/Themes.mjs'
import { tracks } from '../src/tracks/Tracks.mjs'
import { buildTrack } from '../src/tracks/Track.mjs'
import { dailyPick, dayNumber } from '../src/tracks/Daily.mjs'
import { Run } from '../src/race/Run.mjs'
import { drive } from './bot.mjs'

test('five tracks with unique ids, ordered by level', () => {
  assert.equal(tracks.length, 5)
  assert.equal(new Set(tracks.map((t) => t.id)).size, 5)
  assert.deepEqual(tracks.map((t) => t.level), [1, 2, 3, 4, 5])
})

test('harder tracks have narrower lanes and smaller gates', () => {
  const stats = tracks.map((def) => {
    const level = buildTrack(def)
    const gates = level.gates.flatMap((g) => g.rings.filter((r) => r.lane === 'main').map((r) => r.r))
    return { half: level.halfAt(level.lanes[0], level.length / 2), gate: gates.reduce((a, b) => a + b) / gates.length }
  })
  for (let i = 1; i < stats.length; i++) {
    assert.ok(stats[i].half <= stats[i - 1].half, 'lane width ' + i)
    assert.ok(stats[i].gate < stats[i - 1].gate, 'gate size ' + i)
  }
})

test('daily rotation starts on 20 December 2026 and mirrors alternate laps', () => {
  assert.equal(dayNumber(new Date(2026, 11, 20, 23, 30)), 1)
  assert.equal(dailyPick(new Date(2026, 11, 20)).def, tracks[0])
  assert.equal(dailyPick(new Date(2026, 11, 24)).def, tracks[4])
  const lap2 = dailyPick(new Date(2026, 11, 25))
  assert.equal(lap2.def, tracks[0])
  assert.ok(lap2.mirrored)
  assert.ok(!dailyPick(new Date(2026, 11, 30)).mirrored)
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
  const d = 600,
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
  assert.ok(level.bonus.some((b) => b.air))
  const plain = drive(level),
    hunting = drive(level, { bonus: true })
  assert.ok(hunting.bonus > plain.bonus)
  assert.ok(Math.abs(hunting.total - (hunting.time + hunting.penalty - hunting.bonus)) < 1e-9)
})

test('tucking through moguls is slower than standing up', () => {
  const def = tracks.find((t) => t.moguls)
  const level = buildTrack(def)
  const [from, to, id = 'main'] = def.moguls[0]
  if (id !== 'main') return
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
