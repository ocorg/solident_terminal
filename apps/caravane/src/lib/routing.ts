import 'server-only'
import type { DatabaseSync } from 'node:sqlite'
import { nowIso } from './db'

// Zone B routing: a patient waits in ONE room's queue at a time. When a room finishes (or at the
// end of Zone A), the next room is the one with the shortest queue among the specialties the
// patient still needs; "toujours en dernier" rooms only once nothing else is left. Nothing left → exit.

export type Destination = { kind: 'salle'; specialtyId: number; name: string; room: string; ahead: number } | { kind: 'sortie' }

type Candidate = { referral_id: number; specialty_id: number; name: string; room: string; always_last: number; sort: number; active: number; queue: number }

/** Must run inside tx(). Picks and records the patient's next room (or the exit). */
export function routeNext(t: DatabaseSync, patientId: number): Destination {
  const candidates = t
    .prepare(
      `SELECT r.id AS referral_id, s.id AS specialty_id, s.name, s.room, s.always_last, s.sort, s.active,
              (SELECT COUNT(*) FROM referral q WHERE q.specialty_id = s.id AND q.status = 'en_file') AS queue
         FROM referral r JOIN specialty s ON s.id = r.specialty_id
        WHERE r.patient_id = ? AND r.status = 'a_faire'`,
    )
    .all(patientId) as Candidate[]

  // Specialty switched off during the day: nobody can see the patient there any more.
  for (const c of candidates.filter((c) => !c.active)) t.prepare("UPDATE referral SET status = 'annule' WHERE id = ?").run(c.referral_id)
  const open = candidates.filter((c) => c.active)
  const normal = open.filter((c) => !c.always_last)
  const pool = normal.length ? normal : open
  if (!pool.length) {
    t.prepare("UPDATE patient SET status = 'termine', claimed_by = NULL, updated_at = ? WHERE id = ?").run(nowIso(), patientId)
    return { kind: 'sortie' }
  }
  pool.sort((a, b) => a.queue - b.queue || a.sort - b.sort)
  const next = pool[0]!
  t.prepare("UPDATE referral SET status = 'en_file', queued_at = ?, claimed_by = NULL WHERE id = ?").run(nowIso(), next.referral_id)
  t.prepare("UPDATE patient SET status = 'zone_b', claimed_by = NULL, updated_at = ? WHERE id = ?").run(nowIso(), patientId)
  return { kind: 'salle', specialtyId: next.specialty_id, name: next.name, room: next.room, ahead: next.queue }
}

/** Where the patient should be now (read only): for Orientation and the patient card. */
export function currentDestination(t: DatabaseSync, patientId: number): Destination | { kind: 'zone_a'; waiting: boolean } | { kind: 'consultation'; name: string; room: string } | { kind: 'parti' } | null {
  const p = t.prepare('SELECT status FROM patient WHERE id = ?').get(patientId) as { status: string } | undefined
  if (!p) return null
  if (p.status === 'attente_a') return { kind: 'zone_a', waiting: true }
  if (p.status === 'zone_a') return { kind: 'zone_a', waiting: false }
  if (p.status === 'termine') return { kind: 'sortie' }
  if (p.status === 'parti') return { kind: 'parti' }
  const inRoom = t
    .prepare("SELECT s.name, s.room FROM referral r JOIN specialty s ON s.id = r.specialty_id WHERE r.patient_id = ? AND r.status = 'en_consultation'")
    .get(patientId) as { name: string; room: string } | undefined
  if (inRoom) return { kind: 'consultation', name: inRoom.name, room: inRoom.room }
  const queued = t
    .prepare(
      `SELECT s.id, s.name, s.room, r.queued_at,
              (SELECT COUNT(*) FROM referral q WHERE q.specialty_id = s.id AND q.status = 'en_file' AND q.queued_at < r.queued_at) AS ahead
         FROM referral r JOIN specialty s ON s.id = r.specialty_id
        WHERE r.patient_id = ? AND r.status = 'en_file'`,
    )
    .get(patientId) as { id: number; name: string; room: string; ahead: number } | undefined
  if (queued) return { kind: 'salle', specialtyId: queued.id, name: queued.name, room: queued.room, ahead: queued.ahead }
  return null // in zone B but between rooms: the caller routes the patient
}
