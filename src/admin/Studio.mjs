// The admin page's Videos and Players tabs: the daily content pipeline and the
// player data, in the browser. Videos loads a day (real players from the API,
// or a rehearsal of synthetic bots made right here), shows its stats and
// caption, previews the reel, exports reel.mp4 and the line map, and lists
// the packages the daily GitHub Action published. Players shows the
// leaderboard and the tracking views (summary, funnel, retention, sources).
import { analyzeDaySteps } from '../../pipeline/lib/analyze.mjs'
import { caption } from '../../pipeline/lib/caption.mjs'
import { simulateDay, SYNTHETIC_ID } from '../../pipeline/lib/rehearsal.mjs'
import { memoryStore } from '../../server/stores/memory.mjs'
import { dailyCourse, GAME_NAME, isDateKey, LAUNCH_DATE, localDateKey, puzzleNumber } from '../daily/Daily.mjs'
import { exportReel, previewReel, renderMap, videoCodec } from './ReelExport.mjs'

const REPO = 'slamduncaan747/Skidle'
const KEY_STORAGE = 'skiddle.admin.key'

let storage = null
try {
  storage = localStorage
} catch {}

// ---- helpers ------------------------------------------------------------------
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
// PostgREST sends some numeric columns as strings: take either.
const fin = (v) => v !== null && v !== '' && Number.isFinite(Number(v))
const secs = (ms) => (fin(ms) ? (Number(ms) / 1000).toFixed(2) + ' s' : '—')
const num = (n) => (fin(n) ? Number(n).toLocaleString('en-US') : '—')
const pctText = (v) => (fin(v) ? Math.round(Number(v)) + '%' : '—')
const wait = () => new Promise((r) => setTimeout(r, 0))

function el(html) {
  const t = document.createElement('template')
  t.innerHTML = html.trim()
  return t.content.firstElementChild
}
const stat = (label, value) => `<div class="stat"><b>${value}</b><small>${esc(label)}</small></div>`

// cols: [label, (row) => text, numeric?]
function table(cols, rows) {
  if (!rows?.length) return '<p class="muted">Nothing yet.</p>'
  const head = cols.map(([label, , n]) => `<th class="${n ? 'num' : ''}">${esc(label)}</th>`).join('')
  const body = rows
    .map((r) => `<tr>${cols.map(([, get, n]) => `<td class="${n ? 'num' : ''}">${esc(get(r))}</td>`).join('')}</tr>`)
    .join('')
  return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`
}

function save(name, blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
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

function cmd(text) {
  const node = el(`<div class="cmd"><pre></pre><button type="button">Copy</button></div>`)
  node.querySelector('pre').textContent = text
  node.querySelector('button').onclick = (e) => copy(text, e.target)
  return node
}

const yesterday = () => {
  const key = localDateKey(new Date(Date.now() - 864e5))
  return key < LAUNCH_DATE ? LAUNCH_DATE : key
}

function dayLabel(dateKey) {
  if (!isDateKey(dateKey) || dateKey < LAUNCH_DATE) return 'Before launch (' + LAUNCH_DATE + ')'
  const c = dailyCourse(dateKey)
  return `${GAME_NAME} #${c.day} · ${c.name}${c.mirrored ? ' (mirrored)' : ''}`
}

// ---- admin API ------------------------------------------------------------------
const adminKey = () => storage?.getItem(KEY_STORAGE) || ''

async function api(path, params = {}) {
  let res
  try {
    res = await fetch(path + '?' + new URLSearchParams(params), {
      headers: adminKey() ? { 'x-admin-key': adminKey() } : {},
    })
  } catch {
    throw new Error('No API here. Use the deployed site, or run npm run dev and open localhost:8000/admin.html.')
  }
  const body = await res.json().catch(() => null)
  if (res.status === 404 && !body)
    throw new Error('No API here (a static server). Run npm run dev and open localhost:8000/admin.html.')
  if (!res.ok) throw Object.assign(new Error(body?.error || 'HTTP ' + res.status), { status: res.status })
  return body
}

// The admin key form: saved in this browser, sent as x-admin-key.
function keyBar(onChange) {
  const node = el(`
    <div class="card keybar">
      <form class="row">
        <label>Admin key<input name="key" type="password" autocomplete="off" placeholder="ADMIN_TOKEN from Vercel" /></label>
        <button class="primary">Save</button>
        <button type="button" data-a="forget">Forget</button>
        <span class="status"></span>
      </form>
      <p class="muted">Player data needs the <code>ADMIN_TOKEN</code> you set on Vercel. It is kept in this browser only.
        On your own machine (<code>npm run dev</code>) no key is needed.</p>
    </div>`)
  const form = node.querySelector('form'),
    status = node.querySelector('.status')
  form.key.value = adminKey()
  async function check() {
    status.textContent = 'Checking…'
    try {
      const r = await api('api/admin', { op: 'ping' })
      status.innerHTML = `<span class="ok">Connected</span> · ${esc(r.store)} store`
      onChange?.(true)
    } catch (err) {
      status.innerHTML = `<span class="bad">${esc(err.message)}</span>`
      onChange?.(false, err)
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault()
    storage?.setItem(KEY_STORAGE, form.key.value.trim())
    check()
  }
  node.querySelector('[data-a=forget]').onclick = () => {
    storage?.removeItem(KEY_STORAGE)
    form.key.value = ''
    check()
  }
  check()
  return node
}

// Run a generator in short slices so the page stays responsive.
async function drain(gen, onStep) {
  let step = gen.next()
  while (!step.done) {
    const until = performance.now() + 14
    while (!step.done && performance.now() < until) step = gen.next()
    if (!step.done) onStep?.(step.value)
    await wait()
  }
  return step.value
}

// ---- loading a day ----------------------------------------------------------------
// Real players: the day's counted runs from the admin API, a page at a time.
async function loadPlayersDay(day, onStatus) {
  const runs = [],
    players = new Map()
  let offset = 0,
    totalRuns = 0
  do {
    onStatus(`Fetching runs${offset ? ' (' + num(offset) + '…)' : ''}`)
    const page = await api('api/admin', { op: 'day', day, offset })
    runs.push(...page.runs)
    for (const p of page.players) players.set(p.id, p)
    totalRuns = page.totalRuns
    offset = page.next
  } while (offset != null)
  return { runs, players: [...players.values()], totalRuns }
}

// Rehearsal: synthetic bots ski the day here, through the real submit handler.
async function rehearsalDay(dateKey, count, onProgress) {
  const store = memoryStore()
  const { day } = await simulateDay(store, {
    date: dateKey,
    players: count,
    onProgress: async (done, total) => {
      onProgress(done, total)
      await wait()
    },
  })
  const runs = await store.runsForDay(day)
  const players = await store.playersByIds([...new Set(runs.map((r) => r.player_id))])
  return { runs, players, totalRuns: runs.length }
}

// ---- Videos tab -------------------------------------------------------------------
export function renderVideos(pane) {
  pane.innerHTML = `
    <h2>Videos</h2>
    <p class="lead">Make a day's Instagram reel and line map here: every player's best run at once on that day's track.
      Load a day, check the numbers and caption, preview, then export. The daily GitHub Action makes the same package
      automatically each morning (see the bottom of this page).</p>
    <div class="keyslot"></div>
    <div class="card">
      <h3>1. Load a day</h3>
      <form class="load">
        <label>Date<input type="date" name="date" required /></label>
        <span class="muted dayname"></span>
        <label class="check"><input type="radio" name="source" value="players" checked /> Real players</label>
        <label class="check"><input type="radio" name="source" value="rehearsal" /> Rehearsal with</label>
        <label><input type="number" name="bots" min="5" max="1000" value="150" /> synthetic skiers</label>
        <label>Skiers in the video<input type="number" name="max" min="1" placeholder="all" title="Fastest first. Leave empty for everyone." /></label>
        <button class="primary">Load</button>
        <progress hidden></progress><span class="status"></span>
      </form>
    </div>
    <div class="loaded" hidden>
      <div class="card">
        <h3 class="title"></h3>
        <div class="warn"></div>
        <div class="stats nums"></div>
        <div class="grid2">
          <div><h4>Leaderboard</h4><div class="board"></div></div>
          <div>
            <h4>Caption</h4>
            <textarea class="caption" rows="13"></textarea>
            <div class="row"><button type="button" data-a="copy-caption">Copy caption</button>
              <span class="muted">Edit freely; Instagram adds music when you post from the app.</span></div>
          </div>
        </div>
      </div>
      <div class="card">
        <h3>2. Reel</h3>
        <div class="reel">
          <div class="reel-frame"><iframe title="Reel" scrolling="no"></iframe></div>
          <div class="reel-side">
            <div class="row">
              <button type="button" data-a="preview">▶ Preview</button>
              <button type="button" class="primary" data-a="export">Export MP4</button>
              <button type="button" data-a="cancel" hidden>Cancel</button>
            </div>
            <progress class="rp" hidden></progress><p class="status rstatus"></p>
            <p class="muted codec"></p>
            <div class="result" hidden>
              <video controls playsinline></video>
              <div class="row">
                <button type="button" class="primary" data-a="save-video">Download reel.mp4</button>
                <button type="button" data-a="save-cover">Download cover.jpg</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="card">
        <h3>3. Line map</h3>
        <p class="muted">A 1080×1350 poster of every line down the course: good as a second carousel slide or a story.</p>
        <div class="row"><button type="button" data-a="map">Draw map</button><button type="button" data-a="save-map" hidden>Download lines.png</button><span class="status mstatus"></span></div>
        <img class="map" alt="" hidden />
      </div>
    </div>
    <div class="card">
      <h3>Published by the daily pipeline</h3>
      <p class="muted">What the GitHub Action rendered and uploaded, newest first.</p>
      <div class="library"><p class="muted">Loading…</p></div>
    </div>
    <div class="card auto">
      <h3>Automatic daily reel</h3>
      <p>Each day at 12:20 UTC the <b>Daily reel</b> GitHub Action renders yesterday's package on a server and uploads it
        to the list above (and posts it to Instagram if <code>AUTO_POST</code> is on). It needs the repository secrets
        <code>SUPABASE_URL</code> and <code>SUPABASE_SECRET_KEY</code>. To make one now, open the workflow and press
        <b>Run workflow</b>: <a href="https://github.com/${REPO}/actions/workflows/daily-reel.yml" target="_blank" rel="noopener">Daily reel on GitHub ↗</a></p>
      <p>Or on your own machine (needs ffmpeg and <code>npx playwright install chromium</code>):</p>
    </div>`
  pane.querySelector('.keyslot').append(keyBar())
  const form = pane.querySelector('form.load'),
    bar = form.querySelector('progress'),
    status = form.querySelector('.status'),
    loaded = pane.querySelector('.loaded')
  form.date.value = yesterday()
  const showName = () => (pane.querySelector('.dayname').textContent = dayLabel(form.date.value))
  form.date.oninput = showName
  showName()
  const auto = pane.querySelector('.auto')
  const autoCmds = () => {
    const day = isDateKey(form.date.value) && form.date.value >= LAUNCH_DATE ? puzzleNumber(form.date.value) : 1
    auto.querySelectorAll('.cmd').forEach((n) => n.remove())
    auto.append(
      cmd(`npm run daily -- --day ${day}                 # render into out/day-${day}/ from Supabase or .data`),
      cmd(`npm run daily -- --day ${day} --upload        # and publish it to the list above`),
    )
  }
  form.date.addEventListener('change', autoCmds)
  autoCmds()

  let current = null // { dateKey, day, stats, cast, synthetic, config }
  let job = 0
  let video = null,
    cover = null,
    mapPng = null,
    playing = null

  form.onsubmit = async (e) => {
    e.preventDefault()
    const dateKey = form.date.value
    if (!isDateKey(dateKey) || dateKey < LAUNCH_DATE) return (status.textContent = 'Pick a date from ' + LAUNCH_DATE + ' on.')
    const mine = ++job
    playing?.stop()
    loaded.hidden = true
    bar.hidden = false
    bar.removeAttribute('value')
    const day = puzzleNumber(dateKey)
    const t0 = performance.now()
    try {
      let data
      if (form.source.value === 'rehearsal') {
        const count = Math.max(5, Math.min(1000, Number(form.bots.value) || 150))
        data = await rehearsalDay(dateKey, count, (done, total) => {
          bar.max = total
          bar.value = done
          status.textContent = `Skiing ${done}/${total} synthetic players…`
        })
      } else {
        data = await loadPlayersDay(day, (text) => (status.textContent = text))
      }
      if (mine !== job) return
      const { stats, cast } = await drain(
        analyzeDaySteps({ day, runs: data.runs, players: data.players, totalRuns: data.totalRuns }),
        ([done, total]) => {
          bar.max = total
          bar.value = done
          status.textContent = `Replaying ${num(done)}/${num(total)} runs to check them…`
        },
      )
      if (mine !== job) return
      const synthetic = cast.some((c) => SYNTHETIC_ID.test(c.id))
      const max = Number(form.max.value) || 0
      current = {
        dateKey,
        day,
        stats,
        cast,
        synthetic,
        config: {
          dateKey,
          day,
          brand: GAME_NAME,
          cast: max ? cast.slice(0, max) : cast,
          stats,
          fps: 30,
          speed: 1,
          synthetic,
        },
      }
      bar.hidden = true
      status.textContent = `Loaded in ${((performance.now() - t0) / 1000).toFixed(1)} s`
      video = cover = mapPng = null
      showDay()
    } catch (err) {
      if (mine !== job) return
      bar.hidden = true
      status.innerHTML = `<span class="bad">${esc(err.message)}</span>`
    }
  }

  function showDay() {
    const { stats, cast, synthetic, config } = current
    loaded.hidden = false
    pane.querySelector('.title').textContent =
      `${GAME_NAME} #${stats.day} · ${stats.track.name}${stats.track.mirrored ? ' (mirrored)' : ''} · ${stats.dateKey}`
    const warn = [
      synthetic && '<b>Rehearsal:</b> synthetic players. The video carries a "do not post" banner.',
      !cast.length && 'Nobody finished a run this day yet.',
      config.cast.length < cast.length && `The video shows the fastest ${num(config.cast.length)} of ${num(cast.length)} skiers.`,
      ...stats.warnings.map(esc),
    ].filter(Boolean)
    pane.querySelector('.warn').innerHTML = warn.map((w) => `<p class="note">${w}</p>`).join('')
    const open = (stats.lines || []).filter((l) => !l.secret)
    const busiest = open.length ? open.reduce((a, b) => (b.pct > a.pct ? b : a)) : null
    const secret = (stats.lines || []).find((l) => l.secret)
    pane.querySelector('.nums').innerHTML =
      stat('players', num(stats.players)) +
      stat('runs', num(stats.runs)) +
      stat('new players', num(stats.newPlayers)) +
      stat('best', secs(stats.bestMs)) +
      stat('median', secs(stats.medianMs)) +
      stat('no crashes', pctText(stats.cleanPct)) +
      (stats.hardestZone ? stat('crashed in ' + stats.hardestZone.zone, pctText(stats.hardestZone.pct)) : '') +
      (busiest ? stat('took ' + busiest.name, pctText(busiest.pct)) : '') +
      (secret ? stat('found the secret ' + secret.name, pctText(secret.pct)) : '') +
      (stats.crevassePct != null ? stat('runs fell in a crevasse', pctText(stats.crevassePct)) : '') +
      stat('top speed', stats.topSpeedMph ? stats.topSpeedMph + ' mph' : '—')
    pane.querySelector('.board').innerHTML = table(
      [
        ['#', (r) => r.rank, true],
        ['Skier', (r) => r.alias],
        ['Time', (r) => secs(r.totalMs), true],
      ],
      stats.leaderboard,
    )
    pane.querySelector('.caption').value = caption(stats)
    pane.querySelector('.result').hidden = true
    pane.querySelector('.rstatus').textContent = `${num(config.cast.length)} skiers in the video.`
    const map = pane.querySelector('img.map')
    map.hidden = true
    pane.querySelector('[data-a=save-map]').hidden = true
    pane.querySelector('.mstatus').textContent = ''
  }

  // Reel: preview and export share the iframe.
  const frame = pane.querySelector('.reel-frame iframe'),
    rbar = pane.querySelector('progress.rp'),
    rstatus = pane.querySelector('.rstatus'),
    cancelBtn = pane.querySelector('[data-a=cancel]'),
    exportBtn = pane.querySelector('[data-a=export]')
  let cancelled = false
  // #videos?frames=90 exports only the first 90 frames: a quick test.
  let testFrames = 0
  pane.addEventListener('shown', (e) => (testFrames = Number(e.detail?.get?.('frames')) || 0))
  videoCodec().then((codec) => {
    pane.querySelector('.codec').textContent = codec
      ? 'Exports 1080×1920 H.264 MP4 at 30 fps in this browser. Keep this tab in front while it runs.'
      : 'This browser cannot encode H.264 video: use a recent Chrome, Edge or Safari to export.'
    if (!codec) exportBtn.disabled = true
  })

  pane.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a
    if (!a) return
    if (a === 'copy-caption') return copy(pane.querySelector('.caption').value, e.target)
    if (!current) return
    const name = `skiddle-${current.day}${current.synthetic ? '-rehearsal' : ''}`
    if (a === 'preview') {
      playing?.stop()
      rstatus.textContent = 'Loading preview…'
      try {
        playing = await previewReel(frame, current.config, {
          onFrame: (i, total) => (rstatus.textContent = `Preview ${(i / 30).toFixed(1)} / ${(total / 30).toFixed(1)} s`),
        })
      } catch (err) {
        rstatus.innerHTML = `<span class="bad">${esc(err.message)}</span>`
      }
    }
    if (a === 'export') {
      playing?.stop()
      cancelled = false
      exportBtn.disabled = true
      cancelBtn.hidden = false
      rbar.hidden = false
      rbar.value = 0
      pane.querySelector('.result').hidden = true
      const t0 = performance.now()
      try {
        const r = await exportReel(frame, { ...current.config, frames: testFrames || undefined }, {
          isCancelled: () => cancelled,
          onProgress: (done, total) => {
            rbar.max = total
            rbar.value = done
            const rate = done / Math.max(0.001, (performance.now() - t0) / 1000)
            const left = rate > 0 ? Math.ceil((total - done) / rate / 60) : null
            rstatus.textContent = `Frame ${done}/${total} · ${rate.toFixed(1)} fps${left ? ` · about ${left} min left` : ''}`
          },
        })
        video = r.video
        cover = r.cover
        const v = pane.querySelector('.result video')
        if (v.src) URL.revokeObjectURL(v.src)
        v.src = URL.createObjectURL(video)
        pane.querySelector('.result').hidden = false
        rstatus.textContent = `Done: ${r.seconds.toFixed(1)} s of video, ${(video.size / 1e6).toFixed(1)} MB, made in ${((performance.now() - t0) / 60000).toFixed(1)} min.`
      } catch (err) {
        rstatus.innerHTML = err.message === 'cancelled' ? 'Cancelled.' : `<span class="bad">${esc(err.message)}</span>`
      } finally {
        rbar.hidden = true
        cancelBtn.hidden = true
        exportBtn.disabled = false
      }
    }
    if (a === 'cancel') cancelled = true
    if (a === 'save-video' && video) save(name + '.mp4', video)
    if (a === 'save-cover' && cover) save(name + '-cover.jpg', cover)
    if (a === 'map') {
      const mstatus = pane.querySelector('.mstatus')
      mstatus.textContent = 'Drawing…'
      try {
        const host = document.createElement('iframe')
        host.className = 'offscreen'
        document.body.append(host)
        const r = await renderMap(host, current.config)
        host.remove()
        mapPng = r.png
        const img = pane.querySelector('img.map')
        if (img.src) URL.revokeObjectURL(img.src)
        img.src = URL.createObjectURL(mapPng)
        img.hidden = false
        pane.querySelector('[data-a=save-map]').hidden = false
        mstatus.textContent = `${num(r.lines)} lines, ${num(r.misses)} crash marks`
      } catch (err) {
        mstatus.innerHTML = `<span class="bad">${esc(err.message)}</span>`
      }
    }
    if (a === 'save-map' && mapPng) save(name + '-lines.png', mapPng)
  })

  loadLibrary(pane.querySelector('.library'))
}

async function loadLibrary(node) {
  const date = (key) =>
    new Date(key + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
  let days
  try {
    ;({ days } = await api('api/reels'))
  } catch (err) {
    node.innerHTML = `<p class="muted">${esc(err.message)}</p>`
    return
  }
  if (!days.length) {
    node.innerHTML = '<p class="muted">Nothing published yet. Packages appear here after the daily pipeline runs with --upload.</p>'
    return
  }
  node.innerHTML = days
    .map((d) => {
      const u = d.urls || {}
      const podium = (d.podium || []).map((p) => `${p.rank}. ${esc(p.alias)} ${secs(p.totalMs)}`).join(' · ')
      return `<article class="pkg">
        <h4>${GAME_NAME} #${d.day} · ${date(d.dateKey)}${d.synthetic ? ' <span class="tag bad">synthetic · do not post</span>' : ''}${d.instagram ? ' <span class="tag ok">posted</span>' : ''}</h4>
        <p class="muted">${num(d.players)} skiers · ${num(d.runs)} runs${podium ? ' · ' + podium : ''}</p>
        <div class="media">
          ${u.reel ? `<video src="${esc(u.reel)}" poster="${esc(u.cover || '')}" controls playsinline preload="none"></video>` : ''}
          ${u.lines ? `<img src="${esc(u.lines)}" alt="Every line, day ${d.day}" loading="lazy" />` : ''}
        </div>
        <div class="row">
          ${u.reel ? `<a class="button primary" href="${esc(u.reel)}" download="skiddle-${d.day}.mp4">Download reel</a>` : ''}
          ${u.lines ? `<a class="button" href="${esc(u.lines)}" download="skiddle-${d.day}-lines.png">Line map</a>` : ''}
          ${u.cover ? `<a class="button" href="${esc(u.cover)}" download="skiddle-${d.day}-cover.jpg">Cover</a>` : ''}
          <button type="button" class="copycap">Copy caption</button>
          ${d.instagram?.permalink ? `<a class="button" href="${esc(d.instagram.permalink)}" target="_blank" rel="noopener">Open post ↗</a>` : ''}
        </div>
        <pre class="cap">${esc(d.caption)}</pre>
      </article>`
    })
    .join('')
  node.onclick = (e) => {
    if (!e.target.classList.contains('copycap')) return
    copy(e.target.closest('.pkg').querySelector('.cap').textContent, e.target)
  }
}

// ---- Players tab ------------------------------------------------------------------
export function renderPlayers(pane) {
  pane.innerHTML = `
    <h2>Players</h2>
    <p class="lead">Who plays, how they do and where they come from: every run is verified by replaying it on the
      server, and the game records opens, starts, quits and shares. Bots never appear here.</p>
    <div class="keyslot"></div>
    <div class="card">
      <h3>Leaderboard</h3>
      <form class="row lb"><label>Date<input type="date" name="date" /></label><span class="muted dayname"></span>
        <button class="primary">Show</button><span class="status"></span></form>
      <div class="board"></div>
    </div>
    <div class="card"><h3>Days</h3><p class="muted">Each day's best run per player.</p><div class="summary"><p class="muted">Loading…</p></div></div>
    <div class="grid2">
      <div class="card"><h3>Funnel</h3><p class="muted">From opening the game to sharing a result.</p><div class="funnel"></div></div>
      <div class="card"><h3>Coming back</h3><p class="muted">Share of each first-day group that played again 1, 7 and 30 days later.</p><div class="retention"></div></div>
    </div>
    <div class="card"><h3>Where new players come from</h3><p class="muted">From the link's utm_source or ref, else the referring site.</p><div class="sources"></div></div>
    <div class="card sql">
      <h3>In SQL</h3>
      <p class="muted">The same views in the Supabase SQL editor, plus anything else you want to ask:</p>
    </div>`
  const sql = pane.querySelector('.card.sql')
  sql.append(
    cmd(`select * from daily_summary order by day desc;
select * from daily_lines order by day desc;     -- shortcut take-up
select * from daily_funnel order by day desc;
select * from retention order by cohort_day desc;
select * from acquisition order by day desc, new_players desc;`),
  )
  pane.querySelector('.keyslot').append(
    keyBar((ok, err) => {
      if (ok) return loadOverview()
      for (const s of ['.summary', '.funnel', '.retention', '.sources'])
        pane.querySelector(s).innerHTML = `<p class="muted">${esc(err.message)}</p>`
    }),
  )

  const lb = pane.querySelector('form.lb')
  lb.date.value = localDateKey() < LAUNCH_DATE ? LAUNCH_DATE : localDateKey()
  const showName = () => (lb.querySelector('.dayname').textContent = dayLabel(lb.date.value))
  lb.date.oninput = showName
  showName()
  lb.onsubmit = async (e) => {
    e?.preventDefault()
    const status = lb.querySelector('.status')
    if (!isDateKey(lb.date.value) || lb.date.value < LAUNCH_DATE) return (status.textContent = 'Pick a date from ' + LAUNCH_DATE + ' on.')
    status.textContent = 'Loading…'
    try {
      const r = await api('api/leaderboard', { day: puzzleNumber(lb.date.value), limit: 50 })
      status.textContent = ''
      pane.querySelector('.board').innerHTML = table(
        [
          ['#', (x) => x.rank, true],
          ['Skier', (x) => x.alias],
          ['Time', (x) => secs(x.totalMs), true],
        ],
        r.top,
      )
    } catch (err) {
      status.innerHTML = `<span class="bad">${esc(err.message)}</span>`
    }
  }
  lb.onsubmit()

  async function loadOverview() {
    const parts = ['.summary', '.funnel', '.retention', '.sources'].map((s) => pane.querySelector(s))
    try {
      const o = await api('api/admin', { op: 'overview' })
      parts[0].innerHTML = table(
        [
          ['Day', (r) => r.day, true],
          ['Date', (r) => r.date_key],
          ['Track', (r) => (r.course || '').split('@')[0]],
          ['Players', (r) => num(r.players), true],
          ['New', (r) => num(r.new_players), true],
          ['Runs', (r) => num(r.runs), true],
          ['Runs / player', (r) => (r.players ? (r.runs / r.players).toFixed(1) : '—'), true],
          ['Best', (r) => secs(r.best_ms), true],
          ['Median', (r) => secs(r.median_ms), true],
          ['No crashes', (r) => pctText(r.clean_pct), true],
          ['Touch', (r) => (r.players ? pctText((100 * r.touch_players) / r.players) : '—'), true],
          ['Countries', (r) => r.countries, true],
        ],
        o.summary,
      )
      parts[1].innerHTML = table(
        [
          ['Day', (r) => r.day, true],
          ['Visitors', (r) => num(r.visitors), true],
          ['Started', (r) => num(r.starters), true],
          ['Start rate', (r) => (r.visitors ? pctText((100 * r.starters) / r.visitors) : '—'), true],
          ['Quits', (r) => num(r.abandons), true],
          ['Shared', (r) => num(r.sharers), true],
        ],
        o.funnel,
      )
      // A later day that hasn't happened yet shows as a dash, not 0%.
      const latest = Math.max(0, ...o.summary.map((r) => Number(r.day)))
      const back = (n) => (r) => (Number(r.cohort_day) + n > latest ? '—' : pctText(r[`d${n}_pct`]))
      parts[2].innerHTML = table(
        [
          ['First day', (r) => r.cohort_day, true],
          ['Players', (r) => num(r.players), true],
          ['Day 1', back(1), true],
          ['Day 7', back(7), true],
          ['Day 30', back(30), true],
        ],
        o.retention,
      )
      parts[3].innerHTML = table(
        [
          ['Day', (r) => r.day, true],
          ['Source', (r) => r.source],
          ['New players', (r) => num(r.new_players), true],
        ],
        o.acquisition,
      )
    } catch (err) {
      for (const p of parts) p.innerHTML = `<p class="muted">${esc(err.message)}</p>`
    }
  }
}
