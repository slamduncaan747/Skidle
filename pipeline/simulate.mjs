// Fill a LOCAL data folder with synthetic players so the pipeline can be
// tested before real players exist. Runs go through the real submit handler.
// Synthetic data is for rehearsal only: never post a video made from it.
//
//   node pipeline/simulate.mjs --date 2026-12-21 --players 300 [--data .data]
import { parseArgs } from 'node:util'
import { submitRun } from '../server/handlers.mjs'
import { fileStore } from '../server/stores/file.mjs'
import { dailyCourse, hashText, localDateKey, seededRandom } from '../src/daily/Daily.mjs'
import { encodeInputs } from '../src/race/Inputs.mjs'
import { simFingerprint } from '../src/race/Replay.mjs'
import { randomSkill, skiBot } from './lib/bot.mjs'

const SOURCES = ['instagram', 'instagram', 'instagram', 'direct', 'direct', 'reddit', 'tiktok']
const COUNTRIES = ['US', 'US', 'US', 'CA', 'GB', 'DE', 'FR', 'NO', 'CH', 'AT', 'JP', 'AU']

export async function simulateDay(store, { date, players, seed = 1 }) {
  const course = dailyCourse(date)
  const rand = seededRandom(hashText(date) ^ seed)
  const now = Date.parse(date + 'T12:00:00Z')
  const hex = (n) => n.toString(16).padStart(12, '0')
  let runs = 0
  for (let i = 0; i < players; i++) {
    const playerId = `5e000000-0000-4000-8000-${hex(hashText('bot' + seed + ':' + i))}`
    const skill = randomSkill(rand, Math.pow(rand(), 0.8))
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
          claim: { frames: run.frames, penalty: run.penalty },
          inputs: encodeInputs(run.input),
          client: { device: rand() < 0.7 ? 'touch' : 'keyboard', tz: 'UTC' },
          origin: { source: SOURCES[Math.floor(rand() * SOURCES.length)], campaign: 'synthetic' },
        },
        { now, country },
      )
      runs++
    }
  }
  return { players, runs, day: course.day }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      date: { type: 'string', default: localDateKey() },
      players: { type: 'string', default: '200' },
      data: { type: 'string', default: '.data' },
      seed: { type: 'string', default: '1' },
    },
  })
  const result = await simulateDay(fileStore(values.data), {
    date: values.date,
    players: Number(values.players),
    seed: Number(values.seed),
  })
  console.log(`Simulated ${result.players} players, ${result.runs} runs for day ${result.day} in ${values.data}`)
}
