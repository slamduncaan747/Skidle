import { createEdgeAudio } from './view/EdgeAudio.mjs'
import { trackById } from './tracks/Daily.mjs'
import { dailyCourse, DAILY_TIERS, localDateKey } from './daily/Daily.mjs'
import { shareText } from './daily/Share.mjs'
import { createTelemetry } from './net/Telemetry.mjs'
import { Run, tick } from './race/Run.mjs'
import { input } from './player/Input.mjs'
import { world } from './view/World.mjs'
import { readLoadout } from './character/Loadout.mjs'
import { fasterThan, percentLabel, fieldCurve } from './daily/Percentile.mjs'
import { createAiRival, AI_NAME } from './opponents/AiRival.mjs'

// Skiddle: every day has three tracks, easy, medium and hard, the same for
// everyone. The menu picks one (#easy, #medium, #hard); a finished run goes to
// that tier's board. #track/<id>[/mirror] rides any track for practice,
// unranked and unlisted.
const $ = (id) => document.getElementById(id)
const edgeAudio = createEdgeAudio($('sound'))
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
// After a track switch (index.html marks it) the menu appears settled and
// fades in from snow once the slope is drawn.
try {
  sessionStorage.removeItem('skiddle.switch')
} catch {}
const TIER_LABEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard' }
const MEDALS = ['Gold', 'Silver', 'Bronze']
const medalOf = (def, total) => {
  const i = def?.medals ? def.medals.findIndex((t) => total <= t) : -1
  return i < 0 ? null : MEDALS[i]
}
const PREFIX = 'skiddle.v3.surf.'
const store = {
  get(name) {
    try {
      return JSON.parse(localStorage.getItem(name))
    } catch {
      return null
    }
  },
  set(name, value) {
    try {
      localStorage.setItem(name, JSON.stringify(value))
    } catch {}
  },
}
let storage = null
try {
  storage = localStorage
} catch {}

const dateKey = localDateKey()
const todays = Object.fromEntries(DAILY_TIERS.map((t) => [t, dailyCourse(dateKey, t)]))
const bestOf = (tier) => store.get(PREFIX + todays[tier].recordKey)
// With no tier in the URL, start on the first one not yet raced today.
const [route, trackId, flip] = location.hash
  .slice(1)
  .split('/')
  .map((v) => v || undefined)
const practice = route === 'track' ? trackById(trackId, flip === 'mirror') : null
const tier = DAILY_TIERS.includes(route)
  ? route
  : (DAILY_TIERS.find((t) => !bestOf(t)) ?? 'medium')
const course = practice ?? todays[tier]
const ranked = !practice
const telemetry = createTelemetry()
const key = PREFIX + (course.recordKey ?? course.name)
let best = store.get(key)
let standing

// Menu: the day's three tracks.
$('day').textContent =
  new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
for (const t of DAILY_TIERS) {
  const level = todays[t],
    saved = bestOf(t),
    medal = saved && medalOf(level.def, saved.total)
  const b = document.createElement('button')
  b.className = 'tier ' + t
  b.setAttribute('aria-pressed', ranked && t === tier)
  b.innerHTML = '<i></i><small class="lvl"></small><b></b><small class="res"></small>'
  b.querySelector('.lvl').textContent = TIER_LABEL[t]
  b.querySelector('b').textContent = level.name
  b.querySelector('.res').textContent = saved
    ? saved.total.toFixed(2) + ' s' + (medal ? '  ·  ' + medal : '')
    : 'Not raced'
  if (medal) b.dataset.medal = medal.toLowerCase()
  if (saved) b.dataset.done = ''
  b.onclick = () => {
    if (!practice && t === tier) return
    // Switching tracks loads a new slope: mark the new card at once, fade the
    // page to snow, and come back without replaying the entrance.
    for (const other of $('tiers').children) other.setAttribute('aria-pressed', other === b)
    try {
      sessionStorage.setItem('skiddle.switch', '1')
    } catch {}
    document.body.classList.add('leaving')
    setTimeout(() => (location.hash = t), reduceMotion ? 0 : 260)
  }
  $('tiers').append(b)
}
function describe() {
  const m = course.def?.medals
  $('about').textContent =
    (practice ? 'Practice  ·  ' + course.name + '\n' : '') +
    (course.tagline || '') +
    (m ? '\nGold ' + m[0] + ' s   ·   Silver ' + m[1] + ' s   ·   Bronze ' + m[2] + ' s' : '')
}
describe()
// Time until tomorrow's tracks, at local midnight.
function countdown() {
  const now = new Date(),
    next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const mins = Math.max(1, Math.ceil((next - now) / 60000))
  $('next').textContent =
    'New tracks in ' + (mins >= 60 ? Math.floor(mins / 60) + 'h ' : '') + (mins % 60) + 'm'
  if (localDateKey() !== dateKey && state === 'menu') location.reload()
}

const loadout = readLoadout({ getItem: () => null })
let run = new Run(course, best),
  state = 'menu',
  last,
  acc = 0,
  until = 0,
  finishedAt = 0
let view
try {
  view = world(course, loadout)
} catch (err) {
  $('menu').textContent = 'Unable to load the slope. Open Skiddle in a browser with WebGL enabled.'
  throw err
}
countdown()
setInterval(countdown, 30000)
// Optional opponent: the AI skier trained with reinforcement learning, racing
// live beside you. Off by default; the choice is remembered.
let ai = null
function setAi(on) {
  store.set('skiddle.ai', on)
  $('ai').setAttribute('aria-pressed', on)
  $('ai').querySelector('b').textContent = on ? 'On' : 'Off'
  if (on && !ai) {
    ai = createAiRival(course, view)
    ai.menu()
  } else if (!on && ai) {
    ai.dispose()
    ai = null
  }
}
const controls = input((code) => {
  if (code === 'KeyR' && state !== 'menu') start()
  if (code === 'Enter' && state !== 'running') state === 'paused' ? resume() : start()
  if (['Escape', 'KeyP'].includes(code)) state === 'running' ? pause() : resume()
})
function show(next) {
  state = next
  edgeAudio.play(next === 'running')
  controls.clear()
  document.activeElement?.blur()
  $('hud').hidden = state !== 'running'
  $('menu').hidden = state !== 'menu'
  $('overlay').hidden = !['paused', 'finished'].includes(state)
  if (next === 'menu') acc = 0
  last = performance.now()
}
function menu() {
  abandon()
  show('menu')
  run = new Run(course, best)
  ai?.menu()
  view.snow.reset()
  view.follow.reset(run.player)
  view.draw(run, 0, true)
}
// Players restart a lot; where they bail out is worth knowing.
function abandon() {
  if (!ranked || state === 'menu' || !run.frames || run.done) return
  telemetry.track('abandon', {
    course: course.courseId,
    tier,
    frames: run.frames,
    distance: Math.round(-run.player.z),
  })
}
function attempt() {
  const name = 'skiddle.attempts.' + course.courseId
  const n = (+store.get(name) || 0) + 1
  store.set(name, n)
  return n
}
function start() {
  abandon()
  run = new Run(course, best)
  ai?.start()
  if (ranked) {
    run.attempt = attempt()
    telemetry.track('start', { course: course.courseId, tier, attempt: run.attempt })
  }
  until = 0
  acc = 0
  show('running')
  view.snow.reset()
  view.follow.reset(run.player)
  view.draw(run, 0, false)
  hud()
}
function overlay(status, result, details) {
  $('status').textContent = status
  $('result').textContent = result
  $('details').innerText = details
}
function pause() {
  if (state !== 'running') return
  show('paused')
  $('share').hidden = $('standing').hidden = $('next-tier').hidden = true
  $('resume').hidden = false
  overlay(
    (ranked ? TIER_LABEL[tier] + '  ·  ' : '') + course.name.toUpperCase(),
    'Paused',
    (course.tip ? course.tip + '\n\n' : '') +
      'Hold a turn, release briefly, then turn the other way to link. Brake and turn to pivot.',
  )
}
function resume() {
  if (state === 'paused') show('running')
}
// The next of today's tracks still to race, if any.
const nextTier = () => DAILY_TIERS.find((t) => t !== tier && !bestOf(t))
function finish() {
  best = run.best
  finishedAt = performance.now()
  if (run.record) store.set(key, best)
  show('finished')
  $('resume').hidden = true
  const medal = medalOf(course.def, run.total)
  const lanes = course.lanes ? course.lanes.length - 1 : 0
  overlay(
    (ranked ? TIER_LABEL[tier].toUpperCase() + '  ·  ' : '') +
      (medal ? medal.toUpperCase() + ' MEDAL' : 'FINISH') +
      (run.record ? '  ·  PERSONAL BEST' : ''),
    run.total.toFixed(2) + ' s',
    [
      run.crashes ? run.crashes + (run.crashes === 1 ? ' crash' : ' crashes') : 'No crashes',
      run.falls ? run.falls + (run.falls === 1 ? ' fall' : ' falls') : '',
      Math.round(run.peak) + ' mph top speed',
    ]
      .filter(Boolean)
      .join('  ·  ') +
      '\n' +
      (lanes ? run.lanes.size + ' of ' + lanes + ' shortcuts' + (run.secrets ? '  ·  secret line found' : '') + '  ·  ' : '') +
      'Best ' +
      best.total.toFixed(2) +
      ' s',
  )
  showPercentile(ranked ? fasterThan(course, run.total) : null)
  const versus = ai?.finish(run)
  if (versus) $('details').innerText += '\n' + versus
  const next = ranked && nextTier()
  $('next-tier').hidden = !next
  if (next) $('next-tier').textContent = TIER_LABEL[next] + ' track  →'
  $('next-tier').onclick = () => (location.hash = next)
  $('share').hidden = !ranked
  $('standing').hidden = true
  standing = null
  if (!ranked) return
  const finished = run
  telemetry.submit(course, finished, finished.attempt).then((res) => {
    if (!res?.rank || run !== finished || state !== 'finished') return
    standing = res
    $('standing').hidden = false
    $('standing').textContent =
      telemetry.alias +
      '  ·  #' +
      res.rank +
      ' of ' +
      res.players.toLocaleString('en-US') +
      ' on ' +
      TIER_LABEL[tier].toLowerCase() +
      ' today'
  })
}
// Where the time sits in today's field, with a small curve of everyone's
// times and a marker for yours.
function showPercentile(share) {
  $('field').hidden = share == null
  if (share == null) return
  $('pct').textContent = percentLabel(share)
  $('pct-label').textContent = 'of skiers today'
  const { lo, hi, pts } = fieldCurve(course),
    peak = Math.max(...pts.map((p) => p.density))
  const x = (t) => ((Math.min(hi, Math.max(lo, t)) - lo) / (hi - lo)) * 300,
    y = (d) => 58 - (d / peak) * 52
  const line = pts.map((p, i) => (i ? 'L' : 'M') + x(p.t).toFixed(1) + ' ' + y(p.density).toFixed(1)).join('')
  const mx = x(run.total)
  $('curve').innerHTML =
    '<defs><clipPath id="beat"><rect x="' + mx + '" y="0" width="' + (300 - mx) + '" height="60"/></clipPath></defs>' +
    '<path class="area" d="' + line + 'L300 58L0 58Z"/>' +
    '<path class="area mine" clip-path="url(#beat)" d="' + line + 'L300 58L0 58Z"/>' +
    '<path class="edge" d="' + line + '"/>' +
    '<line class="you" x1="' + mx + '" x2="' + mx + '" y1="0" y2="58"/>'
  $('field').classList.remove('in')
  void $('field').offsetWidth
  $('field').classList.add('in')
}
function hud() {
  const p = run.player
  $('time').textContent = run.total.toFixed(2) + ' s'
  $('stats').textContent =
    Math.max(0, Math.ceil(course.length + p.z)) +
    ' m to go' +
    (run.delta == null ? '' : '  /  ' + (run.delta > 0 ? '+' : '') + run.delta.toFixed(2))
  $('dial').classList.toggle('boost', run.frames < run.boostUntil)
  $('speed').textContent = Math.round(p.speed * 2.236936)
  $('zone').textContent = course.getZoneName(p.z)
  $('hint').textContent = course.hint ? course.hint(run) : course.getZoneName(p.z)
  $('flash').hidden = run.frames >= until
  edgeAudio.update(run)
}
function frame(now) {
  requestAnimationFrame(frame)
  if (now <= last) return
  const dt = (now - last) / 1000
  last = now
  if (state === 'finished' && now - finishedAt < 1600) {
    view.draw(run, 1, false, {}, Math.min(dt, 0.1))
    return
  }
  // The menu camera drifts slowly round the start gate while snow falls.
  if (state === 'menu') {
    if (!reduceMotion) view.draw(run, 0, true, { orbit: now / 1000 }, Math.min(dt, 0.1))
    return
  }
  if (state !== 'running') return
  if (dt > 1) {
    pause()
    return
  }
  view.adapt(dt)
  acc += dt
  const cues = {}
  while (acc >= tick && !run.done) {
    acc -= tick
    const ev = run.advance(controls.read(now - acc * 1000)),
      p = run.player
    ai?.tick()
    view.follow.advance(p, tick)
    cues.rebound ||= ev.rebound
    cues.boost ||= ev.boost
    cues.graze ||= ev.graze
    if (ev.boost) run.boostUntil = run.frames + 48
    if (ev.message) {
      $('flash').textContent = ev.message
      until = run.frames + 40
    }
    if (ev.spray) view.snow.emitSpray(...ev.spray)
    if (ev.rebound)
      view.snow.emitSpray(
        p.x,
        p.y,
        p.z,
        Math.sin(p.velAngle) * p.speed,
        -Math.cos(p.velAngle) * p.speed,
        1,
        true,
        true,
      )
    view.snow.addTrail(p.x, p.z, p.heading, p.grounded, run.frames - run.linkFrame < 14, p.technique)
    view.snow.updateParticles(tick)
  }
  view.draw(run, run.done ? 1 : acc / tick, false, cues, dt)
  hud()
  if (run.done) finish()
}
window.onhashchange = () => location.reload()
$('ai').title = 'Race ' + AI_NAME + ', an AI skier trained with reinforcement learning'
$('ai').onclick = () => setAi(!ai)
setAi(store.get('skiddle.ai') === true)
$('share').onclick = async () => {
  const url = location.protocol.startsWith('http') ? location.origin + location.pathname : ''
  const text = shareText(course, run, standing ?? { pct: $('pct').textContent }, url)
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text })
    else {
      await navigator.clipboard.writeText(text)
      $('share').textContent = 'Copied'
      setTimeout(() => ($('share').textContent = 'Share'), 1500)
    }
    telemetry.track('share', { course: course.courseId, tier })
  } catch {}
}
$('home').onclick = menu
$('pause').onclick = pause
$('retry').onclick = $('start').onclick = start
$('resume').onclick = resume
window.onblur = pause
document.onvisibilitychange = () => {
  if (document.hidden) pause()
}
window.onresize = () => {
  view.resize()
  view.draw(run, run.done ? 1 : acc / tick, state === 'menu')
}
telemetry.session()
menu()
requestAnimationFrame(frame)
requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('ready')))
