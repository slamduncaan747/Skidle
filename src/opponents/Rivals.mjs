// Rivals: today's other skiers, inside the game.
//
// - A daily board for the course: thirty skiers of every level, each with real
//   runs on the real physics (Field.mjs). It is worked out in idle moments the
//   first time the course is opened each day, then kept in localStorage.
//   Runs "happen" through the day (boardAt), so the board fills up.
// - On the menu, a small board: how many skiers today, the top three and you.
// - In a race, three of them ski alongside the player, live, in their own kit,
//   with name tags and a small standings box. Each one re-skis its board run
//   frame for frame, so the times you race are the times on the board.
// - At the finish, where your best ranks today.
//
// - Optionally an AI rival: a skier driven by the trained RL policy
//   (rl/policies/allround.json), racing live on the same physics.
//
// The game talks to this module through five calls (menu, start, tick,
// finish, setMode) and one World draw hook. Rivals start off; the menu's
// Rivals button, the URL (?rivals=3&ai=1) or admin.html turn them on.
import { createRider } from '../view/Rider.mjs'
import { createSnow } from '../view/Snow.mjs'
import { dailyFieldSteps, entryPersona, botRacer, visibleBoard, rankOn, pickRivals, localDay } from './Field.mjs'
import { Racer } from './Field.mjs'
import { PolicyDriver, loadPolicy } from './PolicyDriver.mjs'
import { outfitFor } from './Personas.mjs'
import { hashSeed, seededRandom } from './Random.mjs'
import { rivalsMode, rivalsCacheKey, RIVALS_AI_POLICY } from './Settings.mjs'

const RIVALS_OFF = Object.freeze({ menu() {}, start() {}, tick() {}, finish: () => '', setMode() {}, entries: null })

// The AI rival's name tag and kit.
const AI_RIVAL = Object.freeze({ name: 'Glider', region: 'AI', color: 0x7b5cff })

const rivalsStyle = `
.rival-tag{position:absolute;left:0;top:0;pointer-events:none;transform:translate(-50%,-100%);
  font:700 12px Arial,sans-serif;color:#fff;background:#101c3bd9;padding:3px 8px 3px 6px;border-radius:9px;
  white-space:nowrap;display:flex;align-items:center;gap:5px;will-change:transform}
.rival-tag i{width:9px;height:9px;border-radius:50%;box-shadow:0 0 0 1px #ffffff66}
.rival-tag small{display:inline;margin:0;opacity:.7;font-size:10px}
#rivalStand{position:absolute;left:3%;top:calc(5% + 112px);background:#101c3bf5;color:#fff;border-radius:5px 12px 12px 5px;
  padding:6px 10px;font-size:12px;text-align:left;min-width:150px;box-shadow:0 4px 0 #101c3b38}
#rivalStand div{display:flex;gap:7px;align-items:center;line-height:1.55}
#rivalStand b{width:12px;color:#41f5d4;font-size:inherit;margin:0}
#rivalStand i{width:8px;height:8px;border-radius:50%;flex:none}
#rivalStand span{color:inherit;flex:1;max-width:120px;overflow:hidden;text-overflow:ellipsis}
#rivalStand em{background:none;padding:0;font-size:11px;letter-spacing:0;color:#c7e6ff;font-style:normal}
#rivalStand .you{color:#ffe348}
#rivalBoard{margin-top:10px;padding:8px 12px;background:#ffffffd9;border-radius:15px;font-size:13px;text-align:left;
  box-shadow:0 4px 20px #20486a20}
#rivalBoard .head{font-size:11px;letter-spacing:2px;margin-bottom:3px;display:flex;justify-content:space-between}
#rivalBoard .head span{color:inherit;opacity:.6}
#rivalBoard .row{display:flex;gap:8px;line-height:1.55;align-items:baseline}
#rivalBoard .row b{width:30px;opacity:.55;font-size:13px;font-weight:700;margin:0}
#rivalBoard .row span{flex:1;color:inherit;overflow:hidden;text-overflow:ellipsis}
#rivalBoard .you{color:#ff5425}
#best[hidden]+#rivalBoard{display:none}
@media (max-height:700px){#rivalBoard .row.more{display:none}}
@media (pointer:coarse),(max-width:760px){#rivalStand{top:calc(5% + 92px);min-width:120px;font-size:11px}}
`

function rivalColor(n) {
  return '#' + n.toString(16).padStart(6, '0')
}

const rivalEscape = (text) => String(text).replace(/[&<>"]/g, (ch) => '&#' + ch.charCodeAt(0) + ';')

function rivalEl(tag, className, parent) {
  const el = document.createElement(tag)
  if (className) el.className = className
  parent?.appendChild(el)
  return el
}

/**
 * course: the level being raced. view: from world(). Returns the hooks the
 * game calls. Everything fails soft: no storage, no board, no rivals.
 */
export function createRivals(course, view, options = {}) {
  let storage = null
  try {
    storage = localStorage
  } catch {}
  if (!view?.scene || !view.hooks) return RIVALS_OFF
  const asked = rivalsMode(location.search, storage)
  let count = options.count ?? asked.count
  let ai = options.ai ?? asked.ai
  const date = localDay()
  const key = rivalsCacheKey(course, date)

  let entries = null
  let best = null
  let racers = []
  let shownAt = -1

  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: rivalsStyle }))
  const board = rivalEl('div', '', null)
  board.id = 'rivalBoard'
  board.hidden = true
  document.getElementById('best')?.after(board)
  const stand = rivalEl('div', '', document.getElementById('hud'))
  stand.id = 'rivalStand'
  stand.hidden = true

  // Board: from cache, or simulated a slice at a time so the menu stays smooth.
  // A cached board is trusted only if its leader still skis the same time:
  // if the physics or the bots change during the day, the board is rebuilt.
  try {
    entries = JSON.parse(storage?.getItem(key) ?? 'null')
  } catch {}
  if (!Array.isArray(entries) || !entries.length) entries = null
  let checked = false
  function build() {
    const steps = dailyFieldSteps(course, date, { ghosts: 0 })
    const slice = () => {
      const until = performance.now() + 12
      let step = steps.next()
      while (!step.done && performance.now() < until) step = steps.next()
      if (!step.done) return setTimeout(slice, 0)
      entries = step.value.map(({ splits, ghost, ...e }) => e)
      try {
        for (let i = storage.length - 1; i >= 0; i--) {
          const k = storage.key(i)
          if (k?.startsWith('skiddle.rivals.') && k !== key) storage.removeItem(k)
        }
        storage.setItem(key, JSON.stringify(entries))
      } catch {}
      renderBoard()
    }
    slice()
  }
  function stillTrue(entry) {
    try {
      const racer = botRacer(course, entryPersona(entry))
      while (!racer.run.done && racer.run.frames < 60 * 600) racer.tick()
      return racer.run.total === entry.total
    } catch {
      return false
    }
  }
  // Check (and if need be build) the board the first time rivals are on.
  function ensureBoard() {
    if (checked || count === 0) return
    checked = true
    setTimeout(() => {
      if (entries && stillTrue(entries[0])) return
      entries = null
      renderBoard()
      build()
    }, 60)
  }
  ensureBoard()

  // The AI rival: load the policy once, then ski it headless to know its time.
  // Greedy policies are deterministic, so the live run matches that time.
  let policy = null
  let aiTotal = null
  let aiLoading = false
  const aiLoadout = outfitFor(seededRandom(hashSeed(AI_RIVAL.name)), AI_RIVAL.color)
  function aiRacer() {
    return new Racer(course, new PolicyDriver(course, policy), { ...AI_RIVAL, kind: 'rl' })
  }
  function ensurePolicy() {
    if (!ai || policy || aiLoading) return
    aiLoading = true
    loadPolicy(options.policy ?? RIVALS_AI_POLICY)
      .then((p) => {
        policy = p
        const racer = aiRacer()
        while (!racer.run.done && racer.run.frames < 60 * 600) racer.tick()
        aiTotal = racer.run.done ? racer.run.total : null
      })
      .catch((err) => {
        policy = null
        console.warn('AI rival unavailable:', err.message)
      })
  }
  ensurePolicy()

  function renderBoard() {
    if (count === 0) return void (board.hidden = true)
    board.hidden = false
    if (!entries) {
      board.innerHTML = '<div class="head"><span>TODAY</span><span>loading…</span></div>'
      return
    }
    const shown = visibleBoard(entries)
    const rows = shown.slice(0, 3).map((e) => ({ name: e.name, total: e.total, rank: shown.indexOf(e) + 1 }))
    let you = null
    if (best) {
      const r = rankOn(shown, best.total)
      you = { name: 'You', total: best.total, rank: r.rank, you: true }
      if (r.rank <= rows.length) rows.splice(r.rank - 1, 0, you)
      else rows.push(you)
      if (rows.length > 3 && !rows[3].you) rows.pop()
    }
    const head = `<div class="head"><span>TODAY</span><span>${shown.length + (best ? 1 : 0)} skiers</span></div>`
    board.innerHTML =
      head +
      rows
        .map(
          (r, i) =>
            `<div class="row${r.you ? ' you' : ''}${i > 0 && !r.you ? ' more' : ''}"><b>#${r.rank}</b><span>${rivalEscape(r.name)}</span>${r.total.toFixed(2)} s</div>`,
        )
        .join('')
  }

  // Riders, tags and snow trails are made once and reused between races.
  const pool = []
  function slot(i, loadout) {
    if (!pool[i])
      pool[i] = {
        model: createRider(view.scene, loadout),
        snow: createSnow(view.scene, course),
        tag: rivalEl('div', 'rival-tag', document.getElementById('hud')),
      }
    else pool[i].model.dress(loadout)
    return pool[i]
  }
  function clearRacers() {
    for (const r of racers) {
      r.model.root.visible = false
      r.tag.hidden = true
      r.snow.reset()
    }
    racers = []
    stand.hidden = true
  }
  function start(currentBest) {
    best = currentBest ?? best
    clearRacers()
    const picks = entries && count > 0 ? pickRivals(visibleBoard(entries), best, count) : []
    racers = picks.map((e, i) => {
      const racer = botRacer(course, entryPersona(e))
      const { model, snow, tag } = slot(i, e.loadout)
      model.reset()
      tag.innerHTML = `<i style="background:${rivalColor(e.color)}"></i>${rivalEscape(e.name)} <small>${rivalEscape(e.region)}</small>`
      tag.hidden = true
      return { entry: e, racer, model, tag, snow, prev: snapshot(racer.player), state: {}, doneFor: 0 }
    })
    if (ai && policy) {
      const racer = aiRacer()
      const { model, snow, tag } = slot(racers.length, aiLoadout)
      model.reset()
      tag.innerHTML = `<i style="background:${rivalColor(AI_RIVAL.color)}"></i>${AI_RIVAL.name} <small>AI</small>`
      tag.hidden = true
      const entry = { ...AI_RIVAL, total: aiTotal ?? Infinity, ai: true }
      racers.push({ entry, racer, model, tag, snow, prev: snapshot(racer.player), state: {}, doneFor: 0 })
    }
    stand.hidden = !racers.length
    shownAt = -1
  }
  const snapshot = (p) => ({ x: p.x, y: p.y, z: p.z, heading: p.heading })

  // One 60 Hz step, right after the player's.
  function tick() {
    for (const r of racers) {
      const p = r.racer.player
      r.prev = snapshot(p)
      if (r.racer.run.done) {
        r.doneFor++
        continue
      }
      const ev = r.racer.tick()
      r.cues = { rebound: r.cues?.rebound || ev.rebound, boost: r.cues?.boost || ev.boost, graze: r.cues?.graze || ev.graze }
      if (ev.spray) r.snow.emitSpray(...ev.spray)
      r.snow.addTrail(p.x, p.z, p.heading, p.grounded, false, p.technique)
      r.snow.updateParticles(1 / 60)
    }
  }

  // World draw hook: pose each rival between its last two ticks, place tags.
  view.hooks.push(({ camera, run, alpha, intro, dt, pose }) => {
    const live = !intro && racers.length
    const me = run.player
    camera.updateMatrixWorld()
    const placed = []
    const byDistance = [...racers].sort((a, b) => Math.abs(a.racer.player.z - me.z) - Math.abs(b.racer.player.z - me.z))
    for (const r of byDistance) {
      const p = r.racer.player
      const s = Object.assign(r.state, p)
      for (const k of ['x', 'y', 'z', 'heading']) s[k] = r.prev[k] + (p[k] - r.prev[k]) * alpha
      const near = Math.hypot(s.x - me.x, s.z - me.z) < 1.1
      const visible = live && !near && r.doneFor < 150
      r.model.root.visible = visible
      if (visible) {
        const phase = r.racer.run.done ? 'finish' : r.racer.run.frames < 45 ? 'push' : 'race'
        pose(r.model, s, r.cues ?? {}, phase, dt)
        r.cues = {}
      }
      placeTag(r, s, camera, visible && Math.abs(s.z - me.z) < 140, placed)
    }
    if (live && run.frames !== shownAt && run.frames % 6 === 0) standings(run)
  })

  const projected = new THREE.Vector3()
  function placeTag(r, s, camera, show, placed) {
    if (!show) return void (r.tag.hidden = true)
    projected.set(s.x, s.y + 1.95, s.z).project(camera)
    if (projected.z > 1 || Math.abs(projected.x) > 1.1 || Math.abs(projected.y) > 1.1) return void (r.tag.hidden = true)
    r.tag.hidden = false
    const x = ((projected.x + 1) / 2) * innerWidth,
      w = 40 + 7 * r.entry.name.length
    let y = ((1 - projected.y) / 2) * innerHeight
    // Riders in a pack: stack their tags instead of piling them up.
    while (placed.some((b) => Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < 22)) y -= 22
    placed.push({ x, y, w })
    r.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`
  }

  // Live order: finishers by time, everyone else by how far down they are.
  function standings(run) {
    shownAt = run.frames
    const rows = [
      { name: 'You', you: true, done: run.done, total: run.total, d: -run.player.z },
      ...racers.map((r) => ({
        name: r.entry.ai ? r.entry.name + ' · AI' : r.entry.name,
        color: r.entry.color,
        done: r.racer.run.done,
        total: r.racer.run.total,
        d: -r.racer.player.z,
      })),
    ]
    rows.sort((a, b) => (a.done && b.done ? a.total - b.total : a.done ? -1 : b.done ? 1 : b.d - a.d))
    stand.innerHTML = rows
      .map(
        (r, i) =>
          `<div class="${r.you ? 'you' : ''}"><b>${i + 1}</b><i style="background:${r.you ? '#ffe348' : rivalColor(r.color)}"></i><span>${rivalEscape(r.name)}</span>${r.done ? `<em>${r.total.toFixed(2)}</em>` : ''}</div>`,
      )
      .join('')
  }

  return {
    // Back on the menu: refresh the board, clear the hill.
    menu(currentBest) {
      best = currentBest ?? best
      clearRacers()
      renderBoard()
    },
    // A race starts: pick rivals and line them up with the player.
    start,
    tick,
    // The player crossed the line: a line of text for the result card.
    finish(run, currentBest) {
      best = currentBest ?? best
      const beat = racers.filter((r) => run.total < r.entry.total).length
      const versus = racers.length ? 'beat ' + beat + '/' + racers.length + (racers.length === 1 ? ' rival' : ' rivals') : ''
      if (!entries || count === 0) return versus
      const today = rankOn(visibleBoard(entries), best.total)
      return 'Today  #' + today.rank + ' of ' + today.of + (versus ? '  ·  ' + versus : '')
    },
    // The menu's Rivals button: { count, ai }. Takes effect at the next start.
    setMode(mode) {
      count = mode.count
      ai = mode.ai
      ensureBoard()
      ensurePolicy()
      renderBoard()
    },
    get entries() {
      return entries
    },
  }
}
