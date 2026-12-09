'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { fail, ok, run } from '@/lib/action'
import { checkPin, COORD_STATIONS, createSession, endSession, getSession, hashPin, isLaptop, pinLocked, recordWrongPin, requireSessionAction, type Station } from '@/lib/auth'
import { autoWipeAt, db, getCaravan, startTooOld, tx } from '@/lib/db'
import { APP_NAME, DEFAULT_READINGS, DEFAULT_SPECIALTIES } from '@/lib/defaults'
import { latinDigits } from '@/lib/names'

const pin = (min: number) => z.string().trim().regex(/^\d+$/, 'Chiffres uniquement').min(min).max(8)
const text = (max: number) => z.string().trim().max(max)

// ───────── first setup (on the laptop only) ─────────
/** Demo caravan with fake patients (to try every screen). Laptop only, before any real setup. */
export async function setupDemo() {
  return run(async () => {
    if (!(await isLaptop())) return fail('La démonstration se lance sur l’ordinateur de la caravane.')
    if (getCaravan()) return fail('Une caravane est déjà configurée.')
    const { seedDemo } = await import('@/lib/demo')
    // Size can be raised for load tests (CARAVANE_DEMO_PATIENTS / CARAVANE_DEMO_LIST); default 300 / 400.
    seedDemo({ patients: Number(process.env.CARAVANE_DEMO_PATIENTS) || 300, list: Number(process.env.CARAVANE_DEMO_LIST) || 400 })
    revalidatePath('/', 'layout')
    return ok(true)
  }, 'La démonstration n’a pas pu être créée.')
}

const setupSchema = z
  .object({
    dayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    place: text(160).min(2, 'Indiquez le lieu'),
    dayPin: pin(4),
    coordPin: pin(6),
    wifiSsid: text(64),
    wifiPassword: text(64),
  })
  .refine((d) => d.dayPin !== d.coordPin, { message: 'Les deux codes doivent être différents.', path: ['coordPin'] })

export async function setupCaravan(input: z.input<typeof setupSchema>) {
  return run(async () => {
    if (!(await isLaptop())) return fail('La création se fait sur l’ordinateur de la caravane.')
    if (getCaravan()) return fail('Une caravane est déjà configurée.')
    const d = setupSchema.parse(input)
    if (startTooOld(d.dayDate)) return fail('Cette date est passée depuis plus de 2 jours. Choisissez le premier jour de la caravane.')
    tx((t) => {
      t.prepare("INSERT INTO caravan (id, name, day_date, place, status, day_pin_hash, coord_pin_hash, wifi_ssid, wifi_password, auto_wipe_at) VALUES (1, ?, ?, ?, 'en_cours', ?, ?, ?, ?, ?)").run(
        APP_NAME,
        d.dayDate,
        d.place,
        hashPin(d.dayPin),
        hashPin(d.coordPin),
        d.wifiSsid,
        d.wifiPassword,
        autoWipeAt(d.dayDate),
      )
      const r = t.prepare('INSERT INTO reading_def (label, unit, kind, sort) VALUES (?, ?, ?, ?)')
      DEFAULT_READINGS.forEach((x, i) => r.run(x.label, x.unit, x.kind, i))
      const s = t.prepare('INSERT INTO specialty (name, room, form_type, always_last, sort) VALUES (?, ?, ?, ?, ?)')
      DEFAULT_SPECIALTIES.forEach((x, i) => s.run(x.name, x.room, x.form_type, x.always_last ? 1 : 0, i))
    })
    revalidatePath('/', 'layout')
    return ok(true)
  }, 'La caravane n’a pas pu être créée.')
}

// ───────── PIN login ─────────
export async function login(input: { pin: string }) {
  return run(async () => {
    const c = getCaravan()
    if (!c) return fail('Aucune caravane configurée. Ouvrez l’accueil sur l’ordinateur.')
    const locked = await pinLocked()
    if (locked) return fail(locked)
    const p = latinDigits(z.string().trim().max(8).parse(input.pin))
    const coord = checkPin(p, c.coord_pin_hash)
    if (!coord && !checkPin(p, c.day_pin_hash)) {
      await recordWrongPin()
      return fail('Code incorrect.')
    }
    await createSession(coord)
    return ok({ coord })
  }, 'Connexion impossible. Réessayez.')
}

/** Upgrade a staff phone to coordinator (without logging out). */
export async function elevate(input: { pin: string }) {
  return run(async () => {
    const s = await requireSessionAction()
    const c = getCaravan()
    if (!c) return fail('Aucune caravane configurée.')
    const locked = await pinLocked()
    if (locked) return fail(locked)
    if (!checkPin(latinDigits(z.string().trim().max(8).parse(input.pin)), c.coord_pin_hash)) {
      await recordWrongPin()
      return fail('Code coordinateur incorrect.')
    }
    db().prepare('UPDATE session SET coord = 1 WHERE token = ?').run(s.token)
    return ok(true)
  }, 'Vérification impossible.')
}

const stationSchema = z.object({
  station: z.enum(['inscription', 'zone_a', 'specialite', 'orientation', 'sortie', 'eligibilite', 'coordination', 'preparation']),
  specialtyId: z.number().int().positive().nullish(),
  label: text(40).optional().default(''),
})

export async function chooseStation(input: z.input<typeof stationSchema>) {
  return run(async () => {
    const s = await requireSessionAction()
    const d = stationSchema.parse(input)
    if (COORD_STATIONS.includes(d.station as Station) && !s.coord) return fail('Réservé à la coordination (code coordinateur).')
    if (d.station === 'specialite') {
      const sp = d.specialtyId ? db().prepare('SELECT id FROM specialty WHERE id = ? AND active = 1').get(d.specialtyId) : null
      if (!sp) return fail('Choisissez la spécialité de cette salle.')
    }
    db()
      .prepare('UPDATE session SET station = ?, specialty_id = ?, label = ? WHERE token = ?')
      .run(d.station, d.station === 'specialite' ? d.specialtyId! : null, d.label, s.token)
    return ok(true)
  }, 'Le poste n’a pas pu être choisi.')
}

export async function changeStation() {
  const s = await getSession()
  if (s) db().prepare('UPDATE session SET station = NULL, specialty_id = NULL WHERE token = ?').run(s.token)
  redirect('/station')
}

export async function logout() {
  await endSession()
  redirect('/connexion')
}
