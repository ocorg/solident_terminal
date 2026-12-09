import 'server-only'
import { all, db, get } from './db'
import { latinDigits, makeSearcher, normalizeCin } from './names'
import { currentDestination } from './routing'

export type PatientRow = {
  id: number
  number: number
  full_name: string
  age: number | null
  sex: 'F' | 'M' | null
  cin: string | null
  status: 'attente_a' | 'zone_a' | 'zone_b' | 'termine' | 'parti'
  claimed_by: string | null
  left_reason: string | null
  created_at: string
}

export const STATUS_LABEL: Record<PatientRow['status'], string> = {
  attente_a: 'En attente Zone A',
  zone_a: 'En Zone A',
  zone_b: 'En Zone B',
  termine: 'Parcours terminé',
  parti: 'A quitté le parcours',
}

/** Find patients by number, CIN or name (best candidates first; a person always picks). */
export function searchPatients(q: string, limit = 8): (PatientRow & { score: number })[] {
  const s = latinDigits(q).trim()
  if (!s) return []
  if (/^\d+$/.test(s)) {
    const p = get<PatientRow>('SELECT * FROM patient WHERE number = ?', Number(s))
    return p ? [{ ...p, score: 1 }] : []
  }
  const cin = normalizeCin(s)
  if (cin && /\d/.test(cin) && /[A-Z]/.test(cin)) {
    const byCin = all<PatientRow>('SELECT * FROM patient WHERE cin = ?', cin)
    if (byCin.length) return byCin.map((p) => ({ ...p, score: 1 }))
  }
  // A few thousand rows at most: scoring in memory is instant.
  const score = makeSearcher(s)
  return all<PatientRow & { name_norm: string; name_key: string }>('SELECT * FROM patient')
    .map((p) => ({ ...p, score: score(p.name_norm, p.name_key) }))
    .filter((p) => p.score >= 0.55)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export type Reading = { id: number; label: string; unit: string; kind: string; value: string }
export type PatientCard = {
  patient: PatientRow
  zoneA: { readings: Reading[]; complaint: string; note: string; doctor: string } | null
  referrals: { id: number; specialtyId: number; name: string; room: string; formType: string; status: string; absences: number; note: string; form: Record<string, unknown> | null; doctor: string }[]
  destination: ReturnType<typeof currentDestination>
}

/** Everything a station needs about one patient. */
export function patientCard(patientId: number): PatientCard | null {
  const patient = get<PatientRow>('SELECT * FROM patient WHERE id = ?', patientId)
  if (!patient) return null
  const visit = get<{ readings: string; complaint: string; note: string; doctor: string }>('SELECT readings, complaint, note, doctor FROM area_a_visit WHERE patient_id = ?', patientId)
  let zoneA: PatientCard['zoneA'] = null
  if (visit) {
    const values = JSON.parse(visit.readings) as Record<string, string>
    const defs = all<{ id: number; label: string; unit: string; kind: string }>('SELECT id, label, unit, kind FROM reading_def ORDER BY sort, id')
    zoneA = {
      readings: defs.filter((d) => values[String(d.id)]).map((d) => ({ ...d, value: values[String(d.id)]! })),
      complaint: visit.complaint,
      note: visit.note,
      doctor: visit.doctor,
    }
  }
  const referrals = all<{
    id: number
    specialty_id: number
    name: string
    room: string
    form_type: string
    status: string
    absences: number
    note: string | null
    form: string | null
    doctor: string | null
  }>(
    `SELECT r.id, r.specialty_id, s.name, s.room, s.form_type, r.status, r.absences, n.note, n.form, n.doctor
       FROM referral r JOIN specialty s ON s.id = r.specialty_id LEFT JOIN specialist_note n ON n.referral_id = r.id
      WHERE r.patient_id = ? ORDER BY COALESCE(r.done_at, '9999'), s.sort`,
    patientId,
  ).map((r) => ({
    id: r.id,
    specialtyId: r.specialty_id,
    name: r.name,
    room: r.room,
    formType: r.form_type,
    status: r.status,
    absences: r.absences,
    note: r.note ?? '',
    form: r.form ? (JSON.parse(r.form) as Record<string, unknown>) : null,
    doctor: r.doctor ?? '',
  }))
  return { patient, zoneA, referrals, destination: currentDestination(db(), patientId) }
}
