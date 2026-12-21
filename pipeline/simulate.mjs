// Fill a LOCAL data folder with synthetic players so the pipeline can be
// tested before real players exist. Runs go through the real submit handler.
// Synthetic data is for rehearsal only: never post a video made from it.
// The admin page (Videos tab) does the same in the browser.
//
//   node pipeline/simulate.mjs --date 2026-12-21 --players 300 [--data .data]
import { parseArgs } from 'node:util'
import { fileStore } from '../server/stores/file.mjs'
import { localDateKey } from '../src/daily/Daily.mjs'
import { simulateDay } from './lib/rehearsal.mjs'

export { simulateDay }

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
