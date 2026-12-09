'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { fail, ok, run } from '@/lib/action'
import { hashPin, requireSessionAction } from '@/lib/auth'
import { autoWipeAt, db, getCaravan, isClosed, nowIso, settingsChanged, startTooOld, tx } from '@/lib/db'
import { routeNext } from '@/lib/routing'

// Préparation (coordinator PIN): caravan info, PINs, Wi-Fi, specialties and Zone A readings.

const text = (max: number) => z.string().trim().max(max)
const refresh = () => revalidatePath('/', 'layout')

const infoSchema = z.object({
  dayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  place: text(160).min(2, 'Indiquez le lieu'),
  wifiSsid: text(64),
  wifiPassword: text(64),
})

export async function saveInfo(input: z.input<typeof infoSchema>) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const d = infoSchema.parse(input)
    if (startTooOld(d.dayDate)) return fail('Cette date est passée depuis plus de 2 jours. Choisissez le premier jour de la caravane.')
    db().prepare('UPDATE caravan SET day_date = ?, place = ?, wifi_ssid = ?, wifi_password = ? WHERE id = 1').run(d.dayDate, d.place, d.wifiSsid, d.wifiPassword)
    // Open caravan: the safety-net wipe follows the first day. Closed: it stays 48 h after closing.
    if (!isClosed()) db().prepare('UPDATE caravan SET auto_wipe_at = ? WHERE id = 1').run(autoWipeAt(d.dayDate))
    refresh()
    return ok(true)
  }, 'Les informations n’ont pas pu être enregistrées.')
}

const pinSchema = z.object({
  which: z.enum(['day', 'coord']),
  pin: z.string().trim().regex(/^\d+$/, 'Chiffres uniquement').min(4).max(8),
})

export async function changePin(input: z.input<typeof pinSchema>) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const d = pinSchema.parse(input)
    if (d.which === 'coord' && d.pin.length < 6) return fail('Le code coordinateur doit avoir au moins 6 chiffres.')
    db()
      .prepare(`UPDATE caravan SET ${d.which === 'day' ? 'day_pin_hash' : 'coord_pin_hash'} = ? WHERE id = 1`)
      .run(hashPin(d.pin))
    // A new day PIN logs out every staff phone (not the coordinators).
    if (d.which === 'day') db().prepare('DELETE FROM session WHERE coord = 0').run()
    return ok(true)
  }, 'Le code n’a pas pu être changé.')
}

// ───────── specialties ─────────
const specialtySchema = z.object({
  id: z.number().int().positive().nullish(),
  name: text(80).min(2),
  room: text(40),
  formType: z.enum(['simple', 'dentiste', 'opticien']),
  alwaysLast: z.boolean(),
  active: z.boolean(),
})

export async function saveSpecialty(input: z.input<typeof specialtySchema>) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const d = specialtySchema.parse(input)
    if (!getCaravan()) return fail('Aucune caravane configurée.')
    const moved = tx((t) => {
      settingsChanged(t)
      if (!d.id) {
        const max = (t.prepare('SELECT COALESCE(MAX(sort), -1) m FROM specialty').get() as { m: number }).m
        t.prepare('INSERT INTO specialty (name, room, form_type, always_last, active, sort) VALUES (?, ?, ?, ?, ?, ?)').run(d.name, d.room, d.formType, d.alwaysLast ? 1 : 0, d.active ? 1 : 0, max + 1)
        return 0
      }
      t.prepare('UPDATE specialty SET name = ?, room = ?, form_type = ?, always_last = ?, active = ? WHERE id = ?').run(d.name, d.room, d.formType, d.alwaysLast ? 1 : 0, d.active ? 1 : 0, d.id)
      if (d.active) return 0
      // Room switched off: the people waiting for it go on to their next room (or the exit).
      // Someone already in consultation there is left to finish.
      const waiting = t.prepare("SELECT id, patient_id FROM referral WHERE specialty_id = ? AND status = 'en_file'").all(d.id) as { id: number; patient_id: number }[]
      for (const w of waiting) {
        t.prepare("UPDATE referral SET status = 'annule', done_at = ? WHERE id = ?").run(nowIso(), w.id)
        routeNext(t, w.patient_id)
      }
      return waiting.length
    })
    refresh()
    return ok({ moved })
  }, 'La spécialité n’a pas pu être enregistrée.')
}

export async function deleteSpecialty(input: { id: number }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const id = z.number().int().positive().parse(input.id)
    const used = db().prepare('SELECT COUNT(*) n FROM referral WHERE specialty_id = ?').get(id) as { n: number }
    if (used.n > 0) return fail('Des patients sont orientés vers cette spécialité : désactivez-la plutôt.')
    tx((t) => {
      settingsChanged(t)
      t.prepare('UPDATE session SET specialty_id = NULL, station = NULL WHERE specialty_id = ?').run(id)
      t.prepare('DELETE FROM specialty WHERE id = ?').run(id)
    })
    refresh()
    return ok(true)
  }, 'La spécialité n’a pas pu être supprimée.')
}

// ───────── Zone A readings ─────────
const readingSchema = z.object({
  id: z.number().int().positive().nullish(),
  label: text(60).min(2),
  unit: text(16),
  kind: z.enum(['number', 'text', 'pair']),
  active: z.boolean(),
})

export async function saveReading(input: z.input<typeof readingSchema>) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const d = readingSchema.parse(input)
    tx((t) => {
      settingsChanged(t)
      if (d.id) {
        t.prepare('UPDATE reading_def SET label = ?, unit = ?, kind = ?, active = ? WHERE id = ?').run(d.label, d.unit, d.kind, d.active ? 1 : 0, d.id)
      } else {
        const max = (t.prepare('SELECT COALESCE(MAX(sort), -1) m FROM reading_def').get() as { m: number }).m
        t.prepare('INSERT INTO reading_def (label, unit, kind, active, sort) VALUES (?, ?, ?, ?, ?)').run(d.label, d.unit, d.kind, d.active ? 1 : 0, max + 1)
      }
    })
    refresh()
    return ok(true)
  }, 'La mesure n’a pas pu être enregistrée.')
}

export async function deleteReading(input: { id: number }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const id = z.number().int().positive().parse(input.id)
    const used = db().prepare('SELECT COUNT(*) n FROM area_a_visit').get() as { n: number }
    if (used.n > 0) return fail('Des mesures ont déjà été saisies : désactivez-la plutôt.')
    tx((t) => {
      settingsChanged(t)
      t.prepare('DELETE FROM reading_def WHERE id = ?').run(id)
    })
    refresh()
    return ok(true)
  }, 'La mesure n’a pas pu être supprimée.')
}

/** Moves a specialty or a reading one place up or down. */
export async function move(input: { table: 'specialty' | 'reading_def'; id: number; dir: -1 | 1 }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const d = z.object({ table: z.enum(['specialty', 'reading_def']), id: z.number().int().positive(), dir: z.union([z.literal(-1), z.literal(1)]) }).parse(input)
    tx((t) => {
      settingsChanged(t)
      const rows = t.prepare(`SELECT id FROM ${d.table} ORDER BY sort, id`).all() as { id: number }[]
      const i = rows.findIndex((r) => r.id === d.id)
      const j = i + d.dir
      if (i < 0 || j < 0 || j >= rows.length) return
      ;[rows[i], rows[j]] = [rows[j]!, rows[i]!]
      const u = t.prepare(`UPDATE ${d.table} SET sort = ? WHERE id = ?`)
      rows.forEach((r, k) => u.run(k, r.id))
    })
    refresh()
    return ok(true)
  }, 'L’ordre n’a pas pu être changé.')
}
