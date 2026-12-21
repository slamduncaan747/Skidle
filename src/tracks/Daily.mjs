import { tracks, tiers } from './Tracks.mjs'
import { buildTrack } from './Track.mjs'

// Daily rotation. Day 1 is 20 December 2026 in the player's own time zone.
// Every day has three tracks: an easy, a medium and a hard one. Each tier
// cycles its own tracks in order; every other lap runs them mirrored, so a
// track comes back as a new line.
const FIRST_DAY = Date.UTC(2026, 11, 20)
export const TIERS = tiers

export function dayNumber(date = new Date()) {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  return Math.round((local - FIRST_DAY) / 86400000) + 1
}

export function tierTracks(tier) {
  if (!TIERS.includes(tier)) throw new Error('unknown tier ' + tier)
  return tracks.filter((t) => t.tier === tier)
}

export function dailyPick(date = new Date(), tier = 'medium') {
  const pack = tierTracks(tier)
  const n = dayNumber(date),
    i = (((n - 1) % pack.length) + pack.length) % pack.length
  const lap = Math.floor((n - 1) / pack.length)
  return { number: n, tier, def: pack[i], mirrored: ((lap % 2) + 2) % 2 === 1 }
}

export function dailyTrack(date = new Date(), tier = 'medium') {
  const pick = dailyPick(date, tier)
  const level = buildTrack(pick.def, pick.mirrored)
  level.daily = pick.number
  level.tier = tier
  level.recordKey = 'daily.v6.' + pick.number + '.' + tier
  return level
}

// Today's three levels, keyed by tier.
export function dailyTracks(date = new Date()) {
  return Object.fromEntries(TIERS.map((tier) => [tier, dailyTrack(date, tier)]))
}

export function trackById(id, mirrored = false) {
  const def = tracks.find((t) => t.id === id)
  if (!def) return undefined
  const level = buildTrack(def, mirrored)
  level.tier = def.tier
  level.recordKey = 'track.v4.' + id + (mirrored ? '.mirror' : '')
  return level
}
