import test from 'node:test'
import assert from 'node:assert/strict'
import { props } from '../src/gfx/Props.mjs'
import { themes } from '../src/gfx/Themes.mjs'
import { tracks, medalFor } from '../src/tracks/Tracks.mjs'
import { buildTrack } from '../src/tracks/Track.mjs'
import { dailyPick, dayNumber, TIERS, tierTracks } from '../src/tracks/Daily.mjs'
import { Run } from '../src/race/Run.mjs'
import { drive } from './bot.mjs'

test('fifteen tracks with unique ids, ordered by level and rating', () => {
  assert.equal(tracks.length, 15)
  assert.equal(new Set(tracks.map((t) => t.id)).size, 15)
  assert.deepEqual(tracks.map((t) => t.level), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
  assert.deepEqual(tracks.filter((t) => t.suite === 'expert').map((t) => t.level), [11, 12, 13, 14, 15])
  for (let i = 1; i < tracks.length; i++) assert.ok(tracks[i].rating >= tracks[i - 1].rating, tracks[i].id)
  assert.deepEqual([...new Set(tracks.map((t) => t.rating))], [0, 1, 2, 3, 4, 5])
  assert.ok(tracks.filter((t) => t.lanes?.some((l) => l.secret)).length >= 4, 'secret lines')
})

// Average main-lane width over the whole run.
function meanHalf(level) {
  let sum = 0,
    n = 0
  for (let d = 0; d <= level.length; d += 10) (sum += level.halfAt(level.lanes[0], d)), n++
  return sum / n
}

test('races, not slaloms: no gates, and each rating is narrower and steeper than the last', () => {
  const groups = []
  for (const def of tracks) {
    const level = buildTrack(def)
    assert.equal(level.gates.length, 0, def.id + ' has gates')
    const drop = level.getTerrainHeight(level.center(0), 0) - level.getTerrainHeight(level.center(level.length), -level.length)
    ;(groups[def.rating] ||= []).push({ half: meanHalf(level), pitch: drop / level.length })
  }
  const mean = (g, k) => g.reduce((a, b) => a + b[k], 0) / g.length
  for (let i = 1; i < groups.length; i++) {
    assert.ok(mean(groups[i], 'half') < mean(groups[i - 1], 'half'), 'lane width ' + i)
    assert.ok(mean(groups[i], 'pitch') > mean(groups[i - 1], 'pitch'), 'pitch ' + i)
  }
})

test('daily rotation starts on 20 December 2026, one track per tier, mirroring alternate laps', () => {
  assert.equal(dayNumber(new Date(2026, 11, 20, 23, 30)), 1)
  const covered = new Set()
  for (const tier of TIERS) {
    const pool = tierTracks(tier),
      n = pool.length
    assert.ok(n > 0, tier + ' has tracks')
    assert.equal(dailyPick(new Date(2026, 11, 20), tier).def, pool[0])
    for (let k = 0; k < n * 2; k++) {
      const pick = dailyPick(new Date(2026, 11, 20 + k), tier)
      assert.equal(pick.def, pool[k % n], tier + ' day ' + (k + 1))
      assert.equal(pick.mirrored, k >= n, tier + ' lap ' + Math.floor(k / n))
      covered.add(pick.def.id)
    }
  }
  assert.equal(covered.size, tracks.length, 'every track is in exactly one tier')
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
    test(name + ': a clean line exists on the main run and every shortcut', () => {
      const main = drive(level)
      assert.ok(main.done)
      assert.equal(main.crashes, 0, 'main line crashes')
      assert.equal(main.short, 0, 'main line gaps')
      for (const l of level.lanes.slice(1)) {
        const r = drive(level, { take: [l.id] })
        assert.ok(r.done, l.id + ' finishes')
        assert.equal(r.crashes, 0, l.id + ' crashes')
        assert.ok(r.lanes.has(l.id), l.id + ' was taken')
        assert.equal(r.short, 0, l.id + ' clears its gaps')
      }
    })
    test(name + ': pointing it straight down is slow and messy', () => {
      const r = new Run(level)
      for (let i = 0; i < 9000 && !r.done; i++) r.advance({ tuck: true })
      assert.ok(r.crashes + r.scrapes + r.short >= 3)
      assert.ok(r.total > drive(level).total + 4)
    })
  }

test('a gap jump taken slowly comes up short and costs time', () => {
  for (const def of tracks)
    for (const j of def.jumps || [])
      // A slow rider can ride a snow bridge instead, so skip bridged gaps.
      if (j.gap && !j.bridges) {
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

test('riders can run into the rough beside a lane but not through the trees beyond', () => {
  const level = buildTrack(tracks[0])
  const fox = level.lanes[1]
  const d = 600,
    rough = level.laneX(fox, d) + fox.half + 2.2,
    trees = level.laneX(fox, d) + fox.half + level.rough + 2
  assert.ok(level.offPiste(rough, d) > 1.5)
  assert.equal(level.limit(rough, d), rough)
  assert.ok(level.edgeDistance(trees, d) > level.rough)
  assert.notEqual(level.limit(trees, d), trees)
})

test('the rough slows you like grass on a kart track, without stopping you', () => {
  const level = buildTrack(tracks[0])
  const d = 900,
    edge = level.center(d) + level.halfAt(level.lanes[0], d)
  const ride = (x) => {
    const r = new Run(level)
    Object.assign(r.player, { z: -d, x, speed: 28, heading: 0, velAngle: 0 })
    r.player.y = level.getTerrainHeight(x, -d)
    for (let i = 0; i < 60; i++) r.advance({ tuck: true })
    return r
  }
  const piste = ride(edge - 4),
    rough = ride(edge + 3)
  assert.ok(rough.player.speed < 15, 'the rough bleeds speed: ' + rough.player.speed)
  assert.ok(rough.player.speed > 8, 'but never stops you dead')
  assert.ok(piste.player.speed > rough.player.speed + 12)
  assert.equal(rough.scrapes, 1)
  assert.ok(!rough.player.walled, 'no wall in the rough')
})

test('track authoring errors are caught', () => {
  const bad = { ...tracks[0], trees: [...tracks[0].trees, [300, 0, 'nope']] }
  assert.throws(() => buildTrack(bad), /unknown lane/)
  const stray = { ...tracks[0], lanes: [...tracks[0].lanes, { id: 'stray', path: [[400, 80], [600, 80]] }] }
  assert.throws(() => buildTrack(stray), /outside the other lanes/)
})

test('a boulder stops you harder than a tree', () => {
  const level = buildTrack(tracks[0])
  const hit = (kind) => {
    const r = new Run({ ...level, trees: [{ z: -40, x: level.center(40), r: 1, kind }] })
    Object.assign(r.player, { z: -38, x: level.center(40), speed: 25, heading: 0, velAngle: 0 })
    for (let i = 0; i < 10; i++) r.advance({})
    assert.equal(r.crashes, 1, kind)
    return r.player.speed
  }
  assert.ok(hit('rock') < hit('tree') - 6)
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
      // Hit the lip away from any snow bridge.
      const x = [0, 3, -3, 6, -6].map((o) => j.x + o).find((x) => !level.onBridge(j, x, j.d))
      Object.assign(r.player, { z: -(j.d - 3), x, speed: 30, heading: 0, velAngle: 0 })
      r.player.y = level.getTerrainHeight(x, -(j.d - 3))
      for (let i = 0; i < 20; i++) r.advance({})
      assert.ok(r.jumps === 1, def.id + ' ' + j.d)
    }
})

test('snow bridges cross a crevasse: no lip and no pit on the bridge', () => {
  const def = tracks.find((t) => t.jumps?.some((j) => j.crevasse && j.bridges?.length))
  const level = buildTrack(def)
  const j = level.jumps.find((j) => j.crevasse && j.bridges.length)
  const bridgeX = level.laneX(level.lanes[0], j.d + 8) + j.bridges[0][0]
  assert.ok(level.onBridge(j, bridgeX, j.d + 8))
  assert.ok(!level.inGap(bridgeX, j.d + 8))
  assert.equal(level.getSurfaceType(bridgeX + 6, -(j.d + 8)), 'ICE', 'the pit is blue ice')
  const ride = (x, speed) => {
    const r = new Run(level)
    Object.assign(r.player, { z: -(j.d - 5), x, speed, heading: 0, velAngle: 0 })
    r.player.y = level.getTerrainHeight(x, -(j.d - 5))
    while (-r.player.z < j.d + j.gap + 5) r.advance({})
    return r
  }
  const bridge = ride(level.laneX(level.lanes[0], j.d - 5) + j.bridges[0][0], 12)
  assert.equal(bridge.jumps, 0, 'no launch on the bridge')
  assert.equal(bridge.short, 0, 'the bridge holds')
})

test('secret lines carry no signs and announce themselves when found', () => {
  for (const def of tracks)
    for (const l of (def.lanes || []).filter((l) => l.secret)) {
      const level = buildTrack(def)
      assert.ok(level.art.placements.some((p) => p.prop === 'cairn' && Math.abs(p.d - l.path[0][0]) < 20), def.id + ' cairn')
      const r = drive(level, { take: [l.id] })
      assert.ok(r.secrets >= 1, def.id + ' ' + l.id)
    }
})

test('medal times are in order and a clean racer can win gold', () => {
  for (const def of tracks) {
    const [gold, silver, bronze] = def.medals
    assert.ok(gold < silver && silver < bronze, def.id)
    const level = buildTrack(def)
    const routes = [[], ...level.lanes.slice(1).map((l) => [l.id]), level.lanes.slice(1).map((l) => l.id)]
    const times = routes.map((take) => drive(level, { take }).total)
    assert.ok(Math.min(...times) < gold + 0.6, def.id + ' gold is reachable')
    assert.equal(medalFor(def, times[0]), 'Silver', def.id + ' a clean main line is silver')
    assert.equal(medalFor(def, bronze + 1), null)
  }
})
