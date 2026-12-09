import 'server-only'
import { all, get } from './db'
import { makeMatcher, makeSearcher, normalizeCin } from './names'

// Eligibility list for the food basket (paper list from the state office, typed in the day before).
// The app only proposes matches: a volunteer always confirms the person.

export type EligRow = {
  id: number
  full_name: string
  cin: string | null
  page: number | null
  line: number | null
  basket_given: number
  given_at: string | null
  given_by: string | null
  given_reason: string | null
  patient_id: number | null
  entered_by: string
}
export type Candidate = EligRow & { name_norm?: string; name_key?: string; match: 'cin' | 'nom' | 'cin_different'; score: number; patientNumber: number | null }

const COLS = 'e.name_norm, e.name_key, e.id, e.full_name, e.cin, e.page, e.line, e.basket_given, e.given_at, e.given_by, e.given_reason, e.patient_id, e.entered_by, p.number AS patientNumber'
const FROM = 'FROM eligibility e LEFT JOIN patient p ON p.id = e.patient_id'

/** The stored name forms are only for scoring: they do not travel to the phones. */
const strip = <T extends Candidate>(xs: T[]): T[] => xs.map((x) => ({ ...x, name_norm: undefined, name_key: undefined }))

/** Looks like a CIN: letters + digits ("AB123456", "x 45 12 3"). */
const isCinLike = (c: string | null): c is string => !!c && /\d/.test(c) && /[A-Z]/.test(c)

/** Possible same person already typed in (same CIN, same name skeleton or very close name). */
export function similarEntries(fullName: string, cin: string | null, limit = 3) {
  const c = normalizeCin(cin)
  const byCin = c ? all<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.cin = ?`, c).map((r) => ({ ...r, match: 'cin' as const, score: 1 })) : []
  const match = makeMatcher(fullName)
  const byName = all<Candidate>(`SELECT ${COLS} ${FROM}`)
    .filter((r) => !byCin.some((x) => x.id === r.id))
    .map((r) => ({ ...r, score: match(r.name_key!, r.name_norm!, 0.88) }))
    // Same name but a different CIN on both sides: two different people (very common names).
    .filter((r) => r.score >= 0.88 && !(c && r.cin && r.cin !== c))
    .map((r) => ({ ...r, match: 'nom' as const }))
  return strip([...byCin, ...byName.sort((a, b) => b.score - a.score)].slice(0, limit))
}

/** Free search in the list (Sortie, "panier seul"): CIN, or words of the name. */
export function searchEligibility(q: string, limit = 8): Candidate[] {
  const s = q.trim()
  if (!s) return []
  const c = normalizeCin(s)
  if (isCinLike(c)) {
    const hit = all<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.cin = ?`, c)
    if (hit.length) return strip(hit.map((r) => ({ ...r, match: 'cin' as const, score: 1 })))
  }
  const score = makeSearcher(s)
  return strip(
    all<Candidate>(`SELECT ${COLS} ${FROM}`)
      .map((r) => ({ ...r, match: 'nom' as const, score: score(r.name_norm!, r.name_key!) }))
      .filter((r) => r.score >= 0.6)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit),
  )
}

/** Candidates for a registered patient: exact CIN first, then close names (best first). */
export function candidatesForPatient(p: { full_name: string; cin: string | null }, limit = 5): Candidate[] {
  const match = makeMatcher(p.full_name)
  const out: Candidate[] = []
  if (p.cin) for (const r of all<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.cin = ?`, p.cin)) out.push({ ...r, match: 'cin', score: 1 })
  const names = all<Candidate>(`SELECT ${COLS} ${FROM}`)
    .filter((r) => !out.some((x) => x.id === r.id))
    .map((r) => ({ ...r, score: match(r.name_key!, r.name_norm!, 0.62) }))
    .filter((r) => r.score >= 0.62)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    // Both CINs known and different: shown, but clearly flagged (probably another person).
    .map((r) => ({ ...r, match: (p.cin && r.cin && r.cin !== p.cin ? 'cin_different' : 'nom') as Candidate['match'] }))
  return strip([...out, ...names].slice(0, limit))
}

export function basketOfPatient(patientId: number): Candidate | null {
  const r = get<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.patient_id = ? AND e.basket_given = 1`, patientId)
  return r ? strip([{ ...r, match: 'nom' as const, score: 1 }])[0]! : null
}
