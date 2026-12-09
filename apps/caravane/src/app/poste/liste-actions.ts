'use server'

import { z } from 'zod'
import { fail, ok, run } from '@/lib/action'
import { requireSessionAction } from '@/lib/auth'
import { get, nowIso, tx } from '@/lib/db'
import { basketOfPatient, candidatesForPatient, searchEligibility, similarEntries, type Candidate } from '@/lib/eligibility'
import { nameKey, normalizeCin, normalizeName } from '@/lib/names'
import { patientCard } from '@/lib/patients'

const text = (max: number) => z.string().trim().max(max)
const id = z.number().int().positive()
const pageNo = z.number().int().min(0).max(9999).nullable()

// ───────── Saisie de la liste ─────────
const entrySchema = z.object({
  clientKey: z.string().min(8).max(64),
  fullName: text(120).min(3, 'Nom complet trop court'),
  cin: text(20).nullable(),
  page: pageNo,
  line: pageNo,
  force: z.boolean().default(false),
})

export type EntryResult = { id: number | null; duplicates: Candidate[] }

export async function addEntry(input: z.input<typeof entrySchema>) {
  return run<EntryResult>(async () => {
    const s = await requireSessionAction({ open: true })
    const d = entrySchema.parse(input)
    const already = get<{ id: number }>('SELECT id FROM eligibility WHERE client_key = ?', d.clientKey)
    if (already) return ok({ id: already.id, duplicates: [] })
    if (!d.force) {
      const dups = similarEntries(d.fullName, d.cin)
      if (dups.length) return ok({ id: null, duplicates: dups })
    }
    const newId = tx((t) => {
      const r = t
        .prepare('INSERT INTO eligibility (full_name, name_norm, name_key, cin, page, line, client_key, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .run(d.fullName, normalizeName(d.fullName), nameKey(d.fullName), normalizeCin(d.cin), d.page, d.line, d.clientKey, s.label)
      return Number(r.lastInsertRowid)
    })
    return ok({ id: newId, duplicates: [] })
  }, 'L’ajout a échoué. Réessayez : la saisie est gardée.')
}

/** Remove a wrong line (only while no basket was given for it). */
export async function deleteEntry(input: { id: number }) {
  return run(async () => {
    await requireSessionAction({ open: true })
    const eid = id.parse(input.id)
    const res = tx((t) => {
      const e = t.prepare('SELECT basket_given FROM eligibility WHERE id = ?').get(eid) as { basket_given: number } | undefined
      if (!e) return 'gone'
      if (e.basket_given) return 'given'
      t.prepare('DELETE FROM eligibility WHERE id = ?').run(eid)
      return 'ok'
    })
    if (res === 'given') return fail('Un bon a déjà été remis pour cette ligne : elle ne peut plus être supprimée.')
    return ok(true)
  }, 'La suppression a échoué.')
}

const importSchema = z.object({
  rows: z
    .array(z.object({ fullName: text(120).min(3), cin: text(20).nullable(), page: pageNo, line: pageNo }))
    .min(1)
    .max(1000),
})

/** CSV typed in Excel: rows already in the list (same CIN, or same name without CIN) are skipped. */
export async function importEntries(input: z.input<typeof importSchema>) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const d = importSchema.parse(input)
    const res = tx((t) => {
      const byCin = t.prepare('SELECT 1 FROM eligibility WHERE cin = ?')
      const byName = t.prepare('SELECT 1 FROM eligibility WHERE name_norm = ? AND (cin IS NULL OR ? IS NULL)')
      const ins = t.prepare('INSERT INTO eligibility (full_name, name_norm, name_key, cin, page, line, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?)')
      let added = 0
      let skipped = 0
      for (const r of d.rows) {
        const cin = normalizeCin(r.cin)
        const norm = normalizeName(r.fullName)
        if ((cin && byCin.get(cin)) || byName.get(norm, cin)) {
          skipped++
          continue
        }
        ins.run(r.fullName, norm, nameKey(r.fullName), cin, r.page, r.line, s.label || 'Import CSV')
        added++
      }
      return { added, skipped }
    })
    return ok(res)
  }, 'L’import a échoué.')
}

// ───────── Sortie ─────────
export type ExitInfo = {
  card: NonNullable<ReturnType<typeof patientCard>>
  complete: boolean
  remaining: string[]
  basket: Candidate | null
  candidates: Candidate[]
}

/** Everything the exit needs about a patient: route finished? basket already given? who in the list? */
export async function exitCheck(input: { patientId: number }) {
  return run<ExitInfo>(async () => {
    await requireSessionAction()
    const pid = id.parse(input.patientId)
    const card = patientCard(pid)
    if (!card) return fail('Patient introuvable.')
    const st = card.patient.status
    const remaining = st === 'attente_a' || st === 'zone_a' ? ['Zone A'] : card.referrals.filter((r) => ['a_faire', 'en_file', 'en_consultation'].includes(r.status)).map((r) => r.name)
    return ok({
      card,
      complete: st === 'termine',
      remaining: st === 'termine' || st === 'parti' ? [] : remaining,
      basket: basketOfPatient(pid),
      candidates: candidatesForPatient(card.patient),
    })
  }, 'Recherche impossible.')
}

export async function findEligible(input: { q: string }) {
  return run(async () => {
    await requireSessionAction()
    return ok(searchEligibility(text(120).parse(input.q)))
  }, 'Recherche impossible.')
}

const giveSchema = z.object({
  key: z.string().min(8).max(64),
  eligibilityId: id,
  patientId: id.nullable(),
  reason: text(200).nullable(), // required when the route is not finished; "Panier seul" without a patient
})

/** "Bon remis": locked, once per line of the list and once per patient. */
export async function giveBasket(input: z.input<typeof giveSchema>) {
  return run(async () => {
    const s = await requireSessionAction({ open: true })
    const d = giveSchema.parse(input)
    const res = tx((t): { error: string } | { givenAt: string } => {
      const e = t.prepare('SELECT basket_given, given_at, given_by, given_key, patient_id FROM eligibility WHERE id = ?').get(d.eligibilityId) as
        { basket_given: number; given_at: string; given_by: string; given_key: string | null; patient_id: number | null } | undefined
      if (!e) return { error: 'Ligne introuvable dans la liste.' }
      if (e.basket_given) {
        if (e.given_key === d.key) return { givenAt: e.given_at } // same tap, retried after a Wi-Fi cut
        const who = e.patient_id ? (t.prepare('SELECT number FROM patient WHERE id = ?').get(e.patient_id) as { number: number } | undefined)?.number : null
        return { error: `Bon déjà remis à ${hhmm(e.given_at)}${e.given_by ? ` par ${e.given_by}` : ''}${who ? ` (patient n° ${who})` : ''}.` }
      }
      let reason = d.reason || null
      if (d.patientId) {
        const p = t.prepare('SELECT status FROM patient WHERE id = ?').get(d.patientId) as { status: string } | undefined
        if (!p) return { error: 'Patient introuvable.' }
        const other = t.prepare('SELECT given_at FROM eligibility WHERE patient_id = ? AND basket_given = 1').get(d.patientId) as { given_at: string } | undefined
        if (other) return { error: `Ce patient a déjà reçu un bon à ${hhmm(other.given_at)}.` }
        if (p.status !== 'termine' && p.status !== 'parti') {
          // Leaving before the end of the route (decided: allowed, with a reason).
          if (!reason) return { error: 'Le parcours n’est pas terminé : indiquez une raison.' }
          t.prepare("UPDATE referral SET status = 'annule', claimed_by = NULL WHERE patient_id = ? AND status IN ('a_faire','en_file','en_consultation')").run(d.patientId)
          t.prepare("UPDATE patient SET status = 'parti', left_reason = ?, claimed_by = NULL, updated_at = ? WHERE id = ?").run(reason, nowIso(), d.patientId)
        }
      } else reason = 'Panier seul'
      const at = nowIso()
      t.prepare('UPDATE eligibility SET basket_given = 1, given_at = ?, given_by = ?, given_reason = ?, given_key = ?, patient_id = ? WHERE id = ?').run(
        at,
        s.label || 'Sortie',
        reason,
        d.key,
        d.patientId,
        d.eligibilityId,
      )
      return { givenAt: at }
    })
    if ('error' in res) return fail(res.error)
    return ok(res)
  }, 'L’enregistrement a échoué. Réessayez.')
}

function hhmm(iso: string) {
  return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' })
}
