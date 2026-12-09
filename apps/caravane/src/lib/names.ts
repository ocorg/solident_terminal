// Name matching for Moroccan names written in Latin letters (Mohamed / Mohammed / Mhamed,
// El Idrissi / Elidrissi / Idrissi…). The app only proposes candidates: a person always decides.

/** lowercase, no accents, letters/digits/spaces only, single spaces, tokens sorted (order-free). */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/['-]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(' ')
}

/** Spelling-tolerant skeleton of one token: common transliteration variants fold together. */
function skeletonToken(t: string): string {
  let x = t
  // Particles glued or not: "elidrissi" ~ "el idrissi" ~ "idrissi".
  x = x.replace(/^(el|al|ben|bent|ibn|ait|ould|oulad|bou|abou|abu)(?=[a-z]{3,})/, '')
  x = x
    .replace(/ou/g, 'u')
    .replace(/ph/g, 'f')
    .replace(/kh/g, 'h')
    .replace(/gh/g, 'g')
    .replace(/ch|sh/g, 'c')
    .replace(/q|k/g, 'k')
    .replace(/[aeiouy]/g, '') // vowels carry most of the spelling variation (Fatima / Fatma, Idrissi / Idrisi)
    .replace(/(.)\1+/g, '$1') // doubled letters: Mohammed → Mohamed
  return x || t
}

const PARTICLES = new Set(['el', 'al', 'ben', 'bent', 'ibn', 'ait', 'ould', 'oulad', 'bou', 'abou', 'abu', 'de', 'la'])

/** Skeleton of a full name: tokens skeletonised, particles dropped, sorted. "mohammed el idrissi" → "drs mhmd". */
export function nameKey(s: string): string {
  return normalizeName(s)
    .split(' ')
    .filter((t) => !PARTICLES.has(t))
    .map(skeletonToken)
    .filter(Boolean)
    .sort()
    .join(' ')
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]!
}

const ratio = (a: string, b: string) => (a.length + b.length === 0 ? 1 : 1 - levenshtein(a, b) / Math.max(a.length, b.length))

/**
 * Prepares one name for many comparisons (a list of 1500 people): the other side uses the
 * skeleton and normalised form stored in the database, so nothing is recomputed per row.
 * Score 0..1 = how likely the two names are the same person (skeleton weighs more than spelling).
 * Rows that cannot reach `min` (length difference alone rules them out) are skipped cheaply.
 */
export function makeMatcher(name: string) {
  const ka = nameKey(name)
  const na = normalizeName(name)
  const bound = (x: string, y: string) => (Math.max(x.length, y.length) === 0 ? 1 : Math.min(x.length, y.length) / Math.max(x.length, y.length))
  return (kb: string, nb: string, min = 0): number => {
    if (ka && ka === kb) return 1
    if (min > 0 && 0.6 * bound(ka, kb) + 0.4 * bound(na, nb) < min) return 0
    return Math.max(0.6 * ratio(ka, kb) + 0.4 * ratio(na, nb), 0)
  }
}

export const nameScore = (a: string, b: string) => makeMatcher(a)(nameKey(b), normalizeName(b))

/**
 * For the search box: someone types part of a name ("idrissi", "fatima idrisi"). Every typed
 * word must match one word of the name (same skeleton, or close spelling). Rows: stored forms.
 */
export function makeSearcher(query: string) {
  const q = normalizeName(query)
    .split(' ')
    .filter((t) => t && !PARTICLES.has(t))
  const qs = q.map(skeletonToken)
  const whole = makeMatcher(query)
  return (rowNorm: string, rowKey: string): number => {
    const n = rowNorm.split(' ').filter((t) => t && !PARTICLES.has(t))
    if (!q.length || !n.length) return 0
    const keys = new Set(rowKey.split(' '))
    let sum = 0
    for (let i = 0; i < q.length; i++) {
      const w = q[i]!
      let best = keys.has(qs[i]!) ? 1 : 0
      for (const t of n) if (best < 1) best = Math.max(best, t.startsWith(w) && w.length >= 3 ? 0.95 : ratio(w, t))
      if (best < 0.7) return Math.min(whole(rowKey, rowNorm, 0.55), 0.5)
      sum += best
    }
    // Slightly prefer names with fewer extra words ("ali" ranks "Ali Tazi" before "Ali Ben Omar Tazi").
    return Math.max(sum / q.length - 0.01 * Math.max(n.length - q.length, 0), whole(rowKey, rowNorm))
  }
}

export const searchScore = (query: string, fullName: string) => makeSearcher(query)(normalizeName(fullName), nameKey(fullName))

/** CIN: uppercase, no spaces (e.g. "ab 123456" → "AB123456"). Empty → null. */
export function normalizeCin(s: string | null | undefined): string | null {
  const x = (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return x || null
}
