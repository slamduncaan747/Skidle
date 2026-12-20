import { sunridge } from '../levels/Sunridge.mjs'

// Puzzle #1 is played on LAUNCH_DATE. Days roll over at the player's local
// midnight, like Wordle, so a puzzle number is tied to a calendar date and
// the same date always produces the same course for every player.
export const GAME_NAME = 'Skiddle'
export const LAUNCH_DATE = '2026-12-21'
const DAY_MS = 86400000

// Hand-built levels go here and win over the seeded layout for their date:
//   SCHEDULE['2027-01-01'] = (sprint) => ({ ...sunridge(sprint), gates: [...] })
// Each entry must return a full course object, as sunridge() does.
export const SCHEDULE = {}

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

export function dayNumber(dateKey) {
  return Math.round((dateKeyMs(dateKey) - dateKeyMs(LAUNCH_DATE)) / DAY_MS) + 1
}

export function dateKeyForDay(day) {
  return new Date(dateKeyMs(LAUNCH_DATE) + (day - 1) * DAY_MS)
    .toISOString()
    .slice(0, 10)
}

// FNV-1a, shared by the layout seed, aliases and fingerprints.
export function hashText(text) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}

// Mulberry32: small, fast and identical on every JS engine.
export function seededRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const tenth = (v) => Math.round(v * 10) / 10

// Eight alternating slalom gates and a powder-glade tree line, varied by date.
// Bounds keep every layout inside the slalom zone (140-400 m) and the glade
// (768-932 m), and are covered by a test that a steering bot clears them.
export function dailyLayout(dateKey) {
  const rand = seededRandom(hashText(GAME_NAME + ':' + dateKey))
  const between = (a, b) => a + (b - a) * rand()
  const gates = []
  let side = rand() < 0.5 ? -1 : 1
  let z = between(158, 168)
  const drift = between(-2, 2)
  for (let i = 0; i < 8; i++) {
    const x = drift * Math.sin((i / 7) * Math.PI) + side * between(4.8, 6.6)
    gates.push({
      z: -tenth(z),
      x: tenth(x),
      side: side < 0 ? 'LEFT' : 'RIGHT',
      color: side < 0 ? 'RED' : 'BLUE',
    })
    z += between(27, 32)
    side = -side
  }
  const trees = []
  const count = 6 + Math.floor(rand() * 4)
  const spacing = 140 / count
  for (let i = 0; i < count; i++)
    trees.push({
      x: tenth(between(-18, -6)),
      z: -tenth(782 + i * spacing + between(0, spacing * 0.5)),
      r: 0.85,
    })
  return { gates, trees }
}

export function dailyCourse(dateKey = localDateKey(), sprint = false) {
  const day = dayNumber(dateKey)
  const base = SCHEDULE[dateKey]?.(sprint) ?? {
    ...sunridge(sprint),
    ...dailyLayout(dateKey),
  }
  return {
    ...base,
    trees: sprint ? [] : base.trees,
    id: 'sunridge@' + dateKey + (sprint ? '/sprint' : ''),
    mode: sprint ? 'sprint' : 'daily',
    dateKey,
    day,
    title: GAME_NAME + ' #' + day,
  }
}
