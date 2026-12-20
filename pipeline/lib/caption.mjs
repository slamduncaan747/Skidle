import { GAME_NAME } from '../../src/daily/Daily.mjs'

export const seconds = (ms) => (ms / 1000).toFixed(2) + ' s'

// The most interesting shortcut fact: whether the winner took it, and how
// many others dared to.
function popularLine(stats) {
  if (!stats.lines?.length || stats.players < 2) return null
  const top = stats.lines.reduce((a, b) => (b.pct > a.pct ? b : a))
  if (!top.players) return `Nobody took ${stats.lines[0].name}.`
  const won = stats.lines.find((l) => l.winner)
  return (
    `${Math.round(top.pct)}% took ${top.name}.` +
    (won ? ` The winner went through ${won.name}.` : ' The winner stayed on the main line.')
  )
}
const count = (n) => n.toLocaleString('en-US')
const MEDALS = ['🥇', '🥈', '🥉']

export const DEFAULT_TAGS = [
  '#' + GAME_NAME.toLowerCase(),
  '#dailygame',
  '#skiing',
  '#skigame',
  '#indiegame',
  '#browsergame',
]

// Instagram caption for the day's reel. Only uses real numbers from stats.
export function caption(stats, { cta = 'New mountain every day. Link in bio.', tags = DEFAULT_TAGS } = {}) {
  const title = `${GAME_NAME} #${stats.day}`
  const track = stats.track ? ` · ${stats.track.name}` : ''
  if (!stats.players)
    return [`${title}${track} ⛷️`, '', 'Fresh powder, no tracks yet. Be the first down.', '', cta, '', tags.join(' ')].join('\n')
  const lines = [
    stats.players === 1
      ? `${title}${track} · one skier ⛷️`
      : `${title}${track} · ${count(stats.players)} skiers, one mountain ⛷️`,
    '',
  ]
  stats.leaderboard.slice(0, 3).forEach((row, i) =>
    lines.push(`${MEDALS[i]} ${row.alias} · ${seconds(row.totalMs)}`),
  )
  lines.push('')
  const facts = []
  const line = popularLine(stats)
  if (line) facts.push(line)
  if (stats.hardestGate && stats.players > 1)
    facts.push(`Gate ${stats.hardestGate.gate} caught ${Math.round(stats.hardestGate.missPct)}% of runs.`)
  if (stats.players > 1) {
    facts.push(
      stats.cleanPct >= 50
        ? `${Math.round(stats.cleanPct)}% of skiers ran clean.`
        : `Only ${Math.round(stats.cleanPct)}% of skiers ran clean.`,
    )
    facts.push(`Median time ${seconds(stats.medianMs)}.`)
  }
  if (stats.countries.length > 1) facts.push(`Skiers from ${stats.countries.length} countries.`)
  if (facts.length) lines.push(facts.join(' '), '')
  lines.push(cta, '', tags.join(' '))
  return lines.join('\n')
}
