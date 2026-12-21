import { GAME_NAME } from './Daily.mjs'

// Spoiler-free result text for pasting into chats and stories:
//   Skiddle #12 · Fox Run ⛷️ 47.32 s
//   🟩🟩🟥🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩🟩
//   Shortcuts 1/2 · ⭐2 · 🌲 · #14 of 1,203
export function shareText(course, run, standing, url) {
  const gates = run.gateLog.map((clean) => (clean ? '🟩' : '🟥')).join('')
  const extras = []
  const branches = course.lanes ? course.lanes.length - 1 : 0
  if (branches) extras.push('Shortcuts ' + run.lanes.size + '/' + branches)
  else if (course.rollers.length) extras.push('Pumps ' + run.pumps + '/' + course.rollers.length)
  if (run.bonus) extras.push('⭐' + run.bonus)
  if (run.grazes) extras.push('🌲'.repeat(Math.min(3, run.grazes)))
  if (standing?.rank)
    extras.push('#' + standing.rank + ' of ' + standing.players.toLocaleString('en-US'))
  return [
    GAME_NAME + ' #' + course.day + ' · ' + course.name + ' ⛷️ ' + run.total.toFixed(2) + ' s',
    gates,
    extras.join(' · '),
    url,
  ]
    .filter(Boolean)
    .join('\n')
}
