// The AI rival: one skier driven by the trained RL policy, racing live next to
// the player on the same physics.
//
// The game calls createAiRival(course, view) only when the player has turned
// the AI on, then menu(), start(), tick() after each 60 Hz physics step, and
// finish(run) for a line on the result card. The policy file is fetched once,
// lazily; a race that starts before it arrives just runs without the AI.
//
// The policy is greedy and the physics deterministic, so the AI skis the same
// run every time on a course. Its time is worked out once, headless, when the
// policy loads, so the result card can compare even if the player finishes
// first.
import { createRider } from '../view/Rider.mjs'
import { createSnow } from '../view/Snow.mjs'
import { Racer } from './Field.mjs'
import { PolicyDriver, loadPolicy } from './PolicyDriver.mjs'
import { outfitFor } from './Personas.mjs'
import { hashSeed, seededRandom } from './Random.mjs'

export const AI_POLICY_URL = 'rl/policies/allround.json'
export const AI_NAME = 'Glider'
const AI_COLOR = 0x7b5cff

const aiStyle = `
.ai-tag{position:absolute;left:0;top:0;pointer-events:none;font:700 12px Arial,sans-serif;color:#fff;
  background:#101c3bd9;padding:3px 8px 3px 6px;border-radius:9px;white-space:nowrap;display:flex;
  align-items:center;gap:5px;will-change:transform}
.ai-tag i{width:9px;height:9px;border-radius:50%;background:#7b5cff;box-shadow:0 0 0 1px #ffffff66}
.ai-tag small{opacity:.7;font-size:10px;letter-spacing:1px}
`

// "You beat Glider (AI) by 0.84 s" and friends.
export function aiResultLine(playerTotal, aiTotal) {
  if (!Number.isFinite(playerTotal) || !Number.isFinite(aiTotal)) return null
  const gap = Math.abs(playerTotal - aiTotal).toFixed(2)
  if (gap === '0.00') return `Dead heat with ${AI_NAME} (AI)  ·  ${aiTotal.toFixed(2)} s`
  return playerTotal < aiTotal
    ? `You beat ${AI_NAME} (AI) by ${gap} s`
    : `${AI_NAME} (AI) beat you by ${gap} s  ·  ${aiTotal.toFixed(2)} s`
}

// One headless run of a policy on a course: the AI's time, or null.
export function aiTime(course, policy) {
  const racer = new Racer(course, new PolicyDriver(course, policy))
  while (!racer.run.done && racer.run.frames < 60 * 600) racer.tick()
  return racer.run.done ? racer.run.total : null
}

/**
 * course: the level being raced. view: from world() (needs scene and hooks).
 * options.policy: a policy object or URL (default rl/policies/allround.json).
 */
export function createAiRival(course, view, options = {}) {
  const none = { menu() {}, start() {}, tick() {}, finish: () => null, dispose() {} }
  if (!view?.scene || !view.hooks) return none

  let policy = null
  let total = null
  let racer = null
  let prev = null
  let cues = {}
  let doneFor = 0
  let disposed = false

  const style = Object.assign(document.createElement('style'), { textContent: aiStyle })
  document.head.appendChild(style)
  const tag = document.createElement('div')
  tag.className = 'ai-tag'
  tag.innerHTML = `<i></i>${AI_NAME} <small>AI</small>`
  tag.hidden = true
  ;(document.getElementById('hud') ?? document.body).appendChild(tag)
  const model = createRider(view.scene, outfitFor(seededRandom(hashSeed(AI_NAME)), AI_COLOR))
  model.root.visible = false
  const snow = createSnow(view.scene, course)
  const state = {}

  const source = options.policy ?? AI_POLICY_URL
  ;(typeof source === 'string' ? loadPolicy(source) : Promise.resolve(source))
    .then((p) => {
      if (disposed) return
      policy = p
      total = aiTime(course, policy)
    })
    .catch((err) => console.warn('AI rival unavailable:', err.message))

  const snapshot = (p) => ({ x: p.x, y: p.y, z: p.z, heading: p.heading })
  function clear() {
    racer = null
    model.root.visible = false
    tag.hidden = true
    snow.reset()
  }

  function draw({ camera, run, alpha, intro, dt, pose }) {
    if (!racer) return
    const p = racer.player
    Object.assign(state, p)
    for (const k of ['x', 'y', 'z', 'heading']) state[k] = prev[k] + (p[k] - prev[k]) * alpha
    const me = run.player
    // Hide when overlapping the player (like the ghost) and soon after finishing.
    const visible = !intro && doneFor < 150 && Math.hypot(state.x - me.x, state.z - me.z) > 1.1
    model.root.visible = visible
    if (visible) {
      pose(model, state, cues, racer.run.done ? 'finish' : racer.run.frames < 45 ? 'push' : 'race', dt)
      cues = {}
    }
    placeTag(camera, visible && Math.abs(state.z - me.z) < 140)
  }
  view.hooks.push(draw)

  const projected = new THREE.Vector3()
  function placeTag(camera, show) {
    if (show) {
      camera.updateMatrixWorld()
      projected.set(state.x, state.y + 1.95, state.z).project(camera)
      show = projected.z <= 1 && Math.abs(projected.x) <= 1.1 && Math.abs(projected.y) <= 1.1
    }
    tag.hidden = !show
    if (!show) return
    const x = ((projected.x + 1) / 2) * innerWidth
    const y = ((1 - projected.y) / 2) * innerHeight
    tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`
  }

  return {
    menu: clear,
    start() {
      clear()
      if (!policy) return
      racer = new Racer(course, new PolicyDriver(course, policy), { name: AI_NAME, kind: 'rl' })
      prev = snapshot(racer.player)
      doneFor = 0
      model.reset()
    },
    tick() {
      if (!racer) return
      prev = snapshot(racer.player)
      if (racer.run.done) return void doneFor++
      const ev = racer.tick()
      cues = { rebound: cues.rebound || ev.rebound, boost: cues.boost || ev.boost, graze: cues.graze || ev.graze }
      if (ev.spray) snow.emitSpray(...ev.spray)
      const p = racer.player
      snow.addTrail(p.x, p.z, p.heading, p.grounded, false, p.technique)
      snow.updateParticles(1 / 60)
    },
    finish(run) {
      return racer ? aiResultLine(run.total, total) : null
    },
    dispose() {
      disposed = true
      clear()
      view.scene.remove(model.root)
      const i = view.hooks.indexOf(draw)
      if (i >= 0) view.hooks.splice(i, 1)
      tag.remove()
      style.remove()
    },
  }
}
