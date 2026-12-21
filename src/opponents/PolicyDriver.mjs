// Runs a trained RL policy (exported by rl/export.py) as a racer.
// The policy is a small multilayer perceptron stored as JSON:
//   { format: 'skidle-policy', obs_version, frame_skip, obs_mean, obs_std,
//     obs_clip, layers: [{ weight: [out][in], bias: [out], activation }] }
import { OBS_SIZE, OBS_VERSION, SKI_ACTIONS, actionKeys, encodeObservation } from './Observation.mjs'
import { seededRandom } from './Random.mjs'

export function checkPolicy(policy) {
  if (policy?.format !== 'skidle-policy') throw new Error('Not a Skidle policy file')
  if (policy.obs_version !== OBS_VERSION)
    throw new Error(`Policy was trained on observation v${policy.obs_version}; the game encodes v${OBS_VERSION}. Retrain or export again.`)
  if (policy.obs_size !== OBS_SIZE || policy.n_actions !== SKI_ACTIONS.length)
    throw new Error('Policy input or output size does not match this game build')
  return policy
}

// Policies uploaded in admin.html live in this browser's localStorage under
// this prefix, and pages load them as 'local:<name>'.
export const LOCAL_POLICY_PREFIX = 'skiddle.admin.policy.'

// A policy by path ('rl/policies/allround.json') or 'local:<name>'.
export async function loadPolicy(ref, storage = null) {
  if (ref.startsWith('local:')) {
    const text = storage?.getItem(LOCAL_POLICY_PREFIX + ref.slice(6))
    if (!text) throw new Error('No policy named ' + ref.slice(6) + ' in this browser')
    return JSON.parse(text)
  }
  const res = await fetch(ref)
  if (!res.ok) throw new Error(ref + ': ' + res.status)
  return res.json()
}

// Forward pass: normalised observation -> action logits.
export function policyLogits(policy, obs) {
  const clipAt = policy.obs_clip ?? 10
  let x = Array.from(obs, (v, j) => {
    const z = (v - policy.obs_mean[j]) / policy.obs_std[j]
    return z < -clipAt ? -clipAt : z > clipAt ? clipAt : z
  })
  for (const layer of policy.layers) {
    const y = new Array(layer.bias.length)
    for (let o = 0; o < y.length; o++) {
      const row = layer.weight[o]
      let sum = layer.bias[o]
      for (let k = 0; k < x.length; k++) sum += row[k] * x[k]
      y[o] = layer.activation === 'tanh' ? Math.tanh(sum) : layer.activation === 'relu' ? Math.max(0, sum) : sum
    }
    x = y
  }
  return x
}

export class PolicyDriver {
  /**
   * options.greedy       always take the most likely action (default true)
   * options.temperature  >1 for looser, more varied driving when sampling
   * options.seed         sampling seed
   */
  constructor(course, policy, options = {}) {
    this.course = course
    this.policy = checkPolicy(policy)
    this.options = { greedy: true, temperature: 1, seed: 1, ...options }
    this.obs = new Float32Array(OBS_SIZE)
    this.reset()
  }
  reset() {
    this.rand = seededRandom(this.options.seed)
    this.action = 1
    this.held = actionKeys(1)
  }
  choose(logits) {
    if (this.options.greedy) return logits.indexOf(Math.max(...logits))
    const t = this.options.temperature
    const top = Math.max(...logits)
    const w = logits.map((l) => Math.exp((l - top) / t))
    let r = this.rand() * w.reduce((a, b) => a + b, 0)
    for (let k = 0; k < w.length; k++) if ((r -= w[k]) <= 0) return k
    return w.length - 1
  }
  // Decide every frame_skip ticks, exactly as in training, and hold between.
  keys(run) {
    if (run.frames % (this.policy.frame_skip ?? 1) === 0) {
      encodeObservation(run, this.obs)
      this.action = this.choose(policyLogits(this.policy, this.obs))
      this.held = actionKeys(this.action)
    }
    return this.held
  }
}
