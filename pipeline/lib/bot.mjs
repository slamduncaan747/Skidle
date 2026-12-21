// Synthetic skiers for rehearsing the pipeline before real players exist.
// They are the human-like bots from src/opponents (route choice, reaction lag,
// tucks, clipped trees), driven headless on the real physics, so their runs
// record inputs, replay and verify exactly like a player's. This wrapper only
// keeps the pipeline's small API; tune the riding itself in src/opponents.
import { Run } from '../../src/race/Run.mjs'
import { BotDriver } from '../../src/opponents/BotDriver.mjs'
import { makePersona, sampleSkill } from '../../src/opponents/Personas.mjs'

// An ace that never plans a mistake. It can still clip a tree now and then,
// like the opponents' aces do.
export const PERFECT = Object.freeze({ skill: 1, mistakeRate: 0 })

// A skill for one synthetic player. level in [0, 1]; by default drawn from
// the opponents' daily-game spread (many casual players, a few aces).
export function randomSkill(rand, level = sampleSkill(rand)) {
  return { skill: Math.max(0, Math.min(1, level)) }
}

// Ski one run. Returns the finished Run, including its recorded inputs.
// The seed picks the persona's quirks and every dice roll, so the same
// (course, skill, seed) always skis the same run.
export function skiBot(course, skill = PERFECT, seed = 1, maxTicks = 60 * 240) {
  const { skill: level, ...overrides } = skill
  const driver = new BotDriver(course, makePersona(seed >>> 0, level, overrides))
  const run = new Run(course)
  driver.reset(run)
  while (!run.done && run.frames < maxTicks) run.advance(driver.keys(run))
  return run
}
