// Name matching for Moroccan names, typed in Latin letters (Mohamed / Mohammed / Mhamed,
// El Idrissi / Elidrissi / Idrissi…) or in Arabic letters (محمد الإدريسي). Arabic is first
// transliterated to Latin, so "فاطمة الإدريسي" and "Fatima El Idrissi" fall on the same skeleton.
// The app only proposes candidates: a person always decides.

/** Arabic-Indic and Persian digits → 0-9 (numbers and CIN typed on an Arabic keyboard). */
export const latinDigits = (s: string) => s.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf))

// Arabic letter → Latin, following the usual Moroccan spellings (ch, kh, gh, ou). Short vowels
// are not written in Arabic; long vowels map to a / ou / i, which the skeleton drops anyway.
const AR: Record<string, string> = {
  ا: 'a',
  أ: 'a',
  إ: 'i',
  آ: 'a',
  ٱ: 'a',
  ء: '',
  ئ: 'i',
  ؤ: 'ou',
  ى: 'a',
  ة: 'a',
  ب: 'b',
  ت: 't',
  ث: 't',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'd',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'ch',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'd',
  ع: '',
  غ: 'gh',
  ف: 'f',
  ق: 'k',
  ك: 'k',
  ک: 'k',
  گ: 'g',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  و: 'ou',
  ي: 'i',
  ی: 'i',
  پ: 'p',
  چ: 'ch',
  ڤ: 'v',
}
function arabicToLatin(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // vowel marks and tatweel
    .replace(/(?<!\u0644\u0644)\u0647(?![\u0621-\u06FF])/g, '\u0629') // final ه often written for ة (فاطمه = فاطمة), not in الله
    .replace(/(^|[^\u0621-\u06FF])\u0648(?=[\u0621-\u06FF])/g, '$1w') // و at the start of a word is a consonant (Walid)
    .replace(/[\u0621-\u06FF]/g, (c) => AR[c] ?? '')
}

/** Name → lowercase Latin words, in typed order (no accents, letters/digits only). */
function words(s: string): string[] {
  return arabicToLatin(latinDigits(s).normalize('NFC'))
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .replace(/['-]/g, '')
    .split(/\s+/)
    .filter(Boolean)
}

/** Normalised name: words sorted (order-free), single spaces. */
export function normalizeName(s: string): string {
  return words(s).sort().join(' ')
}

/** Spelling-tolerant skeleton of one word: common transliteration variants fold together. */
function skeletonToken(t: string): string {
  const fold = (x: string) =>
    x
      .replace(/ou/g, 'u')
      .replace(/ph/g, 'f')
      .replace(/kh/g, 'h')
      .replace(/gh/g, 'g')
      .replace(/dj/g, 'j')
      .replace(/ch|sh/g, 'c')
      .replace(/q/g, 'k')
      .replace(/[aeiouy]/g, '') // vowels carry most of the spelling variation (Fatima / Fatma, Idrissi / Idrisi)
      .replace(/(.)\1+/g, '$1') // doubled letters: Mohammed → Mohamed
  // Article glued or not: "elidrissi" ~ "el idrissi" ~ "idrissi" ~ "الإدريسي". Only el/al: "Bennani"
  // or "Bouzid" are names of their own, not "ben" + "nani".
  const bare = t.replace(/^(el|al)(?=[a-z]{3,})/, '')
  return fold(bare) || fold(t) || t
}

// Latin particles, then the same ones as they come out of Arabic (بن bn, بنت bnt, ابن abn, ولد wld, اولاد aoulad).
const PARTICLES = new Set(['el', 'al', 'ben', 'bent', 'ibn', 'ait', 'ould', 'oulad', 'bou', 'abou', 'abu', 'de', 'la', 'bn', 'bnt', 'abn', 'wld', 'aoulad'])
// "Abd" names are one name written in one or two words: Abdellah = Abdel lah = عبد الله.
const ABD = new Set(['abd', 'abdel', 'abdal', 'abdul', 'abdou', 'abdoul', 'bd']) // عبد → bd (ع is silent)

/** Skeleton of a full name: words skeletonised, particles dropped, sorted. "mohammed el idrissi" → "drs mhmd". */
export function nameKey(s: string): string {
  const w = words(s)
  const joined: string[] = []
  for (let i = 0; i < w.length; i++) joined.push(ABD.has(w[i]!) && i + 1 < w.length ? w[i]! + w[++i]! : w[i]!)
  return joined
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
 * A name with nothing usable (empty skeleton) never matches anything.
 */
export function makeMatcher(name: string) {
  const ka = nameKey(name)
  const na = normalizeName(name)
  const bound = (x: string, y: string) => Math.min(x.length, y.length) / Math.max(x.length, y.length)
  return (kb: string, nb: string, min = 0): number => {
    if (!ka || !kb) return 0
    if (ka === kb) return 1
    if (min > 0 && 0.6 * bound(ka, kb) + 0.4 * bound(na, nb) < min) return 0
    return Math.max(0.6 * ratio(ka, kb) + 0.4 * ratio(na, nb), 0)
  }
}

/**
 * For the search box: someone types part of a name ("idrissi", "fatima idrisi", "الإدريسي").
 * Every typed word must match one word of the name (same skeleton, or close spelling).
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
      if (best < 0.7) return 0 // one typed word matches nothing in this name
      sum += best
    }
    // Slightly prefer names with fewer extra words ("ali" ranks "Ali Tazi" before "Ali Ben Omar Tazi").
    return Math.max(sum / q.length - 0.01 * Math.max(n.length - q.length, 0), whole(rowKey, rowNorm))
  }
}

/** CIN: uppercase, no spaces (e.g. "ab 123456" → "AB123456"). Empty → null. */
export function normalizeCin(s: string | null | undefined): string | null {
  const x = latinDigits(s ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  return x || null
}
