import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSession, isLaptop } from '@/lib/auth'
import { all, getCaravan, listReadings, listSpecialties } from '@/lib/db'
import { FitSheets } from '@/components/fit-sheets'
import { PrintButton } from '@/components/print-button'
import { ELIG_ROWS, EligibilityPage, GuidePage, PatientSheet, REGISTER_ROWS, RegisterPage, TallyPage, type EligLine } from './sheets'

export const metadata: Metadata = { title: 'Kit papier' }
export const dynamic = 'force-dynamic'

type Search = Record<string, string | string[] | undefined>
const int = (v: string | string[] | undefined, def: number, min: number, max: number) => {
  const n = Number(Array.isArray(v) ? v[0] : v)
  return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : def
}

/**
 * Paper kit, printed at home before the day (Plan B), also the fallback if the laptop fails.
 * Laptop or coordinator only: the eligibility checklist contains names and CIN.
 */
export default async function ImprimerPage({ searchParams }: { searchParams: Promise<Search> }) {
  const c = getCaravan()
  if (!c) redirect('/')
  const s = await getSession()
  if (!(await isLaptop()) && !s?.coord) redirect(s ? '/station?refus=coord' : '/connexion')

  const q = await searchParams
  const chosen = Object.keys(q).length > 0 // first visit: everything ticked with default amounts
  const on = (k: string) => !chosen || q[k] === '1'
  const specs = listSpecialties().filter((x) => x.active)
  const readings = listReadings().filter((x) => x.active)
  const elig = all<EligLine>('SELECT full_name, cin, page, line FROM eligibility ORDER BY full_name COLLATE NOCASE')

  const sheetFrom = int(q.de, 1, 0, 99999)
  const sheetTo = int(q.a, 50, 0, 99999)
  const numbered = !chosen || q.numeros === '1'
  const sheetCount = Math.min(500, Math.max(0, sheetTo - sheetFrom + 1))
  const regFrom = int(q.regde, 1, 1, 99999)
  const regPages = int(q.regpages, 4, 0, 40)
  const tallyPages = int(q.salle, 2, 0, 10)
  const eligPages = Math.ceil(elig.length / ELIG_ROWS)

  const docs = {
    guide: on('guide'),
    fiches: on('fiches') && sheetCount > 0,
    registre: on('registre') && regPages > 0,
    salles: on('salles') && tallyPages > 0,
    liste: on('liste') && elig.length > 0,
  }
  const total = (docs.guide ? 1 : 0) + (docs.fiches ? sheetCount : 0) + (docs.registre ? regPages : 0) + (docs.salles ? tallyPages * (specs.length + 1) : 0) + (docs.liste ? eligPages : 0)

  return (
    <>
      <div className="no-print mx-auto max-w-[210mm] space-y-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-gold-700">Plan B · à imprimer avant la caravane</p>
            <h1 className="font-heading text-3xl font-bold">Kit papier</h1>
            <p className="text-ink-600">Mêmes numéros, mêmes salles, même parcours que l’application. Sert aussi de secours si l’ordinateur tombe en panne.</p>
          </div>
          <Link href={s?.station === 'coordination' ? '/coordination' : s?.station === 'preparation' ? '/preparation' : '/'} className="btn btn-ghost">
            Retour
          </Link>
        </div>

        <form method="get" className="card space-y-3 p-5">
          <Choice name="guide" checked={docs.guide} label="Mode d’emploi (1 page)" />
          <Choice name="fiches" checked={on('fiches')} label="Fiches patient (1 page par patient)">
            <span className="flex flex-wrap items-center gap-2 text-sm">
              du n°
              <input name="de" type="number" min={0} defaultValue={sheetFrom} className="field w-24 py-1" />
              au n°
              <input name="a" type="number" min={0} defaultValue={sheetTo} className="field w-24 py-1" />
              <label className="flex items-center gap-2">
                <input type="checkbox" name="numeros" value="1" defaultChecked={numbered} /> numéros pré-imprimés
              </label>
              <span className="text-ink-600">(500 au maximum par impression)</span>
            </span>
          </Choice>
          <Choice name="registre" checked={on('registre')} label={`Registre d’inscription (${REGISTER_ROWS} numéros par page)`}>
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <input name="regpages" type="number" min={0} max={40} defaultValue={regPages} className="field w-20 py-1" /> pages, à partir du n°
              <input name="regde" type="number" min={1} defaultValue={regFrom} className="field w-24 py-1" />
            </span>
          </Choice>
          <Choice name="salles" checked={on('salles')} label={`Feuilles de salle (Zone A + ${specs.length} spécialités)`}>
            <span className="flex flex-wrap items-center gap-2 text-sm">
              <input name="salle" type="number" min={0} max={10} defaultValue={tallyPages} className="field w-20 py-1" /> pages par salle
            </span>
          </Choice>
          <Choice name="liste" checked={on('liste') && elig.length > 0} disabled={!elig.length} label={elig.length ? `Liste d’éligibilité à cocher (${elig.length} personnes, ordre alphabétique)` : 'Liste d’éligibilité : pas encore saisie dans l’application'} />
          <div className="flex flex-wrap items-center gap-3 border-t border-navy-100 pt-3">
            <button type="submit" className="btn btn-ghost">
              Mettre à jour l’aperçu
            </button>
            <PrintButton label={`Imprimer (${total} page${total > 1 ? 's' : ''})`} />
          </div>
          <p className="text-xs text-ink-600">Dans la fenêtre d’impression : format A4, marges « par défaut », et cocher « Graphiques d’arrière-plan » si les cadres gris ne s’impriment pas.</p>
        </form>
      </div>

      <FitSheets />
      <div className="pb-10 print:pb-0">
        {docs.guide && <GuidePage c={c} specs={specs} />}
        {docs.registre && Array.from({ length: regPages }, (_, i) => <RegisterPage key={`r${i}`} c={c} from={regFrom + i * REGISTER_ROWS} page={i + 1} pages={regPages} />)}
        {docs.fiches && Array.from({ length: sheetCount }, (_, i) => <PatientSheet key={`f${i}`} c={c} number={numbered ? sheetFrom + i : null} readings={readings} specs={specs} />)}
        {docs.salles &&
          [{ id: 0, name: 'Zone A', room: '' }, ...specs].flatMap((sp) =>
            Array.from({ length: tallyPages }, (_, i) => <TallyPage key={`t${sp.id}-${i}`} c={c} s={sp} page={i + 1} pages={tallyPages} />),
          )}
        {docs.liste && Array.from({ length: eligPages }, (_, i) => <EligibilityPage key={`e${i}`} c={c} lines={elig.slice(i * ELIG_ROWS, (i + 1) * ELIG_ROWS)} from={i * ELIG_ROWS + 1} page={i + 1} pages={eligPages} />)}
      </div>
    </>
  )
}

function Choice({ name, checked, label, disabled, children }: { name: string; checked: boolean; label: string; disabled?: boolean; children?: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className={`flex items-center gap-2 font-semibold ${disabled ? 'text-ink-600' : ''}`}>
        <input type="checkbox" name={name} value="1" defaultChecked={checked} disabled={disabled} />
        {label}
      </label>
      {children && <div className="ps-7">{children}</div>}
    </div>
  )
}
