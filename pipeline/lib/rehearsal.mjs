// Rehearsal days: synthetic players (the src/opponents bots) ski a day's
// course and submit through the real handler, so the whole pipeline can be
// tried before real players exist. Pure JavaScript: the admin page runs it in
// the browser, pipeline/simulate.mjs from the command line. Never post a video
// made from these: their ids start with 5e000000- and the reel is watermarked.
import { submitRun } from '../../server/handlers.mjs'
import { dailyCourse, hashText, dailyRandom } from '../../src/daily/Daily.mjs'
import { encodeInputs } from '../../src/race/Inputs.mjs'
import { simFingerprint } from '../../src/race/Replay.mjs'
import { randomSkill, skiBot } from './bot.mjs'

export const SYNTHETIC_ID = /^5e000000-/
const SOURCES = ['instagram', 'instagram', 'instagram', 'direct', 'direct', 'reddit', 'tiktok']
const COUNTRIES = ['US', 'US', 'US', 'CA', 'GB', 'DE', 'FR', 'NO', 'CH', 'AT', 'JP', 'AU']

// onProgress(playersDone, players) after each player; it may return a promise
// (the admin page uses that to let the browser breathe).
export async function simulateDay(store, { date, players, seed = 1, onProgress }) {
  const course = dailyCourse(date)
  const rand = dailyRandom(hashText(date) ^ seed)
  const now = Date.parse(date + 'T12:00:00Z')
  const hex = (n) => n.toString(16).padStart(12, '0')
  let runs = 0
  for (let i = 0; i < players; i++) {
    const playerId = `5e000000-0000-4000-8000-${hex(hashText('bot' + seed + ':' + i))}`
    const skill = randomSkill(rand)
    const attempts = 1 + Math.floor(Math.pow(rand(), 2) * 5)
    const country = COUNTRIES[Math.floor(rand() * COUNTRIES.length)]
    for (let a = 1; a <= attempts; a++) {
      const run = skiBot(course, skill, Math.floor(rand() * 2 ** 31))
      if (!run.done) continue
      await submitRun(
        store,
        {
          playerId,
          dateKey: date,
          mode: 'daily',
          course: course.courseId,
          fingerprint: simFingerprint(),
          attempt: a,
          claim: { frames: run.frames, penalty: run.penalty, bonus: run.bonus || 0 },
          inputs: encodeInputs(run.input),
          client: { device: rand() < 0.7 ? 'touch' : 'keyboard', tz: 'UTC' },
          origin: { source: SOURCES[Math.floor(rand() * SOURCES.length)], campaign: 'synthetic' },
        },
        { now, country },
      )
      runs++
    }
    await onProgress?.(i + 1, players)
  }
  return { players, runs, day: course.day }
}
