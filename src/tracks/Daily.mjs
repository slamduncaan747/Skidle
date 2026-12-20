import { tracks } from './Tracks.mjs'
import { buildTrack } from './Track.mjs'

// Daily rotation. Day 1 is 20 December 2026 in the player's own time zone.
// The pack cycles in order; every other lap runs mirrored, so a track comes
// back as a new line two weeks later.
const FIRST_DAY = Date.UTC(2026, 11, 20)

export function dayNumber(date = new Date()) {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((local - FIRST_DAY) / 86400000) + 1
}

export function dailyPick(date = new Date()) {
  const n = dayNumber(date),
    i = (((n - 1) % tracks.length) + tracks.length) % tracks.length
  const lap = Math.floor((n - 1) / tracks.length)
  return { number: n, def: tracks[i], mirrored: ((lap % 2) + 2) % 2 === 1 }
}

export function dailyTrack(date = new Date()) {
  const pick = dailyPick(date)
  const level = buildTrack(pick.def, pick.mirrored)
  level.daily = pick.number
  level.recordKey = 'daily.v2.' + pick.number
  return level
}

export function trackById(id, mirrored = false) {
  const def = tracks.find((t) => t.id === id)
  return def && buildTrack(def, mirrored)
}
