import { dailyTrack, TIERS } from '../tracks/Daily.mjs'

// The daily puzzle as the infrastructure sees it: a calendar date key
// (YYYY-MM-DD, the player's local date) mapped onto the game's track rotation
// in tracks/Daily.mjs. Days roll over at local midnight, like Wordle, so the
// same date always gives every player the same course and puzzle number.
export const GAME_NAME = 'Skiddle'
// Puzzle #1. Must match FIRST_DAY in tracks/Daily.mjs (a test checks it).
export const LAUNCH_DATE = '2026-12-20'
const DAY_MS = 86400000

export function localDateKey(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return (
    date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate())
  )
}

function dateKeyMs(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

export function isDateKey(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    new Date(dateKeyMs(value)).toISOString().slice(0, 10) === value
  )
}

export function puzzleNumber(dateKey) {
  return Math.round((dateKeyMs(dateKey) - dateKeyMs(LAUNCH_DATE)) / DAY_MS) + 1
}

export function dateKeyForPuzzle(day) {
  return new Date(dateKeyMs(LAUNCH_DATE) + (day - 1) * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

// FNV-1a, shared by aliases, colours and fingerprints.
export function hashText(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

// Mulberry32: small, fast and identical on every JS engine.
export function dailyRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Today's level from the track rotation, tagged with what the server, the
// leaderboard and the video pipeline need. courseId names the exact layout
// (track, mirror, date), so a run can only be submitted for the course it
// was skied on. Each day has three tiers, each with its own board: the run's
// mode is its tier.
export const DAILY_TIERS = TIERS
export function dailyCourse(dateKey = localDateKey(), tier = 'medium') {
  const [y, m, d] = dateKey.split('-').map(Number)
  // The game's own daily level (with its record key and puzzle number).
  const level = dailyTrack(new Date(y, m - 1, d), tier)
  return Object.assign(level, {
    courseId: level.def.id + (level.mirrored ? '/mirror' : '') + '@' + dateKey,
    mode: tier,
    dateKey,
    day: level.daily,
    title: GAME_NAME + ' #' + level.daily,
  })
}
