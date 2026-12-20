import { GAME_NAME } from './Daily.mjs'

// Spoiler-free result text for pasting into chats and stories:
//   Skiddle #12 ⛷️ 47.32 s
//   🟩🟩🟥🟩🟩🟩🟩🟩
//   Pumps 3/3 · #14 of 1,203
export function shareText(course, run, standing, url) {
  const gates = run.gateLog.map((clean) => (clean ? '🟩' : '🟥')).join('')
  const extras = []
  if (course.rollers.length) extras.push('Pumps ' + run.pumps + '/' + course.rollers.length)
  if (run.grazes) extras.push('🌲'.repeat(Math.min(3, run.grazes)))
  if (standing?.rank)
    extras.push('#' + standing.rank + ' of ' + standing.players.toLocaleString('en-US'))
  return [
    GAME_NAME + ' #' + course.day + (course.mode === 'sprint' ? ' sprint' : '') +
      ' ⛷️ ' + run.total.toFixed(2) + ' s',
    gates,
    extras.join(' · '),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}
