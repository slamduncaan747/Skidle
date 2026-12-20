import test from 'node:test'
import assert from 'node:assert/strict'
import {
  armChain,
  footPoint,
  legChain,
  newPoseMemory,
  riderBody,
  riderPose,
  solveLimb,
} from '../src/character/Pose.mjs'
import {
  cycleLoadoutPart,
  loadoutPresets,
  loadoutSlots,
  normalizeLoadout,
  readLoadout,
  writeLoadout,
} from '../src/character/Loadout.mjs'
import { createSkier, stepSkier } from '../src/player/SkiController.mjs'
import { sunridge } from '../src/levels/Sunridge.mjs'
import { tick } from '../src/race/Run.mjs'

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const base = (extra = {}) => ({
  grounded: true,
  speed: 20,
  crouch: 0,
  edgeLean: 0,
  slip: 0,
  braking: false,
  surface: 'GROOMED',
  vy: 0,
  ...extra,
})
function settle(player, frames = 60, phase = 'race', m = newPoseMemory()) {
  let pose
  for (let i = 0; i < frames; i++) pose = riderPose(player, {}, phase, m, tick)
  return { pose, m }
}
function assertPlanted(pose, label) {
  for (const side of [-1, 1]) {
    const leg = legChain(pose, side)
    const foot = footPoint(pose.skis[side < 0 ? 'L' : 'R'])
    assert.ok(dist(leg.ankle, foot) < 0.02, label + ': foot leaves the ski')
    assert.ok(Math.abs(dist(leg.hip, leg.knee) - riderBody.thigh) < 1e-6)
    assert.ok(Math.abs(dist(leg.knee, leg.ankle) - riderBody.shin) < 1e-6)
    assert.ok(leg.knee[2] < Math.max(leg.hip[2], leg.ankle[2]) + 0.01, label + ': knee bends backwards')
  }
}

test('limb solve keeps bone lengths and bends toward the hint', () => {
  const { mid, end } = solveLimb(0.5, 0.5, [0, 1, 0], [0, 0.2, 0], [0, 0, -1])
  assert.ok(Math.abs(dist([0, 1, 0], mid) - 0.5) < 1e-9)
  assert.ok(Math.abs(dist(mid, end) - 0.5) < 1e-9)
  assert.ok(mid[2] < 0)
  const far = solveLimb(0.5, 0.5, [0, 0, 0], [0, 0, 3], [1, 0, 0])
  assert.ok(Math.abs(far.end[2] - 0.999) < 1e-9)
})

test('feet stay planted across tuck, lean, brake and landing', () => {
  for (const crouch of [0, 0.5, 1])
    for (const edgeLean of [-0.65, -0.3, 0, 0.3, 0.65])
      for (const braking of [false, true]) {
        const { pose } = settle(base({ crouch, edgeLean, braking, slip: edgeLean * -0.3 }))
        assertPlanted(pose, JSON.stringify({ crouch, edgeLean, braking }))
      }
  const m = newPoseMemory()
  settle(base({ grounded: false, vy: -9 }), 30, 'race', m)
  const { pose } = settle(base(), 6, 'race', m)
  assert.equal(pose.state, 'land')
  assertPlanted(pose, 'landing')
})

test('tuck lowers the hips and folds the chest forward', () => {
  const up = settle(base()).pose,
    tuck = settle(base({ crouch: 1 })).pose
  assert.ok(tuck.hips.y < up.hips.y - 0.2)
  assert.ok(tuck.spine.rx < up.spine.rx - 0.8)
  assert.ok(tuck.poles.L + tuck.spine.rx < -1.5, 'poles tuck back under the arms')
})

test('braking wedges the ski tips together', () => {
  const { pose } = settle(base({ braking: true }))
  assert.ok(pose.skis.L.yaw < -0.2 && pose.skis.R.yaw > 0.2)
  assert.ok(pose.skis.R.x - pose.skis.L.x > 2 * riderBody.stanceX)
})

test('changing edges plants the new inside pole', () => {
  const m = newPoseMemory()
  settle(base({ edgeLean: 0.4 }), 30, 'race', m)
  const { pose } = settle(base({ edgeLean: -0.4 }), 12, 'race', m)
  assert.equal(m.plantSide, 1)
  assert.ok(pose.poles.R + pose.spine.rx > 0, 'right pole tip swings forward')
})

test('states follow the controller and race cues', () => {
  assert.equal(settle(base({ grounded: false, vy: 3 })).pose.state, 'air')
  assert.equal(settle(base(), 10, 'ready').pose.state, 'ready')
  assert.equal(settle(base(), 10, 'finish').pose.state, 'finish')
  const m = newPoseMemory()
  const pose = riderPose(base(), { graze: true }, 'race', m, tick)
  assert.equal(pose.state, 'stumble')
  const fin = settle(base(), 60, 'finish').pose
  assert.ok(fin.hands.L[1] > riderBody.shoulder[1], 'hands raised at the finish')
})

test('arms reach their targets in every state', () => {
  for (const extra of [{}, { crouch: 1 }, { braking: true }, { grounded: false, vy: 2 }])
    for (const phase of ['race', 'push', 'finish']) {
      const { pose } = settle(base(extra), 40, phase)
      for (const side of [-1, 1]) {
        const arm = armChain(pose, side)
        assert.ok(dist(arm.hand, pose.hands[side < 0 ? 'L' : 'R']) < 0.05, JSON.stringify({ extra, phase }))
      }
    }
})

test('a scripted run produces finite poses every frame', () => {
  const course = sunridge(true)
  const p = createSkier(course)
  const m = newPoseMemory()
  for (let i = 0; i < 900; i++) {
    const keys = { left: i % 120 < 60, right: i % 120 >= 60, tuck: i % 300 > 200, brake: i % 450 > 430, hop: i % 333 === 0 }
    const { rebound } = stepSkier(p, keys, course, tick)
    const pose = riderPose(p, { rebound }, i < 45 ? 'push' : 'race', m, tick)
    const flat = JSON.stringify(pose)
    assert.ok(!/null|NaN/.test(flat), 'frame ' + i)
  }
})

test('loadouts normalise, cycle and round-trip through storage', () => {
  for (const preset of Object.values(loadoutPresets)) {
    const l = normalizeLoadout(preset)
    for (const [slot, options] of Object.entries(loadoutSlots)) assert.ok(options.includes(l.parts[slot]))
  }
  const broken = normalizeLoadout({ colors: { jacket: 'red' }, parts: { headwear: 'crown' }, bib: 400 })
  assert.equal(broken.colors.jacket, loadoutPresets.summit.colors.jacket)
  assert.equal(broken.parts.headwear, 'helmet')
  assert.equal(broken.bib, 0)
  let l = normalizeLoadout(null)
  for (let i = 0; i < loadoutSlots.top.length; i++) l = cycleLoadoutPart(l, 'top')
  assert.equal(l.parts.top, 'jacket')
  assert.equal(cycleLoadoutPart(l, 'skis', -1).parts.skis, 'powder')
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  assert.deepEqual(readLoadout(storage), normalizeLoadout(null))
  writeLoadout(storage, loadoutPresets.glade)
  assert.deepEqual(readLoadout(storage), normalizeLoadout(loadoutPresets.glade))
})
