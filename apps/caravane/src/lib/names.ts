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

/** 0..1: how likely two names are the same person (skeleton weighs more than spelling). */
export function nameScore(a: string, b: string): number {
  const ka = nameKey(a)
  const kb = nameKey(b)
  if (ka && ka === kb) return 1
  return Math.max(0.6 * ratio(ka, kb) + 0.4 * ratio(normalizeName(a), normalizeName(b)), 0)
}

/**
 * 0..1 for the search box: someone types part of a name ("idrissi", "fatima idrisi").
 * Every typed word must match one word of the name (same skeleton, or close spelling).
 */
export function searchScore(query: string, fullName: string): number {
  const words = (x: string) => normalizeName(x).split(' ').filter((t) => t && !PARTICLES.has(t))
  const q = words(query)
  const n = words(fullName)
  if (!q.length || !n.length) return 0
  let sum = 0
  for (const w of q) {
    const kw = skeletonToken(w)
    let best = 0
    for (const t of n) best = Math.max(best, kw === skeletonToken(t) ? 1 : t.startsWith(w) && w.length >= 3 ? 0.95 : ratio(w, t))
    if (best < 0.7) return Math.min(nameScore(query, fullName), 0.5)
    sum += best
  }
  // Slightly prefer names with fewer extra words ("ali" ranks "Ali Tazi" before "Ali Ben Omar Tazi").
  return Math.max(sum / q.length - 0.01 * Math.max(n.length - q.length, 0), nameScore(query, fullName))
}

/** CIN: uppercase, no spaces (e.g. "ab 123456" → "AB123456"). Empty → null. */
export function normalizeCin(s: string | null | undefined): string | null {
  const x = (s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return x || null
}
