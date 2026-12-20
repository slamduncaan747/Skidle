// A run is fully described by the keys held on each 60 Hz tick, because
// stepSkier is deterministic. Runs are stored as run-length encoded bitmasks:
// one letter for the mask (A-Z then a-f covers 0..31) followed by a decimal
// repeat count, e.g. "E120A3C45". A 70 s human run is typically 1-3 KB.

const INPUT_BITS = ['left', 'right', 'tuck', 'brake', 'hop']
const MASK_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef'

export function inputMask(keys) {
  let mask = 0
  for (let i = 0; i < INPUT_BITS.length; i++)
    if (keys[INPUT_BITS[i]]) mask |= 1 << i
  return mask
}

export function maskKeys(mask) {
  const keys = {}
  for (let i = 0; i < INPUT_BITS.length; i++)
    keys[INPUT_BITS[i]] = (mask & (1 << i)) !== 0
  return keys
}

// Append one tick to a run-length list of [mask, count] pairs.
export function recordInput(pairs, mask) {
  const last = pairs[pairs.length - 1]
  if (last && last[0] === mask) last[1]++
  else pairs.push([mask, 1])
}

export function encodeInputs(pairs) {
  let out = ''
  for (const [mask, count] of pairs) out += MASK_LETTERS[mask] + count
  return out
}

export function decodeInputs(text) {
  if (typeof text !== 'string' || !/^([A-Za-f]\d+)*$/.test(text))
    throw new Error('Malformed input stream')
  const pairs = []
  for (const [, letter, count] of text.matchAll(/([A-Za-f])(\d+)/g))
    pairs.push([MASK_LETTERS.indexOf(letter), Number(count)])
  return pairs
}

export function inputTicks(pairs) {
  let n = 0
  for (const [, count] of pairs) n += count
  return n
}

// Walk an encoded stream one tick at a time without expanding it.
export function inputCursor(text) {
  const pairs = typeof text === 'string' ? decodeInputs(text) : text
  let i = 0,
    used = 0
  const cache = new Map()
  return {
    next() {
      while (i < pairs.length && used >= pairs[i][1]) {
        i++
        used = 0
      }
      if (i >= pairs.length) return null
      used++
      const mask = pairs[i][0]
      if (!cache.has(mask)) cache.set(mask, maskKeys(mask))
      // Fresh copy so callers may not mutate the shared cached object.
      return { ...cache.get(mask) }
    },
  }
}
