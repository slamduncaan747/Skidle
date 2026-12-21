// Skidle gym server: steps batches of skiers with the game's own physics and
// scoring (src/player, src/race) and talks to Python over stdin/stdout.
//
// One JSON request per line in, one JSON reply per line out. Arrays of numbers
// travel as base64 float32 so a step of 64 skiers costs microseconds, not ms.
//
//   {"cmd":"init","num_envs":16,"courses":["corduroy","trail"],"frame_skip":3,"seed":0}
//   {"cmd":"reset"}                      -> {"obs": b64}
//   {"cmd":"step","actions":[0,4,8,...]} -> {"obs","reward","terminated","truncated","infos","final_obs"}
//   {"cmd":"set_courses","courses":[...]}   change the course pool (curriculum)
//   {"cmd":"set_reward","reward":{"miss":4}} change reward weights mid-training
//   init may pass "per_env":["sprint","training:7",...] to pin one course per skier
//   {"cmd":"courses"}                       list course names
//   {"cmd":"demos","episodes":100,"courses":["sprint"]} -> expert bot (obs, action) pairs
//
// Run `node rl/bridge.mjs --selftest` to step random skiers without Python.
import { readdirSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { Run, tick } from '../src/race/Run.mjs'
import { courseCatalog, courseByName, trainingCourse, trainingTrack } from '../src/opponents/Courses.mjs'
import { OBS_NAMES, OBS_SIZE, OBS_VERSION, SKI_ACTIONS, actionKeys, encodeObservation } from '../src/opponents/Observation.mjs'
import { seededRandom } from '../src/opponents/Random.mjs'
import { BotDriver } from '../src/opponents/BotDriver.mjs'
import { makePersona } from '../src/opponents/Personas.mjs'
import { gateWindow } from '../src/opponents/RacingLine.mjs'

const here = dirname(fileURLToPath(import.meta.url))

// Any level module in src/levels whose exported function returns a course
// joins the catalog automatically, so new maps are trainable the day they land.
async function discoverLevels() {
  const found = { ...courseCatalog }
  const known = new Set(Object.values(courseCatalog).map((make) => make().name))
  const dir = join(here, '../src/levels')
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
    try {
      const mod = await import(pathToFileURL(join(dir, file)))
      for (const [name, fn] of Object.entries(mod)) {
        const key = name.toLowerCase()
        if (typeof fn !== 'function' || found[key]) continue
        const course = fn()
        if (known.has(course?.name)) continue
        if (course?.getTerrainHeight && Array.isArray(course.gates) && course.length > 0) found[key] = () => fn()
      }
    } catch {
      // A level that needs arguments or a browser is simply skipped.
    }
  }
  return found
}

// Reward terms, in seconds of race time so they are easy to reason about.
export const DEFAULT_REWARD = {
  ref_speed: 25, // m/s. +1 per (distance a 25 m/s skier covers in 1 s)...
  time: 1, // ...minus 1 per second elapsed: positive only when beating 25 m/s
  miss: 2, // the game's own +2 s penalty for a missed gate
  bonus: 1, // the game's own -1 s for a bonus gate
  gate: 0, // optional bonus per clean gate
  steer_change: 0.004, // small cost per left<->right flip: smoother, more human driving
  gate_shaping: 2, // potential-based nudge toward the correct side of the next gate
  // Strict mode (a training curriculum, not the game's rules): a missed gate ends
  // the run and also costs the rest of the course at reference pace, so missing
  // on purpose to end a slow run early never pays.
  miss_ends_run: false,
}

// Potential for shaping: how far (m) the skier is outside the clean window of
// the next gate (or less than 1 m inside it), counted only when the gate is
// near. Potential-based shaping (Ng et al. 1999) speeds up learning without
// changing which policy is best.
function gatePotential(run) {
  const g = run.course.gates[run.next]
  if (!g) return 0
  const ahead = -g.z + run.player.z
  if (ahead > 60) return 0
  const x = run.player.x
  const w = gateWindow(run.course, g, x)
  const clearance = Math.min(x - w.lo, w.hi - x)
  return -Math.min(8, Math.max(0, 1 - clearance)) / 8
}

class SkiEnv {
  constructor(pool, options, rand) {
    this.pool = pool
    this.options = options
    this.rand = rand
    this.obs = new Float32Array(OBS_SIZE)
  }
  pickCourse() {
    const { pool } = this
    let r = this.rand() * pool.total
    const entry = pool.entries.find((e) => (r -= e.weight) <= 0) ?? pool.entries[0]
    if (entry.name === 'training') return trainingCourse(1 + Math.floor(this.rand() * 1e9))
    if (entry.name === 'trail') return trainingTrack(1 + Math.floor(this.rand() * 1e9))
    return entry.make()
  }
  reset() {
    this.course = this.pickCourse()
    this.run = new Run(this.course)
    this.lastSteer = 0
    this.limit = Math.ceil((this.options.max_seconds ?? this.course.length / 6 + 20) * 60)
    return encodeObservation(this.run, this.obs)
  }
  step(action) {
    const run = this.run,
      w = this.options.reward
    const keys = actionKeys(action)
    const d0 = -run.player.z,
      f0 = run.frames,
      pen0 = run.penalty,
      bonus0 = run.bonus,
      pass0 = run.passed,
      phi0 = gatePotential(run)
    for (let k = 0; k < this.options.frame_skip && !run.done; k++) run.advance(keys)
    const dd = -run.player.z - d0,
      dt = (run.frames - f0) * tick
    const misses = (run.penalty - pen0) / 2,
      clean = run.passed - pass0
    const steer = SKI_ACTIONS[action].steer
    const flip = steer !== 0 && this.lastSteer !== 0 && steer !== this.lastSteer
    if (steer !== 0) this.lastSteer = steer
    let reward = dd / w.ref_speed - dt * w.time - misses * w.miss + clean * w.gate - (flip ? w.steer_change : 0)
    reward += (run.bonus - bonus0) * (w.bonus ?? 0)
    reward += w.gate_shaping * (gatePotential(run) - phi0)
    let terminated = !!run.done
    if (w.miss_ends_run && misses > 0) {
      reward -= (this.course.length + run.player.z) / w.ref_speed
      terminated = true
    }
    const truncated = !terminated && run.frames >= this.limit
    encodeObservation(run, this.obs)
    return { reward, terminated, truncated }
  }
  summary() {
    const r = this.run
    return {
      course: this.course.name,
      length: this.course.length,
      finished: !!r.done,
      total: r.total,
      time: r.time,
      penalty: r.penalty,
      passed: r.passed,
      gates: this.course.gates.length,
      bonus: r.bonus,
      pumps: r.pumps,
      peak_mph: r.peak,
    }
  }
}

function makePool(names, catalog) {
  const entries = names.map((spec) => {
    const [name, weight] = typeof spec === 'string' ? [spec, 1] : [spec.name, spec.weight ?? 1]
    if (name === 'training' || name === 'trail') return { name, weight }
    if (catalog[name]) return { name, weight, make: catalog[name] }
    courseByName(name) // throws a helpful error for unknown names
    return { name, weight, make: () => courseByName(name) }
  })
  return { entries, total: entries.reduce((a, e) => a + e.weight, 0) }
}

const b64 = (f32) => Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength).toString('base64')

export async function createServer() {
  const catalog = await discoverLevels()
  let envs = [],
    options,
    batchObs,
    rewards
  const handlers = {
    courses: () => ({
      courses: [...Object.keys(catalog), 'daily', 'daily:<YYYY-MM-DD>', 'training', 'training:<seed>', 'trail', 'trail:<seed>'],
    }),
    init(msg) {
      options = {
        frame_skip: msg.frame_skip ?? 3,
        max_seconds: msg.max_seconds,
        reward: { ...DEFAULT_REWARD, ...(msg.reward ?? {}) },
      }
      const pool = makePool(msg.courses ?? ['sprint'], catalog)
      const seed = msg.seed ?? 0
      // per_env pins skier i to course per_env[i] (handy for evaluation).
      const poolFor = (i) => (msg.per_env ? makePool([msg.per_env[i]], catalog) : pool)
      envs = Array.from({ length: msg.num_envs ?? 1 }, (_, i) => new SkiEnv(poolFor(i), options, seededRandom(seed * 7919 + i + 1)))
      batchObs = new Float32Array(envs.length * OBS_SIZE)
      rewards = new Float32Array(envs.length)
      return {
        obs_size: OBS_SIZE,
        obs_version: OBS_VERSION,
        obs_names: OBS_NAMES,
        n_actions: SKI_ACTIONS.length,
        action_names: SKI_ACTIONS.map((a) => a.name),
        frame_skip: options.frame_skip,
        reward: options.reward,
        tick,
      }
    },
    // Demonstrations from strong scripted bots, recorded at the policy's decision
    // rate, for behaviour cloning (supervised pre-training of the policy).
    demos(msg) {
      const { episodes = 50, frame_skip = options?.frame_skip ?? 3, seed = 1 } = msg
      const pool = makePool(msg.courses ?? ['sprint'], catalog)
      const picker = new SkiEnv(pool, options ?? { reward: DEFAULT_REWARD }, seededRandom(seed))
      const rand = seededRandom(seed + 99)
      const obs = [],
        actions = [],
        results = []
      const buffer = new Float32Array(OBS_SIZE)
      for (let e = 0; e < episodes; e++) {
        const course = picker.pickCourse()
        const persona = makePersona(Math.floor(rand() * 2 ** 32), 0.9 + rand() * 0.1, { mistakeRate: 0, hops: false, interval: 1, delay: 1 })
        const driver = new BotDriver(course, persona)
        const run = new Run(course)
        while (!run.done && run.frames < 60 * 300) {
          const keys = driver.keys(run)
          if (run.frames % frame_skip === 0) {
            obs.push(...encodeObservation(run, buffer))
            const steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
            actions.push((keys.brake ? 2 : keys.tuck ? 1 : 0) * 3 + steer + 1)
          }
          run.advance(keys)
        }
        results.push({ course: course.name, total: run.total, penalty: run.penalty })
      }
      return { obs: b64(Float32Array.from(obs)), actions, results }
    },
    set_reward(msg) {
      // Shared by every env in this process: used for reward curricula.
      Object.assign(options.reward, msg.reward)
      return { reward: options.reward }
    },
    set_courses(msg) {
      const pool = makePool(msg.courses, catalog)
      for (const env of envs) env.pool = pool
      return { ok: true }
    },
    reset(msg) {
      if (msg.seed != null) envs.forEach((env, i) => (env.rand = seededRandom(msg.seed * 7919 + i + 1)))
      envs.forEach((env, i) => batchObs.set(env.reset(), i * OBS_SIZE))
      return { obs: b64(batchObs) }
    },
    step(msg) {
      const terminated = [],
        truncated = [],
        infos = [],
        finalObs = {}
      envs.forEach((env, i) => {
        const { reward, terminated: term, truncated: trunc } = env.step(msg.actions[i])
        rewards[i] = reward
        terminated.push(term ? 1 : 0)
        truncated.push(trunc ? 1 : 0)
        if (term || trunc) {
          infos.push(env.summary())
          finalObs[i] = b64(env.obs)
          env.reset()
        } else infos.push(null)
        batchObs.set(env.obs, i * OBS_SIZE)
      })
      return { obs: b64(batchObs), reward: b64(rewards), terminated, truncated, infos, final_obs: finalObs }
    },
  }
  return (msg) => {
    const handler = handlers[msg.cmd]
    if (!handler) throw new Error('Unknown command ' + msg.cmd)
    return handler(msg)
  }
}

async function selftest() {
  const handle = await createServer()
  const info = handle({ cmd: 'init', num_envs: 32, courses: ['sprint', 'corduroy', 'comet', 'trail', 'training'] })
  handle({ cmd: 'reset' })
  const rand = seededRandom(3)
  let episodes = 0
  const t0 = performance.now()
  const steps = 3000
  for (let s = 0; s < steps; s++) {
    const out = handle({ cmd: 'step', actions: Array.from({ length: 32 }, () => Math.floor(rand() * info.n_actions)) })
    episodes += out.infos.filter(Boolean).length
  }
  const secs = (performance.now() - t0) / 1000
  console.log(`obs ${info.obs_size}, actions ${info.n_actions}: ${Math.round((steps * 32) / secs)} env steps/s, ${episodes} random episodes finished`)
}

if (process.argv.includes('--selftest')) await selftest()
else if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const handle = await createServer()
  const lines = createInterface({ input: process.stdin })
  for await (const line of lines) {
    if (!line.trim()) continue
    let reply
    try {
      const msg = JSON.parse(line)
      if (msg.cmd === 'close') break
      reply = handle(msg)
    } catch (err) {
      reply = { error: String(err?.stack ?? err) }
    }
    process.stdout.write(JSON.stringify(reply) + '\n')
  }
}
