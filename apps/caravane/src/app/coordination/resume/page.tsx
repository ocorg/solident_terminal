import type { Metadata } from 'next'
import { APP_NAME } from '@/lib/defaults'
import { requireSession } from '@/lib/auth'
import { computeStats } from '@/lib/stats'
import { PrintButton } from '@/components/print-button'

export const metadata: Metadata = { title: 'Totaux anonymes' }
export const dynamic = 'force-dynamic'

const min = (n: number | null) => (n === null ? '—' : `${n} min`)

/** Printable summary of the day (anonymous: counts only). */
export default async function ResumePage() {
  await requireSession({ coord: true })
  const s = computeStats()
  const p = s.patients
  return (
    <main className="mx-auto max-w-3xl space-y-6 bg-white p-8 text-navy-900 print:p-0">
      <header className="flex items-start justify-between gap-4 border-b-2 border-navy-700 pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-gold-700">Association Solident · totaux anonymes</p>
          <h1 className="font-heading text-2xl font-bold">{APP_NAME}</h1>
          <p className="text-ink-600">
            {s.caravan ? new Date(`${s.caravan.date}T12:00:00`).toLocaleDateString('fr-FR', { dateStyle: 'full' }) : ''}
            {s.caravan?.place ? ` · ${s.caravan.place}` : ''}
          </p>
        </div>
        <PrintButton />
      </header>

      <Section title="Patients">
        <Row k="Inscrits" v={p.total} strong />
        <Row k="Femmes" v={p.women} />
        <Row k="Hommes" v={p.men} />
        {p.sexUnknown > 0 && <Row k="Sexe non indiqué" v={p.sexUnknown} />}
        {p.ages.map((a) => (
          <Row key={a.label} k={a.label} v={a.n} />
        ))}
        {p.ageUnknown > 0 && <Row k="Âge non indiqué" v={p.ageUnknown} />}
      </Section>

      <Section title="Parcours">
        <Row k="Parcours terminés" v={p.finished} strong />
        <Row k="Partis avant la fin" v={p.left} />
        {p.leftReasons.map((r) => (
          <Row key={r.reason} k={`  · ${r.reason}`} v={r.n} />
        ))}
        {p.stillInside > 0 && <Row k="Encore en cours au moment de l’export" v={p.stillInside} />}
        <Row k="Durée moyenne du parcours" v={min(p.avgRoute)} />
      </Section>

      <Section title="Zone A (généralistes)">
        <Row k="Patients vus" v={s.zoneA.seen} strong />
        <Row k="Sans spécialiste (directement à la sortie)" v={s.zoneA.noSpecialist} />
        <Row k="Attente moyenne avant la Zone A" v={min(s.zoneA.avgWait)} />
        <Row k="Absences (appels sans réponse)" v={s.zoneA.absences} />
      </Section>

      <Section title="Spécialités">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-navy-700 text-start text-xs uppercase tracking-wide text-ink-600">
              <th className="py-1.5 text-start">Spécialité</th>
              <th className="py-1.5 text-end">Orientés</th>
              <th className="py-1.5 text-end">Vus</th>
              <th className="py-1.5 text-end">Non vus</th>
              <th className="py-1.5 text-end">Attente moy.</th>
              <th className="py-1.5 text-end">Consultation moy.</th>
            </tr>
          </thead>
          <tbody>
            {s.rooms.map((r) => (
              <tr key={r.name} className="border-b border-navy-100 align-top">
                <td className="py-1.5">
                  <span className="font-semibold">{r.name}</span>
                  {Object.entries(r.actes).length > 0 && (
                    <span className="block text-xs text-ink-600">
                      {Object.entries(r.actes)
                        .map(([a, n]) => `${a} : ${n}`)
                        .join(' · ')}
                    </span>
                  )}
                  {r.formType === 'dentiste' && r.aOrienter > 0 && <span className="block text-xs text-ink-600">À orienter : {r.aOrienter}</span>}
                  {r.formType === 'opticien' && <span className="block text-xs text-ink-600">Lunettes remises : {r.glasses}</span>}
                </td>
                <td className="py-1.5 text-end tabular-nums">{r.oriented}</td>
                <td className="py-1.5 text-end font-semibold tabular-nums">{r.seen}</td>
                <td className="py-1.5 text-end tabular-nums">{r.notSeen}</td>
                <td className="py-1.5 text-end tabular-nums">{min(r.avgWait)}</td>
                <td className="py-1.5 text-end tabular-nums">{min(r.avgConsult)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section title="Paniers alimentaires">
        <Row k="Bons remis" v={s.baskets.given} strong />
        <Row k="  · à des patients" v={s.baskets.toPatients} />
        <Row k="  · panier seul" v={s.baskets.basketOnly} />
        <Row k="  · dont départs avant la fin du parcours" v={s.baskets.earlyLeavers} />
        <Row k="Personnes sur la liste d’éligibilité" v={s.baskets.listSize} />
      </Section>

      <p className="border-t border-navy-100 pt-3 text-xs text-ink-600">
        Généré le {new Date(s.generatedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}. Document anonyme : aucun nom, aucune CIN, aucune note médicale.
      </p>
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid space-y-1">
      <h2 className="font-heading text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

function Row({ k, v, strong }: { k: string; v: string | number; strong?: boolean }) {
  return (
    <p className={`flex justify-between gap-4 border-b border-navy-100 py-1 text-sm ${strong ? 'font-bold' : ''}`}>
      <span className="whitespace-pre">{k}</span>
      <span className="tabular-nums">{v}</span>
    </p>
  )
}
