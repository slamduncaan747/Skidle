// Settings shared by the game's rivals (Rivals.mjs) and admin.html. No DOM
// and no Three.js here, so the admin page and tests can import it.

// How many rivals this browser shows in the game; admin.html sets it. 0 = off.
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
