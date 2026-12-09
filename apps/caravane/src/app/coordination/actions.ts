'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { fail, ok, run } from '@/lib/action'
import { requireSessionAction } from '@/lib/auth'
import { autoWipeAt, closedWipeAt, getCaravan, nowIso, tx, wipeDatabase } from '@/lib/db'

/** Undo a "Bon remis" given by mistake (wrong person confirmed at the exit). */
export async function cancelBasket(input: { eligibilityId: number }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const id = z.number().int().positive().parse(input.eligibilityId)
    tx((t) => t.prepare('UPDATE eligibility SET basket_given = 0, given_at = NULL, given_by = NULL, given_reason = NULL, given_key = NULL, patient_id = NULL WHERE id = ?').run(id))
    return ok(true)
  }, 'L’annulation a échoué.')
}

/**
 * "Clôturer la journée": the caravan is over (one day or several). Phones can no longer record
 * anything; the coordination keeps the board, the export and the summary. Wipe 48 h later.
 */
export async function closeDay() {
  return run(async () => {
    await requireSessionAction({ coord: true })
    tx((t) => t.prepare("UPDATE caravan SET status = 'cloturee', closed_at = ?, auto_wipe_at = ? WHERE id = 1").run(nowIso(), closedWipeAt()))
    revalidatePath('/', 'layout')
    return ok(true)
  }, 'La clôture a échoué.')
}

/** Closed by mistake: open again (the safety-net wipe goes back to 14 days after the first day, at least 48 h from now). */
export async function reopenDay() {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const c = getCaravan()
    if (!c) return fail('Aucune caravane configurée.')
    const wipe = new Date(Math.max(new Date(autoWipeAt(c.day_date)).getTime(), new Date(closedWipeAt()).getTime())).toISOString()
    tx((t) => t.prepare("UPDATE caravan SET status = 'en_cours', closed_at = NULL, auto_wipe_at = ? WHERE id = 1").run(wipe))
    revalidatePath('/', 'layout')
    return ok(true)
  }, 'La réouverture a échoué.')
}

/** "Effacer les données": everything is deleted (patients, list, settings, phones' sessions). */
export async function wipeDay(input: { confirm: string }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    if (input.confirm.trim().toUpperCase() !== 'EFFACER') return fail('Tapez EFFACER pour confirmer.')
    wipeDatabase()
    revalidatePath('/', 'layout')
    return ok(true)
  }, 'L’effacement a échoué.')
}
