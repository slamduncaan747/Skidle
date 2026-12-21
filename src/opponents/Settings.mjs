// Settings shared by the game's rivals (Rivals.mjs) and admin.html. No DOM
// and no Three.js here, so the admin page and tests can import it.

// How many rivals this browser shows in the game: the menu's Rivals button
// and admin.html set it. 0 = off.
export const RIVALS_SETTING_KEY = 'skiddle.admin.rivals'

// Bump when bots, physics or the field change, so cached boards are rebuilt.
const RIVALS_BOARD_VERSION = 2
export const RIVALS_CACHE_PREFIX = 'skiddle.rivals.v' + RIVALS_BOARD_VERSION + '.'

// Where the game caches a course's simulated board for one day.
export function rivalsCacheKey(course, date) {
  return RIVALS_CACHE_PREFIX + (course.recordKey ?? course.name) + '.' + date
}

// How many rivals to show: ?rivals=N wins, then this browser's admin setting.
// Players have neither, so they get the plain game.
export function rivalsWanted(search = '', storage = null) {
  const asked = new URLSearchParams(search).get('rivals')
  let saved = null
  try {
    saved = storage?.getItem(RIVALS_SETTING_KEY)
  } catch {}
  const n = Number(asked ?? saved ?? 0)
  return Number.isFinite(n) ? Math.max(0, Math.min(6, Math.round(n))) : 0
}

// Whether an RL-trained skier joins the race too: ?ai=1 / ?ai=0 wins, then
// this browser's setting (the menu's Rivals button, or admin.html).
export const RIVALS_AI_KEY = 'skiddle.admin.rivalsAI'

// The policy the game's AI rival races with.
export const RIVALS_AI_POLICY = 'rl/policies/allround.json'

export function aiWanted(search = '', storage = null) {
  const asked = new URLSearchParams(search).get('ai')
  if (asked !== null) return asked === '1' || asked === 'true'
  try {
    return storage?.getItem(RIVALS_AI_KEY) === '1'
  } catch {
    return false
  }
}

// What the menu's Rivals button cycles through.
export const RIVAL_MODES = Object.freeze([
  Object.freeze({ count: 0, ai: false, label: 'Solo' }),
  Object.freeze({ count: 3, ai: false, label: '3 skiers' }),
  Object.freeze({ count: 3, ai: true, label: '3 + AI' }),
  Object.freeze({ count: 0, ai: true, label: 'AI only' }),
])

export function rivalsMode(search = '', storage = null) {
  return { count: rivalsWanted(search, storage), ai: aiWanted(search, storage) }
}

export function rivalsLabel({ count, ai }) {
  const known = RIVAL_MODES.find((m) => m.count === count && m.ai === ai)
  if (known) return known.label
  return count + (count === 1 ? ' skier' : ' skiers') + (ai ? ' + AI' : '')
}

// The mode after this one; a custom admin count (say 6) moves on to Solo.
export function nextRivalsMode(mode) {
  const i = RIVAL_MODES.findIndex((m) => m.count === mode.count && m.ai === mode.ai)
  const next = RIVAL_MODES[(i + 1) % RIVAL_MODES.length]
  return { count: next.count, ai: next.ai }
}

export function saveRivalsMode(storage, { count, ai }) {
  try {
    storage?.setItem(RIVALS_SETTING_KEY, String(count))
    storage?.setItem(RIVALS_AI_KEY, ai ? '1' : '0')
  } catch {}
}
