import { GAME_NAME } from './Daily.mjs'

// Spoiler-free result text for pasting into chats and stories:
//   Skiddle #12 · Hard · Fox Run ⛷️ 47.32 s
//   🌲🪨           (one per tree or rock hit; ✨ No crashes when clean)
//   Shortcuts 1/2 · ⭐2 · #14 of 1,203
// Tracks with gates get a 🟩/🟥 row per gate instead.
export function shareText(course, run, standing, url) {
  const gates = run.gateLog.map((clean) => (clean ? '🟩' : '🟥')).join('')
  const obstacles = [...run.hit].filter((t) => t.kind === 'tree' || t.kind === 'rock')
  const crashes = obstacles.length
    ? obstacles.slice(0, 8).map((t) => (t.kind === 'rock' ? '🪨' : '🌲')).join('')
    : '✨ No crashes'
  const extras = []
  const branches = course.lanes ? course.lanes.length - 1 : 0
  if (branches) extras.push('Shortcuts ' + run.lanes.size + '/' + branches)
  else if (course.rollers.length) extras.push('Pumps ' + run.pumps + '/' + course.rollers.length)
  if (run.bonus) extras.push('⭐' + run.bonus)
  if (gates && run.crashes) extras.push('🌲'.repeat(Math.min(3, run.crashes)))
  if (standing?.rank)
    extras.push('#' + standing.rank + ' of ' + standing.players.toLocaleString('en-US'))
  else if (standing?.pct) extras.push('Faster than ' + standing.pct)
  return [
    GAME_NAME + ' #' + course.day + ' · ' + (course.tier ? course.tier[0].toUpperCase() + course.tier.slice(1) + ' · ' : '') + course.name + ' ⛷️ ' + run.total.toFixed(2) + ' s',
    course.gates.length ? gates : crashes,
    extras.join(' · '),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}
