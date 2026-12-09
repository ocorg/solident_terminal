'use server'

import { z } from 'zod'
import { fail, ok, run } from '@/lib/action'
import { requireSessionAction } from '@/lib/auth'
import { db, get, nowIso, tx } from '@/lib/db'
import { nameKey, normalizeCin, normalizeName } from '@/lib/names'
import { patientCard, searchPatients, type PatientRow } from '@/lib/patients'
import { routeNext, type Destination } from '@/lib/routing'

const text = (max: number) => z.string().trim().max(max)
const id = z.number().int().positive()

// ───────── Inscription ─────────
const registerSchema = z.object({
  clientKey: z.string().min(8).max(64), // one-time key from the phone: a retry returns the same number
  fullName: text(120).min(3, 'Nom complet trop court'),
  age: z.number().int().min(0).max(120).nullable(),
  sex: z.enum(['F', 'M']).nullable(),
  cin: text(20).nullable(),
  confirmDuplicate: z.boolean().default(false),
})

export type Duplicate = { number: number; fullName: string; age: number | null; cin: string | null; status: PatientRow['status'] }

export type RegisterResult = { number: number | null; duplicates: Duplicate[] }

export async function registerPatient(input: z.input<typeof registerSchema>) {
  return run<RegisterResult>(async () => {
    const s = await requireSessionAction({ open: true })
    const d = registerSchema.parse(input)
    const already = get<{ number: number }>('SELECT number FROM patient WHERE client_key = ?', d.clientKey)
    if (already) return ok({ number: already.number, duplicates: [] as Duplicate[] })

    const cin = normalizeCin(d.cin)
    const key = nameKey(d.fullName)
    if (!d.confirmDuplicate) {
      // Same CIN, or same name skeleton with an age within one year: probably the same person.
      const dups = db()
        .prepare(
          `SELECT number, full_name AS fullName, age, cin, status FROM patient
              WHERE (? IS NOT NULL AND cin = ?) OR (name_key <> '' AND name_key = ? AND (? IS NULL OR age IS NULL OR ABS(age - ?) <= 1))
              ORDER BY number LIMIT 5`,
        )
        .all(cin, cin, key, d.age, d.age ?? 0)
        .map((r) => ({ ...(r as Duplicate) }))
      if (dups.length) return ok({ number: null, duplicates: dups })
    }
    const number = tx((t) => {
      const next = (t.prepare('SELECT COALESCE(MAX(number), 0) + 1 AS n FROM patient').get() as { n: number }).n
      t.prepare('INSERT INTO patient (number, full_name, name_norm, name_key, age, sex, cin, client_key, registered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
        next,
        d.fullName,
        normalizeName(d.fullName),
        key,
        d.age,
        d.sex,
        cin,
        d.clientKey,
        s.label,
      )
      return next
    })
    return ok({ number, duplicates: [] as Duplicate[] })
  }, 'L’inscription a échoué. Réessayez : vos saisies sont gardées.')
}

const editSchema = z.object({ id, fullName: text(120).min(3), age: z.number().int().min(0).max(120).nullable(), sex: z.enum(['F', 'M']).nullable(), cin: text(20).nullable() })

/** Fix a registration (until the patient reaches Zone A). */
export async function updatePatient(input: z.input<typeof editSchema>) {
  return run(async () => {
    await requireSessionAction({ open: true })
    const d = editSchema.parse(input)
    const res = tx((t) => {
      const p = t.prepare('SELECT status FROM patient WHERE id = ?').get(d.id) as { status: string } | undefined
      if (!p) return 'missing'
      if (p.status !== 'attente_a') return 'locked'
      t.prepare('UPDATE patient SET full_name = ?, name_norm = ?, name_key = ?, age = ?, sex = ?, cin = ?, updated_at = ? WHERE id = ?').run(
        d.fullName,
        normalizeName(d.fullName),
        nameKey(d.fullName),
        d.age,
        d.sex,
        normalizeCin(d.cin),
        nowIso(),
        d.id,
      )
      return 'ok'
    })
    if (res === 'missing') return fail('Patient introuvable.')
    if (res === 'locked') return fail('Le patient est déjà passé en Zone A : l’inscription ne peut plus être modifiée ici.')
    return ok(true)
  }, 'La correction a échoué.')
}

// ───────── shared: search + card ─────────
export async function findPatients(input: { q: string }) {
  return run(async () => {
    await requireSessionAction()
    const q = text(120).parse(input.q)
    return ok(searchPatients(q).map((p) => ({ id: p.id, number: p.number, fullName: p.full_name, age: p.age, cin: p.cin, status: p.status })))
  }, 'Recherche impossible.')
}

export async function getCard(input: { patientId: number }) {
  return run(async () => {
    await requireSessionAction()
    const card = patientCard(id.parse(input.patientId))
    if (!card) return fail('Patient introuvable.')
    return ok(card)
  }, 'Fiche introuvable.')
}

/** The patient leaves before the end (status "parti"); waiting rooms are released. */
export async function leaveRoute(input: { patientId: number; reason: string }) {
  return run(async () => {
    await requireSessionAction({ open: true })
    const d = z.object({ patientId: id, reason: text(200).min(2, 'Indiquez une raison') }).parse(input)
    tx((t) => {
      t.prepare("UPDATE referral SET status = 'a_faire', claimed_by = NULL WHERE patient_id = ? AND status IN ('en_file','en_consultation')").run(d.patientId)
      t.prepare("UPDATE patient SET status = 'parti', left_reason = ?, claimed_by = NULL, updated_at = ? WHERE id = ?").run(d.reason, nowIso(), d.patientId)
    })
    return ok(true)
  }, 'L’opération a échoué.')
}

// ───────── Zone A ─────────
/** Zone A queue order: by number, except absents sent to the end (a_rank). */
const ZONE_A_ORDER = 'ORDER BY COALESCE(a_rank, number), number'

export type ZoneACallResult = { patientId: number } | { busy: true }

/**
 * Call the next waiting patient, or a given one. Claimed by this phone only. A patient held by
 * another phone (dead battery, phone swapped…) can be taken over with `takeOver` after a confirmation.
 */
export async function zoneACall(input: { patientId?: number | null; takeOver?: boolean }) {
  return run<ZoneACallResult>(async () => {
    const s = await requireSessionAction({ open: true })
    const pid = id.nullish().parse(input.patientId)
    const takeOver = input.takeOver === true
    const res = tx((t): { id: number } | { error: string } | { busy: true } => {
      const mine = t.prepare("SELECT id FROM patient WHERE status = 'zone_a' AND claimed_by = ?").get(s.token) as { id: number } | undefined
      if (mine && !pid) return { id: mine.id }
      const p = pid
        ? (t.prepare('SELECT id, status, claimed_by FROM patient WHERE id = ?').get(pid) as { id: number; status: string; claimed_by: string | null } | undefined)
        : (t.prepare(`SELECT id, status, claimed_by FROM patient WHERE status = 'attente_a' ${ZONE_A_ORDER} LIMIT 1`).get() as { id: number; status: string; claimed_by: string | null } | undefined)
      if (!p) return { error: pid ? 'Patient introuvable.' : 'Personne en attente pour la Zone A.' }
      if (p.status === 'zone_a' && p.claimed_by !== s.token && !takeOver) return { busy: true }
      if (p.status !== 'attente_a' && p.status !== 'zone_a') return { error: 'Ce patient est déjà passé en Zone A.' }
      // Only one patient at a time per phone: release the previous one if any.
      if (mine && mine.id !== p.id) t.prepare("UPDATE patient SET status = 'attente_a', claimed_by = NULL WHERE id = ?").run(mine.id)
      t.prepare("UPDATE patient SET status = 'zone_a', claimed_by = ?, updated_at = ? WHERE id = ?").run(s.token, nowIso(), p.id)
      return { id: p.id }
    })
    if ('error' in res) return fail(res.error)
    if ('busy' in res) return ok({ busy: true as const })
    return ok({ patientId: res.id })
  }, 'Appel impossible.')
}

/** Put the patient back in the Zone A queue (wrong person called, patient not here…). */
export async function zoneARelease(input: { patientId: number }) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const pid = id.parse(input.patientId)
    tx((t) => t.prepare("UPDATE patient SET status = 'attente_a', claimed_by = NULL WHERE id = ? AND status = 'zone_a' AND claimed_by = ?").run(pid, s.token))
    return ok(true)
  }, 'L’opération a échoué.')
}

/** Patient not there when called in Zone A: back to the END of the Zone A queue (like the rooms). */
export async function zoneAAbsent(input: { patientId: number }) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const pid = id.parse(input.patientId)
    tx((t) =>
      t
        .prepare(
          "UPDATE patient SET status = 'attente_a', claimed_by = NULL, a_absences = a_absences + 1, a_rank = (SELECT MAX(number) FROM patient) + 0.5, updated_at = ? WHERE id = ? AND status = 'zone_a' AND claimed_by = ?",
        )
        .run(nowIso(), pid, s.token),
    )
    return ok(true)
  }, 'L’opération a échoué.')
}

const zoneASchema = z.object({
  patientId: id,
  readings: z.record(z.string().regex(/^\d+$/), text(40)),
  complaint: text(1000),
  note: text(1000),
  specialtyIds: z.array(id).max(30),
})

/** Save Zone A and send the patient to the shortest queue (or the exit if no specialist). */
export async function zoneASave(input: z.input<typeof zoneASchema>) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const d = zoneASchema.parse(input)
    const readings = Object.fromEntries(Object.entries(d.readings).filter(([, v]) => v !== ''))
    const res = tx((t): Destination | { error: string } => {
      const p = t.prepare('SELECT status, claimed_by FROM patient WHERE id = ?').get(d.patientId) as { status: string; claimed_by: string | null } | undefined
      if (!p) return { error: 'Patient introuvable.' }
      // Already saved (e.g. a retry after a Wi-Fi cut): answer with where the patient now goes.
      if (p.status !== 'zone_a' && p.status !== 'attente_a') {
        const q = t.prepare("SELECT s.id, s.name, s.room FROM referral r JOIN specialty s ON s.id = r.specialty_id WHERE r.patient_id = ? AND r.status = 'en_file'").get(d.patientId) as
          { id: number; name: string; room: string } | undefined
        return q ? { kind: 'salle', specialtyId: q.id, name: q.name, room: q.room, ahead: 0 } : { kind: 'sortie' }
      }
      if (p.status === 'zone_a' && p.claimed_by && p.claimed_by !== s.token) return { error: 'Ce patient a été repris par un autre téléphone de la Zone A.' }
      // A room switched off in Préparation after this screen was opened: say so instead of skipping it.
      const ids = [...new Set(d.specialtyIds)]
      const closed = ids.length ? (t.prepare(`SELECT name FROM specialty WHERE id IN (${ids.map(() => '?').join(',')}) AND active = 0`).all(...ids) as { name: string }[]) : []
      if (closed.length) return { error: `${closed.map((c) => c.name).join(', ')} : salle fermée. Choisissez une autre spécialité.` }
      t.prepare('INSERT INTO area_a_visit (patient_id, readings, complaint, note, doctor) VALUES (?, ?, ?, ?, ?)').run(d.patientId, JSON.stringify(readings), d.complaint, d.note, s.label)
      const ins = t.prepare('INSERT OR IGNORE INTO referral (patient_id, specialty_id) SELECT ?, id FROM specialty WHERE id = ? AND active = 1')
      for (const sid of ids) ins.run(d.patientId, sid)
      return routeNext(t, d.patientId)
    })
    if ('error' in res) return fail(res.error)
    return ok(res)
  }, 'L’enregistrement a échoué. Réessayez : vos saisies sont gardées.')
}

// ───────── Specialty rooms ─────────
/**
 * Call the next patient of this room, or a given patient (who may be in another queue or not
 * yet sent here: addIfMissing adds this specialty to their route).
 */
export type RoomCallResult = { referralId: number; patientId: number } | { notReferred: true } | { busy: true }

export async function roomCall(input: { specialtyId: number; patientId?: number | null; addIfMissing?: boolean; takeOver?: boolean }) {
  return run<RoomCallResult>(async () => {
    const s = await requireSessionAction({ open: true })
    const d = z.object({ specialtyId: id, patientId: id.nullish(), addIfMissing: z.boolean().default(false), takeOver: z.boolean().default(false) }).parse(input)
    const res = tx((t) => {
      const mine = t.prepare("SELECT id, patient_id FROM referral WHERE status = 'en_consultation' AND claimed_by = ? AND specialty_id = ?").get(s.token, d.specialtyId) as
        { id: number; patient_id: number } | undefined
      if (mine && !d.patientId) return { referralId: mine.id, patientId: mine.patient_id }
      let ref: { id: number; patient_id: number; status: string; claimed_by: string | null } | undefined
      if (d.patientId) {
        const p = t.prepare('SELECT status FROM patient WHERE id = ?').get(d.patientId) as { status: string } | undefined
        if (!p) return { error: 'Patient introuvable.' }
        if (p.status === 'attente_a' || p.status === 'zone_a') return { error: 'Ce patient doit d’abord passer en Zone A.' }
        if (p.status === 'parti') return { error: 'Ce patient a quitté le parcours.' }
        ref = t.prepare('SELECT id, patient_id, status, claimed_by FROM referral WHERE patient_id = ? AND specialty_id = ?').get(d.patientId, d.specialtyId) as typeof ref
        if (!ref) {
          if (!d.addIfMissing) return { notReferred: true }
          t.prepare("INSERT INTO referral (patient_id, specialty_id, status) VALUES (?, ?, 'a_faire')").run(d.patientId, d.specialtyId)
          ref = t.prepare('SELECT id, patient_id, status, claimed_by FROM referral WHERE patient_id = ? AND specialty_id = ?').get(d.patientId, d.specialtyId) as typeof ref
        }
        if (ref!.status === 'fait') return { error: 'Ce patient a déjà été vu dans cette salle.' }
        // Held by another phone (dead battery, phone swapped…): taken over only after a confirmation.
        if (ref!.status === 'en_consultation' && ref!.claimed_by !== s.token && !d.takeOver) return { busy: true }
        // The patient came here instead of the room they were sent to: free that other queue.
        t.prepare("UPDATE referral SET status = 'a_faire', claimed_by = NULL WHERE patient_id = ? AND status = 'en_file' AND id <> ?").run(d.patientId, ref!.id)
      } else {
        ref = t.prepare("SELECT id, patient_id, status, claimed_by FROM referral WHERE specialty_id = ? AND status = 'en_file' ORDER BY queued_at LIMIT 1").get(d.specialtyId) as typeof ref
        if (!ref) return { error: 'Personne en attente pour cette salle.' }
      }
      if (mine && mine.id !== ref!.id) t.prepare("UPDATE referral SET status = 'en_file', claimed_by = NULL WHERE id = ?").run(mine.id)
      t.prepare("UPDATE referral SET status = 'en_consultation', claimed_by = ?, called_at = ? WHERE id = ?").run(s.token, nowIso(), ref!.id)
      t.prepare("UPDATE patient SET status = 'zone_b', updated_at = ? WHERE id = ?").run(nowIso(), ref!.patient_id)
      return { referralId: ref!.id, patientId: ref!.patient_id }
    })
    if ('error' in res) return fail(res.error!)
    if ('notReferred' in res) return ok({ notReferred: true as const })
    if ('busy' in res) return ok({ busy: true as const })
    return ok({ referralId: res.referralId!, patientId: res.patientId! })
  }, 'Appel impossible.')
}

/** Patient not there when called: back to the end of this room's queue. */
export async function roomAbsent(input: { referralId: number }) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const rid = id.parse(input.referralId)
    tx((t) =>
      t
        .prepare("UPDATE referral SET status = 'en_file', claimed_by = NULL, queued_at = ?, absences = absences + 1 WHERE id = ? AND status = 'en_consultation' AND claimed_by = ?")
        .run(nowIso(), rid, s.token),
    )
    return ok(true)
  }, 'L’opération a échoué.')
}

const finishSchema = z.object({ referralId: id, form: z.record(z.string().max(40), z.union([z.string().max(300), z.boolean(), z.array(z.string().max(60)).max(20)])), note: text(1000) })

/** Consultation done: save the note, then send the patient to the next room (or the exit). */
export async function roomFinish(input: z.input<typeof finishSchema>) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const d = finishSchema.parse(input)
    const res = tx((t): Destination | { error: string } => {
      const r = t.prepare('SELECT patient_id, status, claimed_by FROM referral WHERE id = ?').get(d.referralId) as { patient_id: number; status: string; claimed_by: string | null } | undefined
      if (!r) return { error: 'Consultation introuvable.' }
      if (r.status === 'fait') {
        // Retry after a Wi-Fi cut: already saved, just say where the patient goes.
        const q = t.prepare("SELECT s.id, s.name, s.room FROM referral x JOIN specialty s ON s.id = x.specialty_id WHERE x.patient_id = ? AND x.status = 'en_file'").get(r.patient_id) as
          { id: number; name: string; room: string } | undefined
        return q ? { kind: 'salle', specialtyId: q.id, name: q.name, room: q.room, ahead: 0 } : { kind: 'sortie' }
      }
      if (r.status !== 'en_consultation' || r.claimed_by !== s.token) return { error: 'Ce patient a été repris par un autre téléphone : sa fiche n’est plus ici.' }
      t.prepare('INSERT OR REPLACE INTO specialist_note (referral_id, form, note, doctor) VALUES (?, ?, ?, ?)').run(d.referralId, JSON.stringify(d.form), d.note, s.label)
      t.prepare("UPDATE referral SET status = 'fait', done_at = ?, claimed_by = NULL WHERE id = ?").run(nowIso(), d.referralId)
      return routeNext(t, r.patient_id)
    })
    if ('error' in res) return fail(res.error)
    return ok(res)
  }, 'L’enregistrement a échoué. Réessayez : vos saisies sont gardées.')
}

// ───────── Orientation ─────────
/** Where should this patient go now? (routes them if they are between two rooms) */
export async function whereNext(input: { patientId: number }) {
  return run(async () => {
    await requireSessionAction()
    const pid = id.parse(input.patientId)
    let card = patientCard(pid)
    if (!card) return fail('Patient introuvable.')
    if (card.destination === null && card.patient.status === 'zone_b') {
      tx((t) => routeNext(t, pid))
      card = patientCard(pid)!
    }
    return ok(card)
  }, 'Recherche impossible.')
}
