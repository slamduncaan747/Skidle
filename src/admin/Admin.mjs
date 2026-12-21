// admin.html: tools for the people who run Skiddle. Nothing here changes the
// game for players. It simulates in this browser and saves only to it.
import {
  COURSE_NAMES,
  dailySchedule,
  courseStats,
  summarize,
  botLabSteps,
  evaluateSteps,
  raceSteps,
  trainCommand,
  runCommands,
  arenaUrl,
  parseProgress,
  storageReport,
} from './AdminTools.mjs'
import { courseByName } from '../opponents/Courses.mjs'
import { dailyFieldSteps, localDay } from '../opponents/Field.mjs'
import { makePersona } from '../opponents/Personas.mjs'
import { checkPolicy, loadPolicy, LOCAL_POLICY_PREFIX } from '../opponents/PolicyDriver.mjs'
import { OBS_VERSION } from '../opponents/Observation.mjs'
import { RIVALS_SETTING_KEY, RIVALS_AI_KEY, rivalsWanted, aiWanted, rivalsCacheKey } from '../opponents/Settings.mjs'
import { renderPlayers, renderVideos } from './Studio.mjs'

// ---- small helpers ------------------------------------------------------------
let storage = null
try {
  storage = localStorage
} catch {}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—')
const pct = (v) => (Number.isFinite(v) ? (v * 100).toFixed(1) + '%' : '—')
const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0')
const today = () => localDay()

function el(html) {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild
}

function stat(label, value) {
  return `<div class="stat"><b>${value}</b><small>${esc(label)}</small></div>`
}

// cols: [{ label, num, html: (row) => html, text: (row) => text }]
function table(cols, rows, rowClass = () => '') {
  const head = cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')
  const body = rows
    .map(
      (r) =>
        `<tr class="${rowClass(r)}">${cols
          .map((c) => `<td class="${c.num ? 'num' : ''}">${c.html ? c.html(r) : esc(c.text(r))}</td>`)
          .join('')}</tr>`,
    )
    .join('')
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`
}

function download(name, text, type = 'application/json') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const t = Object.assign(document.createElement('textarea'), { value: text })
    document.body.append(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
  if (button) {
    const was = button.textContent
    button.textContent = 'Copied'
    setTimeout(() => (button.textContent = was), 1200)
  }
}

function commandBlock(text) {
  const node = el(`<div class="cmd"><pre></pre><button type="button">Copy</button></div>`)
  node.querySelector('pre').textContent = text
  node.querySelector('button').onclick = (e) => copy(text, e.target)
  return node
}

// A course from a name typed in a form: 'daily' means the daily track of `date`.
function courseFor(name, date = today()) {
  const n = (name || 'daily').trim()
  return courseByName(n === 'daily' ? 'daily:' + date : n)
}

// Run a generator in short slices so the page stays responsive. Starting a new
// job under the same name cancels the old one.
const jobs = {}
async function runJob(name, gen, total, onProgress) {
  const token = {}
  jobs[name] = token
  let step = gen.next()
  while (!step.done) {
    const until = performance.now() + 14
    while (!step.done && performance.now() < until) step = gen.next()
    onProgress?.(step.done ? total : step.value, total)
    await new Promise((r) => setTimeout(r, 0))
    if (jobs[name] !== token) throw new Error('cancelled')
  }
  onProgress?.(total, total)
  return step.value
}

function progressUI(node) {
  const bar = node.querySelector('progress'),
    status = node.querySelector('.status')
  return {
    start(text) {
      bar.hidden = false
      bar.value = 0
      status.textContent = text
    },
    update(done, total) {
      bar.max = total
      bar.value = done
    },
    end(text) {
      bar.hidden = true
      status.textContent = text
    },
  }
}

function routeText(route) {
  return route?.length ? route.join(' + ') : 'main'
}

// ---- policies -----------------------------------------------------------------
const REPO_POLICIES = ['rl/policies/allround.json', 'rl/policies/sprint.json']
const policyCache = new Map()
const policyState = { selected: REPO_POLICIES[0] }

function localPolicyRefs() {
  const out = []
  for (let i = 0; i < (storage?.length ?? 0); i++) {
    const k = storage.key(i)
    if (k?.startsWith(LOCAL_POLICY_PREFIX)) out.push('local:' + k.slice(LOCAL_POLICY_PREFIX.length))
  }
  return out.sort()
}
const allPolicyRefs = () => [...REPO_POLICIES, ...localPolicyRefs()]
const policyLabel = (ref) => (ref.startsWith('local:') ? ref.slice(6) : ref.split('/').pop().replace(/\.json$/, ''))
// In pickers, where a repo policy and an upload can share a name.
const policyTitle = (ref) => policyLabel(ref) + (ref.startsWith('local:') ? ' (this browser)' : '')

async function getPolicy(ref) {
  if (!policyCache.has(ref)) policyCache.set(ref, await loadPolicy(ref, storage))
  return policyCache.get(ref)
}
function policiesChanged() {
  document.dispatchEvent(new Event('policies-changed'))
}

// ---- tabs ---------------------------------------------------------------------
const TABS = [
  ['today', 'Today', renderToday],
  ['videos', 'Videos', renderVideos],
  ['players', 'Players', renderPlayers],
  ['board', 'Daily boards', renderBoard],
  ['bots', 'Bot lab', renderBots],
  ['rl', 'RL policies', renderPolicies],
  ['train', 'Training', renderTraining],
  ['arena', 'Arena', renderArena],
  ['browser', 'This browser', renderBrowser],
]
const panes = {}
const pageEl = document.getElementById('page')

function show() {
  const [name, query] = (location.hash.slice(1) || 'today').split('?')
  const tab = TABS.find((t) => t[0] === name) ?? TABS[0]
  for (const a of document.querySelectorAll('#tabs a')) a.classList.toggle('on', a.dataset.tab === tab[0])
  if (!panes[tab[0]]) {
    panes[tab[0]] = el('<section></section>')
    pageEl.append(panes[tab[0]])
    tab[2](panes[tab[0]])
  }
  for (const [k, pane] of Object.entries(panes)) pane.hidden = k !== tab[0]
  panes[tab[0]].dispatchEvent(new CustomEvent('shown', { detail: new URLSearchParams(query ?? '') }))
}

function boot() {
  const nav = document.getElementById('tabs')
  for (const [name, label] of TABS) nav.append(el(`<a href="#${name}" data-tab="${name}">${esc(label)}</a>`))
  const list = document.getElementById('course-list')
  for (const n of ['daily', ...COURSE_NAMES, 'trail:1', 'training:1']) list.append(el(`<option value="${esc(n)}"></option>`))
  addEventListener('hashchange', show)
  show()
}

// ---- Today --------------------------------------------------------------------
function renderToday(pane) {
  const start = new Date()
  start.setDate(start.getDate() - 2)
  const days = dailySchedule(start, 21)
  const now = days.find((d) => d.date === today())
  const course = courseFor('daily')
  const s = courseStats(course)
  pane.innerHTML = `
    <h2>Today: day ${now.number}, ${esc(now.name)}${now.mirrored ? ' (mirrored)' : ''}</h2>
    <p class="lead">Players get the plain game. Bots, boards and policies live on this page. Rivals show in the game
      only in a browser that turns them on under <a href="#browser">This browser</a>, or with <code>?rivals=3</code> in the URL.</p>
    <div class="card">
      <div class="stats">
        ${stat('metres', s.length)}${stat('gates', s.gates)}${stat('branches', s.branches)}${stat('bonus gates', s.bonus)}
        ${stat('mogul fields', s.moguls)}${stat('kickers', s.kickers)}${stat('side hits', s.sideHits)}${stat('gap jumps', s.gaps)}
        ${stat('cliff drops', s.drops)}${stat('trees', s.trees)}
      </div>
      <div class="row">
        <a class="button" href="index.html" target="_blank" rel="noopener">Play today ↗</a>
        <a class="button" href="index.html?rivals=3" target="_blank" rel="noopener">Play with 3 rivals ↗</a>
        <a class="button" href="${esc(arenaUrl({ course: 'daily' }))}" target="_blank" rel="noopener">Arena: today's top 7 ↗</a>
        <a class="button" href="#board?date=${today()}">Today's board</a>
      </div>
    </div>
    <div class="card"><h3>Schedule</h3><p>The rotation runs every track in order, mirrored on every other lap.</p><div class="sched"></div></div>`
  const rows = days.map((d) => ({ ...d, ...courseStats(courseByName(d.course)) }))
  pane.querySelector('.sched').innerHTML = table(
    [
      { label: 'Date', text: (r) => r.date + (r.date === today() ? '  (today)' : '') },
      { label: 'Day', num: true, text: (r) => r.number },
      { label: 'Track', text: (r) => r.name.replace(' (mirror)', '') },
      { label: 'Direction', text: (r) => (r.mirrored ? 'mirrored' : 'normal') },
      { label: 'Length', num: true, text: (r) => r.length + ' m' },
      { label: 'Gates', num: true, text: (r) => r.gates },
      { label: 'Branches', num: true, text: (r) => r.branches },
      { label: 'Bonus', num: true, text: (r) => r.bonus },
      { label: 'Moguls', num: true, text: (r) => r.moguls },
      {
        label: '',
        html: (r) =>
          `<a href="#board?date=${r.date}">Board</a> · <a href="${esc(arenaUrl({ course: 'daily:' + r.date, seed: r.date }))}" target="_blank" rel="noopener">Arena ↗</a>`,
      },
    ],
    rows,
    (r) => (r.date === today() ? 'today' : ''),
  )
}

// ---- Daily boards ---------------------------------------------------------------
function renderBoard(pane) {
  pane.innerHTML = `
    <h2>Daily boards</h2>
    <p class="lead">The board the game builds when rivals are on: thirty bots with up to three real attempts each on the
      real physics. Same date and course, same board, every time.</p>
    <div class="card">
      <form>
        <label>Date<input type="date" name="date" required /></label>
        <label>Course<input name="course" list="course-list" value="daily" title="daily = that day's track" /></label>
        <label>Skiers<input type="number" name="count" min="5" max="200" value="30" /></label>
        <label>Attempts<input type="number" name="attempts" min="1" max="10" value="3" /></label>
        <button class="primary">Simulate</button>
        <progress hidden></progress><span class="status"></span>
      </form>
      <div class="out"></div>
    </div>`
  const form = pane.querySelector('form'),
    out = pane.querySelector('.out'),
    ui = progressUI(form)
  form.date.value = today()
  let last = null
  async function simulate() {
    let course
    try {
      course = courseFor(form.course.value, form.date.value)
    } catch (err) {
      return ui.end(err.message)
    }
    const count = Math.max(5, Math.min(200, Number(form.count.value) || 30))
    const attempts = Math.max(1, Math.min(10, Number(form.attempts.value) || 3))
    ui.start('Simulating ' + course.name + '…')
    out.innerHTML = ''
    const t0 = performance.now()
    try {
      const entries = await runJob('board', dailyFieldSteps(course, form.date.value, { count, attempts, ghosts: 0 }), count, ui.update)
      last = { course, date: form.date.value, entries: entries.map(({ ghost, splits, ...e }) => e) }
      ui.end(`${count} skiers in ${((performance.now() - t0) / 1000).toFixed(1)} s`)
      drawBoard()
    } catch (err) {
      if (err.message !== 'cancelled') ui.end(err.message)
    }
  }
  function drawBoard() {
    const { course, date, entries } = last
    const bonusOf = (e) => Math.round(e.time + e.penalty - e.total)
    const sum = summarize(entries.map((e) => ({ ...e, misses: e.penalty / 2, bonus: bonusOf(e), mph: 0 })))
    const cached = storage?.getItem(rivalsCacheKey(course, date))
    out.innerHTML = `
      <div class="stats">
        ${stat('skiers', entries.length)}${stat('finished', pct(sum.finished))}${stat('best', fmt(sum.best) + ' s')}
        ${stat('median', fmt(sum.median) + ' s')}${course.gates.length ? stat('gates missed', pct(sum.missRate)) : ''}${stat('tree & rock hits / skier', fmt(sum.hits, 1))}${stat('bonus / skier', fmt(sum.bonus, 1))}
      </div>
      <div class="row">
        <button type="button" data-a="json">Download JSON</button>
        <button type="button" data-a="csv">Download CSV</button>
        <a class="button" target="_blank" rel="noopener" href="${esc(arenaUrl({ course: course.daily ? 'daily:' + date : form.course.value.trim(), seed: date }))}">Arena: top 7 ↗</a>
        <a class="button" target="_blank" rel="noopener" href="${esc(arenaUrl({ course: course.daily ? 'daily:' + date : form.course.value.trim(), seed: date, field: 'spread', bots: 8 }))}">Arena: spread of 8 ↗</a>
        <span class="muted">${esc(course.name)} · ${date}${cached ? ' · cached in this browser' : ''}</span>
      </div>
      ${table(
        [
          { label: '#', num: true, text: (e) => e.rank },
          { label: 'Name', html: (e) => `<span class="dot" style="background:${hex(e.color)}"></span>${esc(e.name)}` },
          { label: 'Region', text: (e) => e.region },
          { label: 'Skill', num: true, text: (e) => fmt(e.skill) },
          { label: 'Total', num: true, text: (e) => fmt(e.total) },
          { label: 'Time', num: true, text: (e) => fmt(e.time) },
          { label: 'Missed', num: true, text: (e) => e.penalty / 2 },
          { label: 'Hits', num: true, text: (e) => e.hits ?? '' },
          { label: 'Bonus', num: true, text: bonusOf },
          { label: 'Tries', num: true, text: (e) => e.attempts },
          { label: 'Route', text: (e) => routeText(e.route) },
          { label: 'Played', text: (e) => new Date(e.playedAt).toTimeString().slice(0, 5) },
        ],
        entries,
      )}`
    out.querySelector('[data-a=json]').onclick = () =>
      download(`board-${course.recordKey ?? course.name}-${date}.json`, JSON.stringify(entries, null, 1))
    out.querySelector('[data-a=csv]').onclick = () => {
      const cols = ['rank', 'name', 'region', 'skill', 'total', 'time', 'penalty', 'attempts', 'route', 'playedAt', 'seed']
      const lines = entries.map((e) => cols.map((c) => JSON.stringify(Array.isArray(e[c]) ? e[c].join('+') : e[c])).join(','))
      download(`board-${course.recordKey ?? course.name}-${date}.csv`, [cols.join(','), ...lines].join('\n'), 'text/csv')
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    simulate()
  }
  pane.addEventListener('shown', (e) => {
    const date = e.detail.get('date')
    if (date && (date !== form.date.value || !last)) {
      form.date.value = date
      form.course.value = 'daily'
      simulate()
    } else if (!last && !jobs.board) simulate()
  })
}

// ---- Bot lab ------------------------------------------------------------------
function renderBots(pane) {
  pane.innerHTML = `
    <h2>Bot lab</h2>
    <p class="lead">Scripted skiers press the same keys as a player on the same physics. Skill sets reaction time,
      tap rate, line, technique and how often they blow a gate.</p>
    <div class="card">
      <h3>Run a group</h3>
      <form class="lab">
        <label>Course<input name="course" list="course-list" value="daily" /></label>
        <label>Skill <output>0.70</output><input type="range" name="skill" min="0" max="1" step="0.05" value="0.7" /></label>
        <label>Bots<input type="number" name="count" min="1" max="100" value="12" /></label>
        <label>Seed<input type="number" name="seed" min="1" value="1" /></label>
        <label>Route<select name="route"><option value="auto">Their own choice</option><option value="main">Main lane only</option><option value="all">Every branch</option></select></label>
        <label class="check"><input type="checkbox" name="mistakes" checked /> Mistakes</label>
        <button class="primary">Run</button>
        <progress hidden></progress><span class="status"></span>
      </form>
      <div class="out"></div>
    </div>
    <div class="card">
      <h3>Skill sweep</h3>
      <p>Median times by skill, as in the table in src/opponents/README.md.</p>
      <form class="sweep">
        <label>Course<input name="course" list="course-list" value="daily" /></label>
        <label>Bots per level<input type="number" name="count" min="1" max="50" value="12" /></label>
        <button class="primary">Sweep</button>
        <progress hidden></progress><span class="status"></span>
      </form>
      <div class="out"></div>
    </div>
    <div class="card">
      <h3>Persona</h3>
      <form class="persona">
        <label>Seed<input type="number" name="seed" min="1" value="42" /></label>
        <label>Skill<input type="number" name="skill" min="0" max="1" step="0.05" value="0.7" /></label>
        <button class="primary">Show</button>
      </form>
      <pre class="out" hidden></pre>
    </div>`
  const lab = pane.querySelector('.lab'),
    labOut = lab.nextElementSibling,
    labUI = progressUI(lab)
  lab.skill.oninput = () => (lab.querySelector('output').textContent = Number(lab.skill.value).toFixed(2))
  lab.onsubmit = async (e) => {
    e.preventDefault()
    let course
    try {
      course = courseFor(lab.course.value)
    } catch (err) {
      return labUI.end(err.message)
    }
    const count = Math.max(1, Math.min(100, Number(lab.count.value) || 12))
    const branches = (course.lanes ?? []).slice(1)
    const take =
      lab.route.value === 'main'
        ? []
        : lab.route.value === 'all'
          ? branches.filter((l, k) => branches.slice(0, k).every((o) => o.to < l.from || l.to < o.from)).map((l) => l.id)
          : undefined
    labUI.start('Running…')
    try {
      const rows = await runJob(
        'lab',
        botLabSteps(course, { skill: Number(lab.skill.value), count, seed: Number(lab.seed.value) || 1, mistakes: lab.mistakes.checked, take }),
        count,
        labUI.update,
      )
      labUI.end(course.name)
      const s = summarize(rows)
      labOut.innerHTML = `
        <div class="stats">${stat('finished', pct(s.finished))}${stat('best', fmt(s.best) + ' s')}${stat('median', fmt(s.median) + ' s')}
          ${course.gates.length ? stat('gates missed', pct(s.missRate)) : ''}${stat('tree & rock hits / run', fmt(s.hits, 1))}${stat('bonus / run', fmt(s.bonus, 1))}${stat('average mph', fmt(s.mph, 1))}</div>
        ${table(
          [
            { label: 'Name', text: (r) => r.name },
            { label: 'Total', num: true, text: (r) => (r.finished ? fmt(r.total) : 'DNF') },
            { label: 'Time', num: true, text: (r) => fmt(r.time) },
            { label: 'Missed', num: true, text: (r) => r.misses },
            { label: 'Hits', num: true, text: (r) => r.hits },
            { label: 'Bonus', num: true, text: (r) => r.bonus },
            { label: 'Top mph', num: true, text: (r) => Math.round(r.peak) },
            { label: 'Route', text: (r) => routeText(r.route) },
            { label: 'Links turns', text: (r) => (r.traits.links ? 'yes' : 'no') },
            { label: 'Moguls', text: (r) => (r.traits.bumps ? 'stands up' : 'tucks') },
            { label: 'Bonus gates', text: (r) => (r.traits.bonus ? 'chases' : 'ignores') },
            { label: 'Tap / lag', text: (r) => r.traits.interval + ' / ' + r.traits.delay + ' ticks' },
            { label: 'Mistake rate', num: true, text: (r) => pct(r.traits.mistakeRate) },
            { label: 'Seed', num: true, text: (r) => r.seed },
          ],
          rows,
        )}`
    } catch (err) {
      if (err.message !== 'cancelled') labUI.end(err.message)
    }
  }

  const sweep = pane.querySelector('.sweep'),
    sweepOut = sweep.nextElementSibling,
    sweepUI = progressUI(sweep)
  sweep.onsubmit = async (e) => {
    e.preventDefault()
    let course
    try {
      course = courseFor(sweep.course.value)
    } catch (err) {
      return sweepUI.end(err.message)
    }
    const count = Math.max(1, Math.min(50, Number(sweep.count.value) || 12))
    const skills = [1, 0.8, 0.6, 0.4, 0.2, 0]
    function* all() {
      const out = []
      for (const [i, skill] of skills.entries()) {
        const steps = botLabSteps(course, { skill, count, seed: 500 })
        let s = steps.next()
        while (!s.done) {
          yield i * count + s.value
          s = steps.next()
        }
        out.push({ skill, ...summarize(s.value) })
      }
      return out
    }
    sweepUI.start('Sweeping…')
    try {
      const rows = await runJob('sweep', all(), skills.length * count, sweepUI.update)
      sweepUI.end(course.name)
      sweepOut.innerHTML = table(
        [
          { label: 'Skill', text: (r) => fmt(r.skill, 1) },
          { label: 'Median', num: true, text: (r) => fmt(r.median) + ' s' },
          { label: 'Best', num: true, text: (r) => fmt(r.best) + ' s' },
          { label: 'Gates missed', num: true, text: (r) => pct(r.missRate) },
          { label: 'Hits / run', num: true, text: (r) => fmt(r.hits, 1) },
          { label: 'Finished', num: true, text: (r) => pct(r.finished) },
          { label: 'Bonus / run', num: true, text: (r) => fmt(r.bonus, 1) },
        ],
        rows,
      )
    } catch (err) {
      if (err.message !== 'cancelled') sweepUI.end(err.message)
    }
  }

  const persona = pane.querySelector('.persona'),
    personaOut = persona.nextElementSibling
  persona.onsubmit = (e) => {
    e.preventDefault()
    const p = makePersona(Number(persona.seed.value) || 1, Number(persona.skill.value) || 0)
    personaOut.hidden = false
    personaOut.textContent = JSON.stringify(p, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v), 2)
  }
}

// ---- RL policies --------------------------------------------------------------
function renderPolicies(pane) {
  pane.innerHTML = `
    <h2>RL policies</h2>
    <p class="lead">Policies trained with <code>rl/train.py</code>. The two in the repo are always here. Add your own
      <code>rl/runs/&lt;name&gt;/policy.json</code> to keep it in this browser, then evaluate it, race it or watch it in the arena.</p>
    <div class="grid">
      <div class="card">
        <h3>Policies</h3>
        <div class="row"><label>Add policy files<input type="file" accept=".json,application/json" multiple /></label><span class="status up"></span></div>
        <div class="list"></div>
      </div>
      <div class="card">
        <h3>Training curves</h3>
        <p>Open <code>rl/runs/&lt;name&gt;/progress.csv</code> from a run, finished or still going.</p>
        <div class="row"><label>progress.csv<input type="file" accept=".csv,text/csv" class="csv" /></label></div>
        <div class="charts"></div>
      </div>
    </div>
    <div class="card">
      <h3>Evaluate</h3>
      <p>Greedy runs, as <code>rl/evaluate.py</code>: one per course, plus procedural tracks it cannot have trained on.</p>
      <form class="eval">
        <div class="courses"></div>
        <div class="row">
          <button type="button" data-set="all">All</button><button type="button" data-set="daily">Daily tracks</button><button type="button" data-set="none">None</button>
        </div>
        <div class="row">
          <label>Policy<select name="policy"></select></label>
          <label>Unseen tracks<input type="number" name="unseen" min="0" max="200" value="10" /></label>
          <label>Kind<select name="kind"><option value="trail">trail (daily-style)</option><option value="training">training (slalom)</option></select></label>
          <button class="primary">Evaluate</button>
          <progress hidden></progress><span class="status"></span>
        </div>
      </form>
      <div class="out"></div>
    </div>
    <div class="card">
      <h3>Race against bots</h3>
      <form class="race">
        <label>Course<input name="course" list="course-list" value="daily" /></label>
        <label>Bots<input type="number" name="bots" min="0" max="100" value="20" /></label>
        <label>Field seed<input name="seed" value="${today()}" /></label>
        <div class="entrants row"></div>
        <button class="primary">Race</button>
        <progress hidden></progress><span class="status"></span>
      </form>
      <div class="out"></div>
    </div>`

  // Policy list
  const list = pane.querySelector('.list'),
    upStatus = pane.querySelector('.up')
  let drawing = 0
  async function drawList() {
    const pass = ++drawing
    list.innerHTML = ''
    for (const ref of allPolicyRefs()) {
      if (pass !== drawing) return
      const card = el(`<div class="policy${ref === policyState.selected ? ' on' : ''}"><header><b>${esc(policyLabel(ref))}</b></header><p>Loading…</p></div>`)
      list.append(card)
      let policy = null,
        problem = ''
      try {
        policy = await getPolicy(ref)
        checkPolicy(policy)
      } catch (err) {
        problem = err.message
      }
      if (pass !== drawing) return
      const m = policy?.meta ?? {}
      const head = card.querySelector('header')
      head.insertAdjacentHTML(
        'beforeend',
        `<span class="tag">${ref.startsWith('local:') ? 'this browser' : 'repo'}</span>` +
          (problem ? `<span class="bad">✗ ${esc(problem)}</span>` : `<span class="ok">✓ obs v${OBS_VERSION}</span>`),
      )
      const actions = el('<span></span>')
      if (!problem) {
        actions.append(el(`<button type="button" data-a="pick">${ref === policyState.selected ? 'Selected' : 'Select'}</button>`))
        actions.append(el(`<a class="button" target="_blank" rel="noopener" href="${esc(arenaUrl({ course: 'daily', bots: 6, policies: [ref] }))}">Arena ↗</a>`))
      }
      if (ref.startsWith('local:')) {
        actions.append(el('<button type="button" data-a="save">Download</button>'))
        actions.append(el('<button type="button" class="danger" data-a="drop">Remove</button>'))
      }
      head.append(actions)
      card.querySelector('p').innerHTML = policy
        ? [
            m.trained_steps ? `${(m.trained_steps / 1e6).toFixed(1)}M steps` : '',
            m.demos != null ? `${m.demos} demos` : '',
            m.strict != null ? `strict ${m.strict}` : '',
            m.hidden ? `layers ${m.hidden.join ? m.hidden.join('×') : m.hidden}` : '',
            m.courses ? `courses: ${esc(m.courses)}` : '',
            m.note ? esc(m.note) : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : ''
      if (m.command) card.append(commandBlock(m.command))
      // A fine-tune also names the run it started from.
      if (m.base?.command) {
        card.append(el(`<p class="muted">Fine-tuned from: ${esc(m.base.note ?? 'an earlier run')}</p>`))
        card.append(commandBlock(m.base.command))
      }
      card.onclick = (e) => {
        const a = e.target.dataset?.a
        if (a === 'pick') {
          policyState.selected = ref
          policiesChanged()
        } else if (a === 'save') download(policyLabel(ref) + '.json', storage.getItem(LOCAL_POLICY_PREFIX + ref.slice(6)))
        else if (a === 'drop' && confirm('Remove ' + policyLabel(ref) + ' from this browser?')) {
          storage.removeItem(LOCAL_POLICY_PREFIX + ref.slice(6))
          policyCache.delete(ref)
          if (policyState.selected === ref) policyState.selected = REPO_POLICIES[0]
          policiesChanged()
        }
      }
    }
  }
  pane.querySelector('input[type=file]:not(.csv)').onchange = async (e) => {
    const added = []
    for (const file of e.target.files) {
      try {
        const text = await file.text()
        const policy = checkPolicy(JSON.parse(text))
        let name = (policy.meta?.name || file.name.replace(/\.json$/, '')).replace(/[^\w.-]+/g, '-')
        if (name === 'policy' || name === 'best') name = file.name.replace(/\.json$/, '')
        storage.setItem(LOCAL_POLICY_PREFIX + name, text)
        policyCache.delete('local:' + name)
        policyState.selected = 'local:' + name
        added.push(name)
      } catch (err) {
        upStatus.innerHTML = `<span class="bad">${esc(file.name)}: ${esc(err.name === 'QuotaExceededError' ? 'browser storage is full: remove a policy first' : err.message)}</span>`
        return
      }
    }
    e.target.value = ''
    upStatus.textContent = added.length ? 'Added ' + added.join(', ') : ''
    policiesChanged()
  }

  // Training curves
  pane.querySelector('input.csv').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    drawCharts(pane.querySelector('.charts'), parseProgress(await file.text()), file.name)
  }

  // Evaluate
  const evalForm = pane.querySelector('.eval'),
    evalOut = evalForm.nextElementSibling,
    evalUI = progressUI(evalForm)
  const boxes = evalForm.querySelector('.courses')
  for (const n of COURSE_NAMES) boxes.append(el(`<label class="check"><input type="checkbox" value="${esc(n)}" checked /> ${esc(n)}</label>`))
  evalForm.querySelectorAll('[data-set]').forEach(
    (b) =>
      (b.onclick = () => {
        for (const box of boxes.querySelectorAll('input'))
          box.checked = b.dataset.set === 'all' || (b.dataset.set === 'daily' && !['comet', 'sunridge', 'sprint'].includes(box.value))
      }),
  )
  function fillPolicySelect() {
    const sel = evalForm.policy
    sel.innerHTML = allPolicyRefs()
      .map((r) => `<option value="${esc(r)}"${r === policyState.selected ? ' selected' : ''}>${esc(policyTitle(r))}</option>`)
      .join('')
  }
  evalForm.onsubmit = async (e) => {
    e.preventDefault()
    const ref = evalForm.policy.value
    const names = [...boxes.querySelectorAll('input:checked')].map((b) => b.value)
    const unseen = Math.max(0, Math.min(200, Number(evalForm.unseen.value) || 0))
    evalUI.start('Evaluating ' + policyLabel(ref) + '…')
    try {
      const policy = checkPolicy(await getPolicy(ref))
      const rows = await runJob('eval', evaluateSteps(policy, names, unseen, evalForm.kind.value), names.length + unseen, evalUI.update)
      evalUI.end(policyLabel(ref))
      const named = rows.filter((r) => !r.unseen),
        fresh = rows.filter((r) => r.unseen)
      const a = summarize(named),
        b = summarize(fresh)
      evalOut.innerHTML = `
        <div class="stats">
          ${named.length ? stat('named: gates missed', pct(a.missRate)) + stat('named: hits / run', fmt(a.hits, 1)) + stat('named: finished', pct(a.finished)) + stat('named: bonus / run', fmt(a.bonus, 1)) : ''}
          ${fresh.length ? stat('unseen: finished', pct(b.finished)) + stat('unseen: gates missed', pct(b.missRate)) + stat('unseen: average mph', fmt(b.mph, 1)) : ''}
        </div>
        ${table(
          [
            { label: 'Course', text: (r) => r.course },
            { label: 'Total', num: true, text: (r) => (r.finished ? fmt(r.total) : 'DNF') },
            { label: 'Time', num: true, text: (r) => fmt(r.time) },
            { label: 'Missed', html: (r) => (r.gates ? `<span class="${r.misses ? 'bad' : 'ok'}">${r.misses} / ${r.gates}</span>` : '') },
            { label: 'Hits', html: (r) => `<span class="${r.hits ? 'bad' : 'ok'}">${r.hits}</span>` },
            { label: 'Bonus', num: true, text: (r) => r.bonus },
            { label: 'Average mph', num: true, text: (r) => fmt(r.mph, 1) },
            { label: 'Top mph', num: true, text: (r) => Math.round(r.peak) },
          ],
          rows,
        )}`
    } catch (err) {
      if (err.message !== 'cancelled') evalUI.end(err.message)
    }
  }

  // Race
  const raceForm = pane.querySelector('.race'),
    raceOut = raceForm.nextElementSibling,
    raceUI = progressUI(raceForm)
  function fillEntrants() {
    const box = raceForm.querySelector('.entrants')
    box.innerHTML = allPolicyRefs()
      .map((r) => `<label class="check"><input type="checkbox" value="${esc(r)}"${r === policyState.selected ? ' checked' : ''} /> ${esc(policyTitle(r))}</label>`)
      .join('')
  }
  raceForm.onsubmit = async (e) => {
    e.preventDefault()
    let course
    try {
      course = courseFor(raceForm.course.value)
    } catch (err) {
      return raceUI.end(err.message)
    }
    const refs = [...raceForm.querySelectorAll('.entrants input:checked')].map((b) => b.value)
    const bots = Math.max(0, Math.min(100, Number(raceForm.bots.value) || 0))
    raceUI.start('Racing on ' + course.name + '…')
    try {
      const entrants = []
      for (const ref of refs) entrants.push({ name: policyLabel(ref), policy: checkPolicy(await getPolicy(ref)) })
      const rows = await runJob('race', raceSteps(course, entrants, bots, raceForm.seed.value), entrants.length + bots, raceUI.update)
      raceUI.end(course.name)
      raceOut.innerHTML = table(
        [
          { label: '#', num: true, text: (r) => rows.indexOf(r) + 1 },
          { label: 'Racer', text: (r) => (r.kind === 'rl' ? '★ RL ' + r.name : r.name) },
          { label: 'Skill', num: true, text: (r) => (r.kind === 'bot' ? fmt(r.skill) : '') },
          { label: 'Total', num: true, text: (r) => (r.finished ? fmt(r.total) : 'DNF') },
          { label: 'Time', num: true, text: (r) => fmt(r.time) },
          { label: 'Missed', num: true, text: (r) => r.misses },
          { label: 'Hits', num: true, text: (r) => r.hits },
          { label: 'Bonus', num: true, text: (r) => r.bonus },
          { label: 'Top mph', num: true, text: (r) => Math.round(r.peak) },
          { label: 'Route', text: (r) => (r.kind === 'bot' ? routeText(r.route) : '') },
        ],
        rows,
        (r) => (r.kind === 'rl' ? 'rl' : ''),
      )
    } catch (err) {
      if (err.message !== 'cancelled') raceUI.end(err.message)
    }
  }

  const refresh = () => {
    drawList()
    fillPolicySelect()
    fillEntrants()
  }
  document.addEventListener('policies-changed', refresh)
  refresh()
}

// Small line charts of a progress.csv, one per column.
function drawCharts(box, rows, title) {
  const series = [
    ['mean_total', 'Run time incl. penalties (s)'],
    ['mean_misses', 'Gates missed per run'],
    ['finish_rate', 'Runs finished'],
    ['mean_return', 'Return'],
    ['entropy', 'Entropy'],
    ['sps', 'Steps per second'],
  ]
  if (!rows.length) {
    box.innerHTML = '<p class="bad">No rows in that file.</p>'
    return
  }
  const xs = rows.map((r) => r.steps)
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs)
  box.innerHTML = ''
  for (const [key, label] of series) {
    const pts = rows.filter((r) => Number.isFinite(r[key]))
    if (!pts.length) continue
    const ys = pts.map((r) => r[key])
    const y0 = Math.min(...ys),
      y1 = Math.max(...ys)
    const sx = (x) => ((x - x0) / Math.max(1, x1 - x0)) * 300
    const sy = (y) => 110 - ((y - y0) / Math.max(1e-9, y1 - y0)) * 100
    const line = pts.map((r) => `${sx(r.steps).toFixed(1)},${sy(r[key]).toFixed(1)}`).join(' ')
    const lastY = ys[ys.length - 1]
    box.append(
      el(`<div class="chart"><b>${esc(label)}</b> <span class="muted">now ${fmt(lastY, 2)} · range ${fmt(y0, 2)} to ${fmt(y1, 2)}</span>
        <svg viewBox="0 0 300 120" preserveAspectRatio="none"><polyline points="${line}" fill="none" stroke="#ff5425" stroke-width="2" vector-effect="non-scaling-stroke" /></svg>
        <span class="muted">${esc(title)} · ${(x1 / 1e6).toFixed(2)}M steps</span></div>`),
    )
  }
}

// ---- Training command builder ---------------------------------------------------
const PRESETS = {
  sprint: { name: 'sprint', courses: { sprint: 1 }, steps: '2e6', demos: 200, strict: 0.25, seed: 2 },
  track: { name: 'fox', courses: { 'corduroy': 2, trail: 1 }, steps: '4e6', demos: 200, strict: 0.25, seed: 2 },
  allround: {
    name: 'allround',
    courses: {
      ...Object.fromEntries(COURSE_NAMES.filter((n) => !['comet', 'sunridge', 'sprint'].includes(n)).map((n) => [n, 1])),
      trail: 10,
      comet: 2,
      sunridge: 1,
      sprint: 1,
      training: 2,
    },
    steps: '15e6',
    envs: 64,
    demos: 600,
    bcEpochs: 10,
    strict: 0.15,
    seed: 2,
  },
  finetune: { name: 'finetune', courses: { 'hairpin-wall/mirror': 3, trail: 1 }, steps: '3e6', strict: 0.25, seed: 2, init: 'rl/policies/allround.pt' },
}

function renderTraining(pane) {
  pane.innerHTML = `
    <h2>Training</h2>
    <p class="lead">Training runs on your Mac, not in the browser. Build the command here, paste it in a terminal at
      the repository root, then bring <code>policy.json</code> and <code>progress.csv</code> back to the RL policies tab.</p>
    <div class="card">
      <h3>Command builder</h3>
      <div class="row">
        <button type="button" data-preset="sprint">Sprint specialist</button>
        <button type="button" data-preset="track">One daily track</button>
        <button type="button" data-preset="allround">Every map</button>
        <button type="button" data-preset="finetune">Fine-tune a policy</button>
      </div>
      <form>
        <label>Run name<input name="run" value="sprint" /></label>
        <label>Steps<input name="steps" value="2e6" size="6" /></label>
        <label>Bot demos<input type="number" name="demos" min="0" value="200" /></label>
        <label>Strict share<input type="number" name="strict" min="0" max="1" step="0.05" value="0.25" /></label>
        <label>Seed<input type="number" name="seed" value="2" /></label>
        <label>Skiers<input type="number" name="envs" min="1" value="32" /></label>
        <label>Workers<input type="number" name="workers" min="1" placeholder="auto" /></label>
        <label>Layers<input name="layers" value="128,128" size="8" /></label>
        <label>Start from<input name="init" list="init-list" placeholder="none" size="22" /></label>
        <label class="check"><input type="checkbox" name="mac" /> Apple Silicon preset (6 workers, 96 skiers)</label>
      </form>
      <datalist id="init-list"><option value="rl/policies/allround.pt"></option><option value="rl/policies/sprint.pt"></option></datalist>
      <h3>Courses and weights</h3>
      <div class="weights"></div>
      <label>Reward overrides (JSON)<textarea name="reward" placeholder='{"steer_change": 0.01}'></textarea></label>
      <h3 style="margin-top:14px">Train</h3>
      <div class="train-cmd"></div>
      <h3>Then</h3>
      <div class="then"></div>
    </div>
    <div class="card">
      <h3>First time on this Mac</h3>
      <div class="setup"></div>
    </div>`
  const form = pane.querySelector('form'),
    weights = pane.querySelector('.weights'),
    reward = pane.querySelector('textarea')
  let bcEpochs = null
  for (const n of [...COURSE_NAMES, 'trail', 'training', 'daily'])
    weights.append(el(`<label>${esc(n)}<input type="number" min="0" max="50" value="0" data-course="${esc(n)}" /></label>`))
  function apply(p) {
    form.run.value = p.name
    form.steps.value = p.steps
    form.demos.value = p.demos ?? 0
    form.strict.value = p.strict ?? 0.25
    form.seed.value = p.seed ?? 1
    form.envs.value = p.envs ?? 32
    form.init.value = p.init ?? ''
    form.workers.value = ''
    form.mac.checked = false
    for (const box of weights.querySelectorAll('input')) box.value = p.courses[box.dataset.course] ?? 0
    bcEpochs = p.bcEpochs ?? null
    update()
  }
  function update() {
    const courses = [...weights.querySelectorAll('input')].map((b) => [b.dataset.course, Number(b.value) || 0])
    const mac = form.mac.checked
    const text = trainCommand({
      name: form.run.value.trim(),
      courses,
      steps: form.steps.value.trim(),
      demos: Number(form.demos.value) || 0,
      strict: Number(form.strict.value),
      seed: Number(form.seed.value),
      envs: mac ? 96 : Number(form.envs.value) || 32,
      workers: mac ? 6 : form.workers.value ? Number(form.workers.value) : null,
      hidden: form.layers.value.trim(),
      init: form.init.value.trim(),
      reward: reward.value.trim(),
      bcEpochs,
    })
    const box = pane.querySelector('.train-cmd')
    box.innerHTML = ''
    box.append(commandBlock(text))
    const then = pane.querySelector('.then'),
      next = runCommands(form.run.value.trim() || 'run', courses.find(([, w]) => w > 0)?.[0]?.replace(/^(trail|training|daily)$/, 'corduroy') ?? 'corduroy')
    then.innerHTML = ''
    for (const [label, cmd] of [
      ['Measure it', next.evaluate],
      ['Race it against bots', next.race],
      ['Watch the curves', next.tensorboard],
      ['Keep it in the repo', next.keep],
    ]) {
      then.append(el(`<div class="muted">${esc(label)}</div>`))
      then.append(commandBlock(cmd))
    }
  }
  pane.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => apply(PRESETS[b.dataset.preset])))
  pane.addEventListener('input', update)
  pane.addEventListener('change', update)
  const setup = pane.querySelector('.setup')
  for (const cmd of [
    'brew install node',
    'python3 -m venv rl/.venv && source rl/.venv/bin/activate',
    'pip install -r rl/requirements.txt',
    'python -m pytest rl/tests',
  ])
    setup.append(commandBlock(cmd))
  apply(PRESETS.sprint)
}

// ---- Arena --------------------------------------------------------------------
function renderArena(pane) {
  pane.innerHTML = `
    <h2>Arena</h2>
    <p class="lead">Races for videos: bots from a day's board and RL policies on the real game, with TV cameras and an
      auto-director. In the arena, 1–9 follow a racer, C changes camera, H hides the UI, R restarts.</p>
    <div class="card">
      <form>
        <label>Course<input name="course" list="course-list" value="daily" /></label>
        <label>Bots<input type="number" name="bots" min="0" max="24" value="7" /></label>
        <label>Field<select name="field"><option value="top">Top of the board</option><option value="spread">Spread, first to last</option></select></label>
        <label>Board date<input type="date" name="seed" /></label>
        <label>Camera<select name="cam"><option>auto</option><option>chase</option><option>trackside</option><option>front</option><option>heli</option><option>finish</option></select></label>
        <label>Start<select name="start"><option value="mass">Mass start</option><option value="stagger">Staggered</option></select></label>
        <label>Speed<select name="slow"><option value="1">Normal</option><option value="0.5">Half</option><option value="0.25">Quarter</option></select></label>
        <label class="check"><input type="checkbox" name="hud" checked /> Standings and clock</label>
        <label class="check"><input type="checkbox" name="tags" checked /> Name tags</label>
        <label class="check"><input type="checkbox" name="play" /> I race too</label>
      </form>
      <h3>RL racers</h3>
      <div class="row pols"></div>
      <div class="row"><pre class="url" style="flex:1"></pre></div>
      <div class="row"><a class="button primary open" target="_blank" rel="noopener">Open arena ↗</a><button type="button" class="preview">Preview here</button></div>
      <iframe hidden title="Arena preview"></iframe>
    </div>`
  const form = pane.querySelector('form')
  form.seed.value = today()
  const pols = pane.querySelector('.pols')
  function fillPolicies() {
    const checked = new Set([...pols.querySelectorAll('input:checked')].map((b) => b.value))
    pols.innerHTML = allPolicyRefs()
      .map((r) => `<label class="check"><input type="checkbox" value="${esc(r)}"${checked.has(r) ? ' checked' : ''} /> ${esc(policyTitle(r))}</label>`)
      .join('')
    update()
  }
  function url() {
    const date = form.seed.value || today()
    let course = form.course.value.trim() || 'daily'
    if (course === 'daily' && date !== today()) course = 'daily:' + date
    return arenaUrl({
      course,
      bots: Number(form.bots.value),
      field: form.field.value,
      seed: date === today() ? '' : date,
      cam: form.cam.value,
      start: form.start.value,
      slow: Number(form.slow.value),
      hud: form.hud.checked,
      tags: form.tags.checked,
      play: form.play.checked,
      policies: [...pols.querySelectorAll('input:checked')].map((b) => b.value),
    })
  }
  function update() {
    const u = url()
    pane.querySelector('.url').textContent = u
    pane.querySelector('.open').href = u
  }
  pane.addEventListener('input', update)
  pane.addEventListener('change', update)
  pane.querySelector('.preview').onclick = () => {
    const frame = pane.querySelector('iframe')
    frame.hidden = false
    frame.src = url()
  }
  document.addEventListener('policies-changed', fillPolicies)
  fillPolicies()
}

// ---- This browser ---------------------------------------------------------------
function renderBrowser(pane) {
  pane.innerHTML = `
    <h2>This browser</h2>
    <p class="lead">Settings and saved data in this browser only. Other players are never affected.</p>
    <div class="card">
      <h3>Rivals in the game</h3>
      <p>Show bots from the day's board racing alongside you, with name tags, live standings and a board on the menu,
        plus the AI (the trained RL policy in <code>rl/policies/allround.json</code>). Players set this with the menu's
        Rivals button; here you can pick any number. Any browser can also add <code>?rivals=3&amp;ai=1</code> to the game's URL for one visit.</p>
      <form class="rivals">
        <label>Rivals<select name="n"><option value="0">Off (what players get)</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option></select></label>
        <label><input type="checkbox" name="ai"> AI rival</label>
        <a class="button" href="index.html" target="_blank" rel="noopener">Open game ↗</a>
        <span class="status"></span>
      </form>
    </div>
    <div class="card"><h3>Saved data</h3><div class="data"></div></div>`
  const rivals = pane.querySelector('.rivals')
  rivals.n.value = String(rivalsWanted('', storage))
  rivals.ai.checked = aiWanted('', storage)
  rivals.n.onchange = rivals.ai.onchange = () => {
    const n = Number(rivals.n.value)
    try {
      if (n) storage.setItem(RIVALS_SETTING_KEY, String(n))
      else storage.removeItem(RIVALS_SETTING_KEY)
      if (rivals.ai.checked) storage.setItem(RIVALS_AI_KEY, '1')
      else storage.removeItem(RIVALS_AI_KEY)
      const parts = [n ? `${n} rival${n > 1 ? 's' : ''}` : '', rivals.ai.checked ? 'the AI' : ''].filter(Boolean)
      rivals.querySelector('.status').textContent = parts.length ? parts.join(' and ') + " in this browser's game" : 'Off'
    } catch (err) {
      rivals.querySelector('.status').textContent = err.message
    }
    drawData()
  }
  const data = pane.querySelector('.data')
  function bestOf(key) {
    try {
      const v = JSON.parse(storage.getItem(key))
      return Number.isFinite(v?.total) ? fmt(v.total) + ' s' : ''
    } catch {
      return ''
    }
  }
  function drawData() {
    if (!storage) {
      data.innerHTML = '<p class="bad">This browser blocks storage.</p>'
      return
    }
    const r = storageReport(storage)
    const kb = (n) => (n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB')
    const section = (title, rows, extra = () => '') =>
      `<h3>${esc(title)} <span class="muted">(${rows.length})</span></h3>` +
      (rows.length
        ? table(
            [
              { label: 'Key', text: (x) => x.key },
              { label: 'Size', num: true, text: (x) => kb(x.size) },
              { label: '', text: extra },
              { label: '', html: (x) => `<button type="button" class="danger" data-key="${esc(x.key)}">Delete</button>` },
            ],
            rows,
          )
        : '<p class="muted">None.</p>')
    data.innerHTML =
      section('Your records (best runs and ghosts)', r.records, (x) => bestOf(x.key)) +
      section('Cached daily boards (rebuilt when needed)', r.rivals) +
      section('Policies added on the RL tab', r.policies) +
      section('Other Skiddle settings', r.other) +
      '<div class="row" style="margin-top:12px"><button type="button" class="danger" data-all="1">Delete all Skiddle data in this browser</button></div>'
  }
  data.onclick = (e) => {
    const key = e.target.dataset?.key
    if (key && confirm('Delete ' + key + '?')) {
      storage.removeItem(key)
      if (key.startsWith(LOCAL_POLICY_PREFIX)) policiesChanged()
      drawData()
    }
    if (e.target.dataset?.all && confirm('Delete every Skiddle record, setting and saved policy in this browser?')) {
      for (const group of Object.values(storageReport(storage))) for (const x of group) storage.removeItem(x.key)
      policyCache.clear()
      policiesChanged()
      rivals.n.value = '0'
      drawData()
    }
  }
  pane.addEventListener('shown', drawData)
  document.addEventListener('policies-changed', drawData)
  drawData()
}

boot()
