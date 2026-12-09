// Printable A4 documents of the paper kit (Plan B, or fallback if the laptop fails).
// Everything comes from the caravan's settings: readings, specialties and rooms, the eligibility list.
import { APP_NAME } from '@/lib/defaults'

type Caravan = { day_date: string; place: string }
export type Spec = {
  id: number
  name: string
  room: string
  form_type: 'simple' | 'dentiste' | 'opticien'
  always_last: number
}
export type Reading = {
  id: number
  label: string
  unit: string
  kind: 'number' | 'text' | 'pair'
}
export type EligLine = {
  full_name: string
  cin: string | null
  page: number | null
  line: number | null
}

const day = (c: Caravan) =>
  new Date(`${c.day_date}T12:00:00`).toLocaleDateString('fr-FR', {
    dateStyle: 'long',
  })
const ACTES = ['Consultation', 'Détartrage', 'Extraction', 'Soin / obturation', 'Conseils d’hygiène']

function Tick({ children }: { children: React.ReactNode }) {
  return (
    <span className="me-3 inline-block whitespace-nowrap">
      <span className="tick" />
      {children}
    </span>
  )
}

function Head({ c, title, right }: { c: Caravan; title: string; right?: React.ReactNode }) {
  return (
    <div className="mb-[3mm] flex items-start justify-between gap-[4mm] border-b-[1.5pt] border-navy-700 pb-[2mm]">
      <div>
        <p className="text-[7.5pt] font-bold uppercase tracking-wide text-gold-700">Association Solident · {title}</p>
        <p className="font-heading text-[12pt] font-bold leading-tight">{APP_NAME}</p>
        <p className="text-[8.5pt] text-ink-600">
          {day(c)}
          {c.place ? ` · ${c.place}` : ''}
        </p>
      </div>
      {right}
    </div>
  )
}

// ───────── Patient sheet (one A4 per patient) ─────────
export function PatientSheet({ c, number, readings, specs }: { c: Caravan; number: number | null; readings: Reading[]; specs: Spec[] }) {
  const compact = specs.length > 8
  const simpleH = compact ? '17mm' : '24mm'
  return (
    <section className="sheet">
      <div>
        <div className="sheet-fit">
          <Head
            c={c}
            title="Fiche patient"
            right={
              <div className="flex h-[19mm] min-w-[34mm] flex-col items-center justify-center rounded-[2mm] border-[2pt] border-navy-700 px-[2mm]">
                <span className="text-[7pt] font-bold uppercase text-ink-600">N° patient</span>
                <span className="font-heading text-[24pt] font-bold leading-none">{number ?? ''}</span>
              </div>
            }
          />

          <div className="box mb-[2.5mm] grid grid-cols-[1fr_22mm_30mm_42mm] items-end gap-x-[3mm]">
            <Field label="Nom complet" />
            <Field label="Âge" />
            <div>
              <p className="text-[7.5pt] font-semibold text-ink-600">Sexe</p>
              <p className="pt-[1mm]">
                <Tick>F</Tick>
                <Tick>H</Tick>
              </p>
            </div>
            <Field label="CIN" />
          </div>

          <div className="box mb-[2.5mm]">
            <p className="mb-[1mm] font-heading text-[10pt] font-bold">Zone A · généraliste</p>
            <div className="grid grid-cols-3 gap-x-[4mm]">
              {readings.map((r) => (
                <Field key={r.id} label={`${r.label}${r.unit ? ` (${r.unit})` : ''}`} placeholder={r.kind === 'pair' ? '/' : ''} />
              ))}
            </div>
            <Field label="Plainte / motif" />
            <div className="mt-[1.5mm] text-[9pt]">
              <span className="me-2 font-semibold">Spécialistes à voir :</span>
              {specs.map((s) => (
                <Tick key={s.id}>{s.name}</Tick>
              ))}
              <Tick>
                <b>Aucun</b> (sortie)
              </Tick>
            </div>
            <div className="mt-[1mm] w-[70mm]">
              <Field label="Médecin" />
            </div>
          </div>

          <div className={`mb-[2.5mm] grid gap-[2.5mm] ${compact ? 'grid-cols-3' : 'grid-cols-2'}`}>
            {specs.map((s) =>
              s.form_type === 'dentiste' ? (
                <div key={s.id} className="box">
                  <SpecTitle s={s} />
                  <p className="text-[8.5pt]">
                    {ACTES.map((a) => (
                      <Tick key={a}>{a}</Tick>
                    ))}
                  </p>
                  <Field label="Dents (n° FDI)" />
                  <p className="mt-[1mm] text-[8.5pt]">
                    <Tick>À orienter (cabinet / hôpital)</Tick>
                  </p>
                  <Sign />
                </div>
              ) : s.form_type === 'opticien' ? (
                <div key={s.id} className="box">
                  <SpecTitle s={s} />
                  <table className="ruled text-[8pt]">
                    <thead>
                      <tr>
                        <th />
                        <th>Acuité</th>
                        <th>Sphère</th>
                        <th>Cylindre</th>
                        <th>Axe</th>
                      </tr>
                    </thead>
                    <tbody>
                      {['OD', 'OG'].map((e) => (
                        <tr key={e} className="h-[6mm]">
                          <td className="font-semibold">{e}</td>
                          <td />
                          <td />
                          <td />
                          <td />
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="mt-[1mm] flex items-end gap-[3mm] text-[8.5pt]">
                    <div className="w-[25mm]">
                      <Field label="Addition" />
                    </div>
                    <Tick>Lunettes remises</Tick>
                  </div>
                  <Sign />
                </div>
              ) : (
                <div key={s.id} className="box flex flex-col" style={{ minHeight: simpleH }}>
                  <SpecTitle s={s} />
                  <Field label="Note" />
                  <div className="mt-auto">
                    <Sign />
                  </div>
                </div>
              ),
            )}
          </div>

          <div className="box grid grid-cols-[auto_1fr_auto] items-end gap-x-[4mm]">
            <div>
              <p className="font-heading text-[10pt] font-bold">Sortie</p>
              <p className="text-[8.5pt]">
                <Tick>Parcours terminé</Tick>
                <Tick>Parti avant la fin</Tick>
              </p>
            </div>
            <Field label="Raison du départ" />
            <p className="text-[8.5pt]">
              <Tick>
                <b>Bon remis</b>
              </Tick>
              à ____ h ____ · initiales ______
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

function SpecTitle({ s }: { s: Spec }) {
  return (
    <div className="mb-[0.5mm] flex items-baseline justify-between gap-2">
      <p className="font-heading text-[9.5pt] font-bold">
        {s.name}
        {s.room && <span className="font-sans text-[8pt] font-normal text-ink-600"> · {s.room}</span>}
      </p>
      <p className="text-[8pt]">
        <Tick>Vu</Tick>
        <Tick>Absent</Tick>
      </p>
    </div>
  )
}

function Sign() {
  return <p className="mt-[1.5mm] border-t border-dashed border-[#8aa3b1] pt-[0.5mm] text-[7pt] text-ink-600">Signature ou cachet</p>
}

function Field({ label, placeholder = '' }: { label: string; placeholder?: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate pt-[1mm] text-[7.5pt] font-semibold text-ink-600">{label}</p>
      <p className="write text-center text-ink-600">{placeholder}</p>
    </div>
  )
}

// ───────── Registration register (numbers pre-printed) ─────────
export const REGISTER_ROWS = 25

export function RegisterPage({ c, from, page, pages }: { c: Caravan; from: number; page: number; pages: number }) {
  const nums = Array.from({ length: REGISTER_ROWS }, (_, i) => from + i)
  return (
    <section className="sheet">
      <Head
        c={c}
        title="Registre d’inscription"
        right={
          <p className="font-heading text-[11pt] font-bold">
            Page {page} / {pages}
          </p>
        }
      />
      <p className="mb-[2mm] text-[8pt] text-ink-600">Un numéro par personne, dans l’ordre. Le même numéro est écrit sur la fiche ou la carte du patient.</p>
      <table className="ruled">
        <thead>
          <tr>
            <th className="w-[14mm]">N°</th>
            <th>Nom complet</th>
            <th className="w-[13mm]">Âge</th>
            <th className="w-[13mm]">Sexe</th>
            <th className="w-[30mm]">CIN</th>
            <th className="w-[34mm]">Remarque</th>
          </tr>
        </thead>
        <tbody>
          {nums.map((n) => (
            <tr key={n} className="h-[9.4mm]">
              <td className="text-center font-heading text-[11pt] font-bold">{n}</td>
              <td />
              <td />
              <td />
              <td />
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

// ───────── Room tally sheet ─────────
const TALLY_ROWS = 26

export function TallyPage({ c, s, page, pages }: { c: Caravan; s: Spec | { name: string; room: string }; page: number; pages: number }) {
  return (
    <section className="sheet">
      <Head
        c={c}
        title="Feuille de salle"
        right={
          <div className="text-end">
            <p className="font-heading text-[13pt] font-bold leading-tight">{s.name}</p>
            <p className="text-[9pt] text-ink-600">
              {s.room ? `${s.room} · ` : ''}page {page} / {pages}
            </p>
          </div>
        }
      />
      <table className="ruled">
        <thead>
          <tr>
            <th className="w-[20mm]">N° patient</th>
            <th className="w-[18mm]">Heure</th>
            <th className="w-[14mm]">Vu</th>
            <th className="w-[22mm]">Absent</th>
            <th>Médecin / note</th>
            <th className="w-[30mm]">Envoyé ensuite vers</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: TALLY_ROWS }, (_, i) => (
            <tr key={i} className="h-[8.6mm]">
              <td />
              <td />
              <td className="text-center">
                <span className="tick" />
              </td>
              <td className="text-[8pt] text-ink-600">
                <span className="tick" />
                <span className="tick" />
                <span className="tick" />
              </td>
              <td />
              <td />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-[3mm] text-[9pt]">
        Total de la page : vus ______ · absents non revenus ______ · <span className="text-ink-600">Absent : cocher une case par appel sans réponse.</span>
      </p>
    </section>
  )
}

// ───────── Eligibility checklist (from the list typed in the app) ─────────
export const ELIG_ROWS = 32

export function EligibilityPage({ c, lines, page, pages, from }: { c: Caravan; lines: EligLine[]; page: number; pages: number; from: number }) {
  return (
    <section className="sheet">
      <Head
        c={c}
        title="Liste d’éligibilité · panier"
        right={
          <p className="font-heading text-[11pt] font-bold">
            Page {page} / {pages}
          </p>
        }
      />
      <p className="mb-[2mm] text-[8pt] text-ink-600">Ordre alphabétique. Vérifier par la CIN, sinon par le nom complet. Un seul bon par ligne : cocher et noter le n° patient (ou « panier seul »).</p>
      <table className="ruled text-[8.5pt]">
        <thead>
          <tr>
            <th className="w-[9mm]">#</th>
            <th>Nom complet</th>
            <th className="w-[26mm]">CIN</th>
            <th className="w-[16mm]">Liste</th>
            <th className="w-[12mm]">Bon</th>
            <th className="w-[20mm]">N° patient</th>
            <th className="w-[24mm]">Heure · init.</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i} className="h-[7.4mm]">
              <td className="text-center text-ink-600">{from + i}</td>
              <td className="font-semibold">{l.full_name}</td>
              <td>{l.cin ?? ''}</td>
              <td className="text-[7.5pt] text-ink-600">{l.page !== null ? `p.${l.page}${l.line !== null ? ` l.${l.line}` : ''}` : ''}</td>
              <td className="text-center">
                <span className="tick" />
              </td>
              <td />
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

// ───────── Instructions (one page) ─────────
export function GuidePage({ c, specs }: { c: Caravan; specs: Spec[] }) {
  const lastNames = specs
    .filter((s) => s.always_last)
    .map((s) => s.name)
    .join(', ')
  const steps: [string, string][] = [
    ['Inscription', 'Prendre la ligne suivante du registre : écrire nom, âge, sexe, CIN. Donner au patient la fiche qui porte le même numéro (ou écrire ce numéro sur une fiche vierge).'],
    ['Zone A', 'Appeler les numéros dans l’ordre. Remplir le cadre Zone A, cocher les spécialistes à voir (ou « Aucun » : directement à la sortie).'],
    [
      'Zone B',
      `Le patient va d’abord vers la file la plus courte parmi les spécialités cochées${lastNames ? ` (${lastNames} : toujours en dernier)` : ''}. Chaque salle coche « Vu » sur la fiche, signe ou tamponne, note le n° sur sa feuille de salle, puis envoie vers la spécialité suivante (la plus courte).`,
    ],
    ['Absent', 'Patient appelé mais absent : cocher une case « Absent » sur la feuille de salle, le rappeler plus tard.'],
    [
      'Sortie',
      'Vérifier la fiche (toutes les spécialités cochées sont « Vu »). Chercher la personne dans la liste d’éligibilité (CIN d’abord, sinon nom). Si elle y est et que la case n’est pas déjà cochée : cocher, noter le n° patient et l’heure, cocher « Bon remis » sur la fiche.',
    ],
    ['Panier seul', 'Personne venue seulement pour le panier : chercher dans la liste, cocher, écrire « panier seul » à la place du n° patient.'],
    [
      'Si l’ordinateur tombe en panne',
      'Continuer sur papier avec les mêmes numéros : noter le dernier numéro donné par l’application et reprendre le registre au numéro suivant. Les fiches déjà commencées restent valables.',
    ],
    ['Fin de journée', 'Compter les totaux (vus par salle, bons remis). Les fiches et listes contiennent des données personnelles : les remettre au responsable, qui les détruit après le décompte.'],
  ]
  return (
    <section className="sheet">
      <Head c={c} title="Mode d’emploi du kit papier" />
      <ol className="space-y-[3mm]">
        {steps.map(([t, d], i) => (
          <li key={t} className="flex gap-[3mm]">
            <span className="flex h-[7mm] w-[7mm] shrink-0 items-center justify-center rounded-full bg-navy-700 font-heading text-[10pt] font-bold text-white">{i + 1}</span>
            <div>
              <p className="font-heading text-[11pt] font-bold">{t}</p>
              <p className="text-[10pt]">{d}</p>
            </div>
          </li>
        ))}
      </ol>
      {specs.length > 0 && (
        <div className="box mt-[5mm]">
          <p className="font-heading text-[10pt] font-bold">Salles du jour</p>
          <p className="text-[10pt]">
            {specs.map((s, i) => (
              <span key={s.id}>
                {i > 0 && ' · '}
                {s.name}
                {s.room ? ` (${s.room})` : ''}
              </span>
            ))}
          </p>
        </div>
      )}
    </section>
  )
}
