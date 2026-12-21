import { hashText } from './Daily.mjs'

// Where a finish time sits in the day's field.
//
// Until there are enough real runs, each track gets a modelled field: finish
// times are log-normal, anchored to the track's medals so that gold beats
// about 93% of skiers and bronze a little under half. A small per-track
// offset (from the track id and date) keeps the numbers from looking
// identical every day. The model is deterministic and monotonic: the same
// time always gives the same answer, and a faster time never ranks lower.
//
// To switch to real data, pass the day's real finish times as `field`
// (seconds, any order); with MIN_REAL or more of them the model is ignored.
export const MIN_REAL = 50

function erf(x) {
  // Abramowitz and Stegun 7.1.26, good to 1.5e-7.
  const s = Math.sign(x),
    a = Math.abs(x),
    t = 1 / (1 + 0.3275911 * a)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-a * a)
  return s * y
}
const normalCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2))

// Log-normal parameters for a track's modelled field.
export function fieldModel(course) {
  const [gold, , bronze] = course.def?.medals ?? [40, 44, 49]
  const h = hashText((course.def?.id ?? course.name ?? '') + '@' + (course.dateKey ?? ''))
  // Gold beats 91.5-94.5% of the field, bronze 41-49%.
  const goldBeats = 0.915 + ((h & 0xff) / 255) * 0.03
  const bronzeBeats = 0.41 + (((h >> 8) & 0xff) / 255) * 0.08
  const zGold = inverseCdf(1 - goldBeats),
    zBronze = inverseCdf(1 - bronzeBeats)
  const sigma = (Math.log(bronze) - Math.log(gold)) / (zBronze - zGold)
  return { mu: Math.log(gold) - zGold * sigma, sigma }
}

// Share of the field (0-1) that finished slower than `total`.
export function fasterThan(course, total, field) {
  if (field && field.length >= MIN_REAL) {
    const slower = field.filter((t) => t > total).length,
      ties = field.filter((t) => t === total).length
    return (slower + ties / 2) / field.length
  }
  return 1 - modelCdf(fieldModel(course), total)
}
// Most of the field is the log-normal; a slow tail (crashes, first tries,
// people braking all the way down) makes up the rest.
const TAIL = 0.14
function modelCdf({ mu, sigma }, t) {
  const x = Math.log(t)
  return (1 - TAIL) * normalCdf((x - mu) / sigma) + TAIL * normalCdf((x - mu - 0.3) / (sigma * 2.4))
}

// "82%", "99.4%", "<1%": the way the result card says it.
export function percentLabel(share) {
  const pct = share * 100
  if (pct >= 99) return Math.min(99.9, Math.floor(pct * 10) / 10).toFixed(1) + '%'
  if (pct < 1) return '<1%'
  return Math.floor(pct) + '%'
}

// The modelled field as points for a little distribution curve:
// [{ t, density }] across the field's range, plus where the player sits.
export function fieldCurve(course, steps = 48) {
  const model = fieldModel(course),
    { mu, sigma } = model
  const lo = Math.exp(mu - 2.6 * sigma),
    hi = Math.exp(mu + 3.4 * sigma)
  const pts = [],
    dt = (hi - lo) / steps
  for (let i = 0; i <= steps; i++) {
    const t = lo + dt * i
    pts.push({ t, density: (modelCdf(model, t + dt / 2) - modelCdf(model, t - dt / 2)) / dt })
  }
  return { lo, hi, pts }
}

// Acklam's rational approximation of the inverse normal CDF.
function inverseCdf(p) {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924]
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857]
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878]
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742]
  const q = Math.min(p, 1 - p)
  let x
  if (q < 0.02425) {
    const r = Math.sqrt(-2 * Math.log(q))
    x = (((((c[0] * r + c[1]) * r + c[2]) * r + c[3]) * r + c[4]) * r + c[5]) / ((((d[0] * r + d[1]) * r + d[2]) * r + d[3]) * r + 1)
  } else {
    const r = q - 0.5,
      s = r * r
    x = ((((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r) / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1)
  }
  return p > 0.5 ? -x : x
}
