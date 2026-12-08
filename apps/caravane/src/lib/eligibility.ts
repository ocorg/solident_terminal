import 'server-only'
import { all, get } from './db'
import { nameKey, nameScore, normalizeCin, searchScore } from './names'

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
export type Candidate = EligRow & { match: 'cin' | 'nom' | 'cin_different'; score: number; patientNumber: number | null }

const COLS = 'e.id, e.full_name, e.cin, e.page, e.line, e.basket_given, e.given_at, e.given_by, e.given_reason, e.patient_id, e.entered_by, p.number AS patientNumber'
const FROM = 'FROM eligibility e LEFT JOIN patient p ON p.id = e.patient_id'

/** Looks like a CIN: letters + digits ("AB123456", "x 45 12 3"). */
const isCinLike = (c: string | null): c is string => !!c && /\d/.test(c) && /[A-Z]/.test(c)

/** Possible same person already typed in (same CIN, same name skeleton or very close name). */
export function similarEntries(fullName: string, cin: string | null, limit = 3) {
  const c = normalizeCin(cin)
  const byCin = c ? all<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.cin = ?`, c).map((r) => ({ ...r, match: 'cin' as const, score: 1 })) : []
  const key = nameKey(fullName)
  const byName = all<Candidate>(`SELECT ${COLS} ${FROM}`)
    .filter((r) => !byCin.some((x) => x.id === r.id))
    .map((r) => ({ ...r, score: nameKey(r.full_name) === key ? 1 : nameScore(fullName, r.full_name) }))
    // Same name but a different CIN on both sides: two different people (very common names).
    .filter((r) => r.score >= 0.88 && !(c && r.cin && r.cin !== c))
    .map((r) => ({ ...r, match: 'nom' as const }))
  return [...byCin, ...byName.sort((a, b) => b.score - a.score)].slice(0, limit)
}

/** Free search in the list (Sortie, "panier seul"): CIN, or words of the name. */
export function searchEligibility(q: string, limit = 8): Candidate[] {
  const s = q.trim()
  if (!s) return []
  const c = normalizeCin(s)
  if (isCinLike(c)) {
    const hit = all<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.cin = ?`, c)
    if (hit.length) return hit.map((r) => ({ ...r, match: 'cin' as const, score: 1 }))
  }
  return all<Candidate>(`SELECT ${COLS} ${FROM}`)
    .map((r) => ({ ...r, match: 'nom' as const, score: searchScore(s, r.full_name) }))
    .filter((r) => r.score >= 0.6)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

/** Candidates for a registered patient: exact CIN first, then close names (best first). */
export function candidatesForPatient(p: { full_name: string; cin: string | null }, limit = 5): Candidate[] {
  const out: Candidate[] = []
  if (p.cin) for (const r of all<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.cin = ?`, p.cin)) out.push({ ...r, match: 'cin', score: 1 })
  const names = all<Candidate>(`SELECT ${COLS} ${FROM}`)
    .filter((r) => !out.some((x) => x.id === r.id))
    .map((r) => ({ ...r, score: nameScore(p.full_name, r.full_name) }))
    .filter((r) => r.score >= 0.62)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    // Both CINs known and different: shown, but clearly flagged (probably another person).
    .map((r) => ({ ...r, match: (p.cin && r.cin && r.cin !== p.cin ? 'cin_different' : 'nom') as Candidate['match'] }))
  return [...out, ...names].slice(0, limit)
}

export function basketOfPatient(patientId: number): Candidate | null {
  const r = get<Candidate>(`SELECT ${COLS} ${FROM} WHERE e.patient_id = ? AND e.basket_given = 1`, patientId)
  return r ? { ...r, match: 'nom', score: 1 } : null
}
