import { tracks } from './Tracks.mjs'
import { buildTrack } from './Track.mjs'

// Daily rotation. Day 1 is 20 December 2026 in the player's own time zone.
// Every day has three tracks, one per tier. Each tier cycles its own tracks
// in order; every other lap runs mirrored, so a track comes back as a new line.
export const TIERS = ['easy', 'medium', 'hard']
const FIRST_DAY = Date.UTC(2026, 11, 20)

export function dayNumber(date = new Date()) {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((local - FIRST_DAY) / 86400000) + 1
}

// Interim tiering until every def carries `tier`: piste rating decides.
const tierOf = (def) => def.tier ?? (def.rating <= 1 ? 'easy' : def.rating <= 3 ? 'medium' : 'hard')
export const tierTracks = (tier) => tracks.filter((def) => tierOf(def) === tier)

export function dailyPick(date = new Date(), tier = 'medium') {
  const n = dayNumber(date),
    pool = tierTracks(tier),
    i = (((n - 1) % pool.length) + pool.length) % pool.length
  const lap = Math.floor((n - 1) / pool.length)
  return { number: n, tier, def: pool[i], mirrored: ((lap % 2) + 2) % 2 === 1 }
}

export function dailyTrack(date = new Date(), tier = 'medium') {
  const pick = dailyPick(date, tier)
  const level = buildTrack(pick.def, pick.mirrored)
  level.daily = pick.number
  level.tier = tier
  level.recordKey = 'daily.v6.' + pick.number + '.' + tier
  return level
}

export function dailyTracks(date = new Date()) {
  return Object.fromEntries(TIERS.map((tier) => [tier, dailyTrack(date, tier)]))
}

export function trackById(id, mirrored = false) {
  const def = tracks.find((t) => t.id === id)
  if (!def) return undefined
  const level = buildTrack(def, mirrored)
  level.recordKey = 'track.v4.' + id + (mirrored ? '.mirror' : '')
  return level
}
