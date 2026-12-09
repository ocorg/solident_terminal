'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { fail, ok, run } from '@/lib/action'
import { requireSessionAction } from '@/lib/auth'
import { tx, wipeDatabase } from '@/lib/db'

/** Undo a "Bon remis" given by mistake (wrong person confirmed at the exit). */
export async function cancelBasket(input: { eligibilityId: number }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    const id = z.number().int().positive().parse(input.eligibilityId)
    tx((t) =>
      t.prepare('UPDATE eligibility SET basket_given = 0, given_at = NULL, given_by = NULL, given_reason = NULL, given_key = NULL, patient_id = NULL WHERE id = ?').run(id),
    )
    return ok(true)
  }, 'L’annulation a échoué.')
}

/** "Effacer la journée": everything is deleted (patients, list, settings, phones' sessions). */
export async function wipeDay(input: { confirm: string }) {
  return run(async () => {
    await requireSessionAction({ coord: true })
    if (input.confirm.trim().toUpperCase() !== 'EFFACER') return fail('Tapez EFFACER pour confirmer.')
    wipeDatabase()
    revalidatePath('/', 'layout')
    return ok(true)
  }, 'L’effacement a échoué.')
}
