// Fills ai.html from rl/showcase.json (built by rl/showcase.mjs). Plain SVG
// charts, no libraries.
const $ = (id) => document.getElementById(id)
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '–')
const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--ai)']
const medalNames = ['Gold', 'Silver', 'Bronze']
const medalOf = (t, medals) => (medals && Number.isFinite(t) ? medalNames.find((_, k) => t <= medals[k]) ?? null : null)
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length

// A line chart. series: [{ label, color, lines: [[{x, y}]], bold: [{x, y}] }]
function lineChart({ series, xLabel, yLabel, yMin, yMax, width = 360, height = 200, yFmt = (v) => fmt(v, 1) }) {
  const pad = { l: 40, r: 8, t: 8, b: 30 }
  const all = series.flatMap((s) => [...s.lines.flat(), ...(s.bold ?? [])]).filter((p) => p.y !== null)
  const xMax = Math.max(...all.map((p) => p.x))
  const lo = yMin ?? Math.min(...all.map((p) => p.y))
  const hi = yMax ?? Math.max(...all.map((p) => p.y))
  const X = (x) => pad.l + (x / xMax) * (width - pad.l - pad.r)
  const Y = (y) => pad.t + (1 - (Math.min(hi, Math.max(lo, y)) - lo) / (hi - lo || 1)) * (height - pad.t - pad.b)
  // A null y breaks the line (e.g. no finished runs to time yet).
  const path = (pts) => pts.map((p, i) => (p.y === null ? '' : (i && pts[i - 1].y !== null ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1))).join('')
  let svg = `<svg viewBox="0 0 ${width} ${height}" role="img">`
  for (let k = 0; k <= 4; k++) {
    const v = lo + ((hi - lo) * k) / 4
    svg += `<line class="axis" x1="${pad.l}" x2="${width - pad.r}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${pad.l - 6}" y="${Y(v) + 4}" text-anchor="end">${yFmt(v)}</text>`
  }
  for (let k = 0; k <= 4; k++) {
    const v = (xMax * k) / 4
    svg += `<text x="${X(v)}" y="${height - 12}" text-anchor="middle">${(v / 1e6).toFixed(v / 1e6 < 2 ? 1 : 0)}M</text>`
  }
  svg += `<text x="${width - pad.r}" y="${height}" text-anchor="end">${xLabel}</text>`
  svg += `<text x="4" y="${pad.t - 0}" transform="rotate(-90 4 ${pad.t})" text-anchor="end">${yLabel}</text>`
  for (const s of series) {
    for (const l of s.lines) svg += `<path d="${path(l)}" fill="none" stroke="${s.color}" stroke-width="1" opacity=".35"/>`
    if (s.bold) svg += `<path d="${path(s.bold)}" fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round"/>`
  }
  return svg + '</svg>'
}

// Mean of several seeds' curves, point by point (they share update steps).
function meanCurve(runs, value) {
  const n = Math.min(...runs.map((r) => r.length))
  return Array.from({ length: n }, (_, i) => {
    const ys = runs.map((r) => value(r[i]))
    return { x: runs[0][i].steps, y: ys.includes(null) ? null : mean(ys) }
  })
}
const smooth = (pts, k = 3) =>
  pts.map((p, i) => {
    if (p.y === null) return p
    const near = pts.slice(Math.max(0, i - k), i + k + 1).filter((q) => q.y !== null)
    return { x: p.x, y: mean(near.map((q) => q.y)) }
  })
// Run times only mean something once nearly every run finishes: early in a
// strict curriculum a mistake ends the run, so the "time" is of short runs.
const timed = (p) => (p.finish >= 0.95 ? p.total : null)

const legend = (items) => `<div class="legend">${items.map(([label, color]) => `<span><i style="background:${color}"></i>${label}</span>`).join('')}</div>`

function medianGap(gaps) {
  const m = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]
  return `On the median layout it is ${fmt(Math.abs(m), 2)} s ${m < 0 ? 'faster' : 'slower'} than the ace.`
}
// Where the bot is far off gold, the gap says more about the bot than the AI.
function weakBot(results, gaps) {
  const names = [...new Set(results.filter((r, i) => gaps[i] < -5 && r.medals && r.ace > r.medals[2]).map((r) => r.name.replace(' (mirror)', '')))]
  if (!names.length) return ''
  return ` The ace is slower than bronze on ${names.join(' and ')}, so read ${names.length > 1 ? 'those bars' : 'that bar'} as a weak bot rather than a superhuman AI.`
}

function render(data) {
  const { policy, results, unseen } = data
  const finished = results.filter((r) => r.ai.finished).length
  const medals = results.map((r) => medalOf(r.ai.total, r.medals))
  const withMedal = medals.filter(Boolean).length
  const falls = results.reduce((n, r) => n + r.ai.falls, 0)
  document.querySelectorAll('[data-k="obs"]').forEach((el) => (el.textContent = policy.obs))
  document.querySelectorAll('[data-k="unseen"]').forEach((el) => (el.textContent = unseen.length))
  if (data.sps) document.querySelectorAll('[data-k="sps"]').forEach((el) => (el.textContent = (Math.round(data.sps / 500) * 500).toLocaleString('en-US')))

  $('stats').innerHTML = [
    [policy.obs, 'inputs'],
    [policy.actions, 'actions, ' + policy.decisionsPerSecond + ' per second'],
    [(policy.params / 1000).toFixed(0) + 'k', 'weights, ' + policy.hidden.join(' × ') + ' MLP'],
    [(policy.trainedSteps / 1e6).toFixed(0) + 'M', 'training decisions'],
    [`${finished}/${results.length}`, 'daily layouts finished'],
    [`${withMedal}/${results.length}`, 'with a medal'],
  ]
    .map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`)
    .join('')

  // Ablation: missed gates and run time over training, per recipe.
  if (data.ablation.length) {
    const groups = data.ablation.map((g, k) => ({ ...g, color: COLORS[k % COLORS.length] }))
    const chart = (value, yLabel, opts) =>
      lineChart({
        series: groups.map((g) => ({ color: g.color, lines: g.runs.map((r) => smooth(r.map((p) => ({ x: p.steps, y: value(p) })), 2)), bold: smooth(meanCurve(g.runs, value), 2) })),
        xLabel: 'decisions',
        yLabel,
        ...opts,
      })
    $('ablation').innerHTML =
      `<p class="title">Slalom sprint, three recipes × ${groups[0].runs.length} seeds</p><p class="sub">Thin lines are single seeds, thick the mean (stochastic policy during training).</p>` +
      legend(groups.map((g) => [g.label, g.color])) +
      `<div class="grid-2"><div>${chart((p) => p.misses, 'gates missed per run', { yMin: 0, yFmt: (v) => fmt(v, 1) })}</div><div>${chart(timed, 'run time incl. penalties (s)', {})}</div></div>`
    const end = groups.map((g) => ({ label: g.label, misses: mean(g.runs.map((r) => r.at(-1).misses)), total: mean(g.runs.map((r) => r.at(-1).total)) }))
    $('ablation-note').textContent =
      'After 2M decisions: ' + end.map((e) => `${e.label} misses ${fmt(e.misses, 2)} gates a run (${fmt(e.total, 1)} s)`).join('; ') + '.'
  }

  // Results: AI against the scripted ace and the medal times.
  const gaps = results.map((r) => r.ai.total - r.ace)
  const faster = gaps.filter((g) => g < 0).length
  $('results-lede').textContent =
    `The greedy policy (the one the game races with) on every daily track in both directions, against the scripted "ace" bot: perfect reactions, no programmed mistakes, and the best of every route and three seeds. ` +
    `It finishes ${finished} of ${results.length} layouts with ${falls ? falls + ' falls' : 'no falls'}, earns a medal on ${withMedal}, and beats the ace on ${faster}. ` +
    medianGap(gaps) +
    weakBot(results, gaps)
  const w = 720,
    rowH = 18,
    pad = 170,
    span = Math.max(3, ...gaps.map(Math.abs))
  const X = (g) => pad + ((g + span) / (2 * span)) * (w - pad - 20)
  let svg = `<svg viewBox="0 0 ${w} ${results.length * rowH + 30}">`
  svg += `<line class="ref" x1="${X(0)}" x2="${X(0)}" y1="0" y2="${results.length * rowH}"/>`
  results.forEach((r, i) => {
    const y = i * rowH + 12,
      g = gaps[i]
    svg += `<text x="${pad - 8}" y="${y + 4}" text-anchor="end">${r.name}</text>`
    svg += `<rect x="${Math.min(X(0), X(g))}" y="${y - 5}" width="${Math.abs(X(g) - X(0))}" height="10" rx="3" fill="${g < 0 ? 'var(--ai)' : 'var(--c1)'}"/>`
  })
  svg += `<text x="${X(-span)}" y="${results.length * rowH + 22}">AI faster ←</text><text x="${X(span)}" y="${results.length * rowH + 22}" text-anchor="end">→ ace faster</text>`
  $('results-chart').innerHTML = `<p class="title">AI time minus ace time, seconds</p>` + svg + '</svg>'
  // One row per track: forward / mirrored.
  const rows = []
  results.forEach((r, i) => {
    const base = r.id.replace('/mirror', '')
    let row = rows.find((x) => x.id === base)
    if (!row) rows.push((row = { id: base, name: r.name.replace(' (mirror)', ''), tier: r.tier, medals: r.medals, runs: [] }))
    row.runs.push({ ...r, medal: medals[i] })
  })
  const both = (row, f) => row.runs.map(f).join('<small> / </small>')
  $('results').innerHTML =
    `<tr><th>Track</th><th class="num">AI (s)</th><th class="num">Ace bot (s)</th><th class="num">Gold</th><th>AI medals</th></tr>` +
    rows
      .map(
        (row) =>
          `<tr><td>${row.name}${row.tier ? ` <small class="tier">${row.tier}</small>` : ''}</td><td class="num">${both(row, (r) => fmt(r.ai.total))}</td><td class="num">${both(row, (r) => fmt(r.ace))}</td><td class="num">${row.medals ? fmt(row.medals[0], 1) : '–'}</td><td>${row.runs.map((r) => `<i class="medal ${r.medal ?? 'none'}" title="${r.medal ?? 'no medal'}"></i>`).join('')}</td></tr>`,
      )
      .join('') +
    `<tr><td colspan="5" class="foot">Forward / mirrored. The daily rotation runs every track both ways.</td></tr>`

  // Unseen tracks: AI time against ace time.
  const pts = unseen.filter((u) => u.finished && Number.isFinite(u.ace))
  const lo = Math.min(...pts.flatMap((u) => [u.ai, u.ace])) - 2,
    hi = Math.max(...pts.flatMap((u) => [u.ai, u.ace])) + 2
  const S = 300,
    P = 40
  const sc = (v) => P + ((v - lo) / (hi - lo)) * (S - P - 10)
  let us = `<svg viewBox="0 0 ${S} ${S}" style="max-width:420px">`
  us += `<line class="ref" x1="${sc(lo)}" y1="${S - sc(lo)}" x2="${sc(hi)}" y2="${S - sc(hi)}"/>`
  for (const v of [lo, (lo + hi) / 2, hi]) us += `<text x="${sc(v)}" y="${S - 6}" text-anchor="middle">${fmt(v, 0)}</text><text x="${P - 6}" y="${S - sc(v) + 4}" text-anchor="end">${fmt(v, 0)}</text>`
  for (const u of pts) us += `<circle cx="${sc(u.ace)}" cy="${S - sc(u.ai)}" r="4" fill="var(--ai)" opacity=".75"/>`
  us += `<text x="${S}" y="${S + 8}" text-anchor="end">ace bot (s)</text><text x="${P}" y="${P - 18}">AI (s)</text></svg>`
  $('unseen').innerHTML = `<p class="title">Run time on unseen generated tracks</p><p class="sub">Each dot is one track. Below the dashed line, the AI was faster than the ace.</p>` + us
  const done = unseen.filter((u) => u.finished).length
  const won = pts.filter((u) => u.ai < u.ace).length
  $('unseen-note').textContent = `Finished ${done} of ${unseen.length}; faster than the ace on ${won}; average gap ${fmt(mean(pts.map((u) => u.ai - u.ace)), 2)} s; ${fmt(mean(unseen.map((u) => u.hits)), 2)} tree or rock strikes a run.`

  // Fine-tune curves.
  if (data.curves.length) {
    const groups = data.curves.map((g, k) => ({ ...g, color: COLORS[(k + 3) % COLORS.length] }))
    $('curves').innerHTML =
      `<p class="title">Average run time while fine-tuning</p><p class="sub">All training courses mixed together, stochastic policy.</p>` +
      legend(groups.map((g) => [g.label, g.color])) +
      lineChart({ series: groups.map((g) => ({ color: g.color, lines: [], bold: smooth(meanCurve(g.runs.map((r) => r.slice(3)), timed), 3) })), xLabel: 'decisions', yLabel: 'seconds', width: 720, height: 220 })
  } else $('curves').hidden = true

  $('generated').textContent = 'Numbers from rl/showcase.json, ' + data.generated + '.'
}

fetch('rl/showcase.json')
  .then((r) => r.json())
  .then(render)
  .catch((err) => console.error('showcase data:', err))
