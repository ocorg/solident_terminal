import 'server-only'
import { all, getCaravan } from './db'
import { APP_NAME } from './defaults'

// Anonymous totals of the day: counts and averages only. Never a name, a CIN, a note or a
// patient number (the export is what the association keeps after the wipe).

const minutes = (a: string | null, b: string | null) => (a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 60_000 : null)
const avg = (xs: (number | null)[]) => {
  const v = xs.filter((x): x is number => x !== null && x >= 0)
  return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null
}

export const AGE_BANDS = [
  ['0–5 ans', 0, 5],
  ['6–14 ans', 6, 14],
  ['15–24 ans', 15, 24],
  ['25–44 ans', 25, 44],
  ['45–64 ans', 45, 64],
  ['65 ans et plus', 65, 200],
] as const

export type Stats = ReturnType<typeof computeStats>

export function computeStats() {
  const c = getCaravan()
  const patients = all<{ id: number; age: number | null; sex: 'F' | 'M' | null; status: string; left_reason: string | null; a_absences: number; created_at: string; updated_at: string }>(
    'SELECT id, age, sex, status, left_reason, a_absences, created_at, updated_at FROM patient',
  )
  const visits = all<{ patient_id: number; created_at: string }>('SELECT patient_id, created_at FROM area_a_visit')
  const created = new Map(patients.map((p) => [p.id, p.created_at]))
  const refs = all<{ patient_id: number; specialty_id: number; status: string; absences: number; queued_at: string | null; called_at: string | null; done_at: string | null; form: string | null }>(
    'SELECT r.patient_id, r.specialty_id, r.status, r.absences, r.queued_at, r.called_at, r.done_at, n.form FROM referral r LEFT JOIN specialist_note n ON n.referral_id = r.id',
  )
  const specialties = all<{ id: number; name: string; form_type: string }>('SELECT id, name, form_type FROM specialty ORDER BY sort, id')
  const elig = all<{ basket_given: number; patient_id: number | null; given_reason: string | null }>('SELECT basket_given, patient_id, given_reason FROM eligibility')

  const withRefs = new Set(refs.map((r) => r.patient_id))
  const count = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length

  const rooms = specialties.map((s) => {
    const rs = refs.filter((r) => r.specialty_id === s.id)
    const done = rs.filter((r) => r.status === 'fait')
    const forms = done.map((r) => {
      try {
        return JSON.parse(r.form ?? '{}') as Record<string, unknown>
      } catch {
        return {}
      }
    })
    const actes: Record<string, number> = {}
    if (s.form_type === 'dentiste') for (const f of forms) for (const a of Array.isArray(f.actes) ? (f.actes as string[]) : []) actes[a] = (actes[a] ?? 0) + 1
    return {
      name: s.name,
      formType: s.form_type,
      oriented: rs.length,
      seen: done.length,
      notSeen: rs.length - done.length,
      absences: rs.reduce((n, r) => n + r.absences, 0),
      avgWait: avg(done.map((r) => minutes(r.queued_at, r.called_at))),
      avgConsult: avg(done.map((r) => minutes(r.called_at, r.done_at))),
      actes,
      aOrienter: count(forms, (f) => f.aOrienter === true),
      glasses: count(forms, (f) => f.lunettes === true),
    }
  })

  const reasons: Record<string, number> = {}
  for (const p of patients) if (p.status === 'parti') reasons[p.left_reason || 'Sans raison'] = (reasons[p.left_reason || 'Sans raison'] ?? 0) + 1

  return {
    caravan: c ? { name: APP_NAME, date: c.day_date, closedAt: c.closed_at, place: c.place } : null,
    generatedAt: new Date().toISOString(),
    patients: {
      total: patients.length,
      women: count(patients, (p) => p.sex === 'F'),
      men: count(patients, (p) => p.sex === 'M'),
      sexUnknown: count(patients, (p) => !p.sex),
      ages: AGE_BANDS.map(([label, lo, hi]) => ({ label, n: count(patients, (p) => p.age !== null && p.age >= lo && p.age <= hi) })),
      ageUnknown: count(patients, (p) => p.age === null),
      finished: count(patients, (p) => p.status === 'termine'),
      left: count(patients, (p) => p.status === 'parti'),
      stillInside: count(patients, (p) => p.status !== 'termine' && p.status !== 'parti'),
      leftReasons: Object.entries(reasons).map(([reason, n]) => ({ reason, n })),
      avgRoute: avg(patients.filter((p) => p.status === 'termine').map((p) => minutes(p.created_at, p.updated_at))),
    },
    zoneA: {
      seen: visits.length,
      noSpecialist: count(visits, (v) => !withRefs.has(v.patient_id)),
      absences: patients.reduce((n, p) => n + p.a_absences, 0),
      avgWait: avg(visits.map((v) => minutes(created.get(v.patient_id) ?? null, v.created_at))),
    },
    rooms,
    baskets: {
      listSize: elig.length,
      given: count(elig, (e) => !!e.basket_given),
      toPatients: count(elig, (e) => !!e.basket_given && e.patient_id !== null),
      basketOnly: count(elig, (e) => !!e.basket_given && e.patient_id === null),
      earlyLeavers: count(elig, (e) => !!e.basket_given && e.patient_id !== null && !!e.given_reason),
    },
  }
}

/** CSV for Excel (";" separator, BOM so accents show correctly). */
export function statsCsv(s: Stats): string {
  const rows: (string | number | null)[][] = [['Rubrique', 'Indicateur', 'Valeur']]
  const add = (a: string, b: string, v: string | number | null) => rows.push([a, b, v ?? ''])
  if (s.caravan) {
    add('Caravane', 'Nom', s.caravan.name)
    add('Caravane', 'Premier jour', s.caravan.date)
    if (s.caravan.closedAt) add('Caravane', 'Clôturée le', s.caravan.closedAt.slice(0, 10))
    add('Caravane', 'Lieu', s.caravan.place)
  }
  add('Patients', 'Inscrits', s.patients.total)
  add('Patients', 'Femmes', s.patients.women)
  add('Patients', 'Hommes', s.patients.men)
  add('Patients', 'Sexe non indiqué', s.patients.sexUnknown)
  for (const a of s.patients.ages) add('Âges', a.label, a.n)
  add('Âges', 'Âge non indiqué', s.patients.ageUnknown)
  add('Parcours', 'Terminés', s.patients.finished)
  add('Parcours', 'Partis avant la fin', s.patients.left)
  add('Parcours', 'Encore en cours à l’export', s.patients.stillInside)
  for (const r of s.patients.leftReasons) add('Départs', r.reason, r.n)
  add('Parcours', 'Durée moyenne du parcours (min)', s.patients.avgRoute)
  add('Zone A', 'Vus', s.zoneA.seen)
  add('Zone A', 'Sans spécialiste (directement à la sortie)', s.zoneA.noSpecialist)
  add('Zone A', 'Attente moyenne (min)', s.zoneA.avgWait)
  add('Zone A', 'Absences (appels sans réponse)', s.zoneA.absences)
  for (const r of s.rooms) {
    add(r.name, 'Orientés', r.oriented)
    add(r.name, 'Vus', r.seen)
    add(r.name, 'Non vus', r.notSeen)
    add(r.name, 'Absences (appels sans réponse)', r.absences)
    add(r.name, 'Attente moyenne (min)', r.avgWait)
    add(r.name, 'Consultation moyenne (min)', r.avgConsult)
    for (const [a, n] of Object.entries(r.actes)) add(r.name, `Acte : ${a}`, n)
    if (r.formType === 'dentiste') add(r.name, 'À orienter (cabinet / hôpital)', r.aOrienter)
    if (r.formType === 'opticien') add(r.name, 'Lunettes remises', r.glasses)
  }
  add('Paniers', 'Personnes sur la liste', s.baskets.listSize)
  add('Paniers', 'Bons remis', s.baskets.given)
  add('Paniers', 'dont patients', s.baskets.toPatients)
  add('Paniers', 'dont panier seul', s.baskets.basketOnly)
  add('Paniers', 'dont départs avant la fin', s.baskets.earlyLeavers)
  const cell = (v: string | number | null) => {
    const x = String(v ?? '')
    const safe = /^[=+\-@]/.test(x) ? `'${x}` : x // Excel formula injection guard
    return /[;"\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  return '﻿' + rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n'
}
