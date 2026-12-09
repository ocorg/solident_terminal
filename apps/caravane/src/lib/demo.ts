import 'server-only'
import type { DatabaseSync } from 'node:sqlite'
import { hashPin } from './auth'
import { autoWipeAt, tx } from './db'
import { DEFAULT_READINGS, DEFAULT_SPECIALTIES } from './defaults'
import { nameKey, normalizeCin, normalizeName } from './names'
import { APP_NAME } from './defaults'

// Demo caravan: fake patients at every stage of the route, a fake eligibility list with
// spelling variants, baskets already given. To try every screen without typing 300 people.
// Everything is fictitious. "Effacer la journée" removes it.

export const DEMO_DAY_PIN = '1234'
export const DEMO_COORD_PIN = '123456'

const WOMEN = [
  'Fatima Zahra',
  'Khadija',
  'Aicha',
  'Malika',
  'Naima',
  'Saida',
  'Rachida',
  'Latifa',
  'Hafsa',
  'Imane',
  'Salma',
  'Meryem',
  'Hanane',
  'Zineb',
  'Nadia',
  'Samira',
  'Houda',
  'Loubna',
  'Kawtar',
  'Siham',
]
const MEN = [
  'Mohamed',
  'Ahmed',
  'Youssef',
  'Hassan',
  'Abdellah',
  'Mustapha',
  'Rachid',
  'Omar',
  'Brahim',
  'Said',
  'Khalid',
  'Hamza',
  'Ayoub',
  'Mehdi',
  'Abderrahim',
  'Driss',
  'Karim',
  'Yassine',
  'Hicham',
  'Lahcen',
]
const LAST = [
  'El Idrissi',
  'Benali',
  'Alaoui',
  'Amrani',
  'Tazi',
  'Bennani',
  'El Fassi',
  'Berrada',
  'Chraibi',
  'Ouazzani',
  'Lahlou',
  'Kettani',
  'Bouzidi',
  'El Amrani',
  'Haddad',
  'Naciri',
  'Sqalli',
  'Zniber',
  'Belkadi',
  'Ait Ouarab',
  'Oulad Ali',
  'El Khattabi',
  'Boukhari',
  'Ziani',
  'Mansouri',
]
const CIN_LETTERS = ['A', 'AB', 'BE', 'BH', 'C', 'CD', 'D', 'DA', 'EE', 'F', 'G', 'H', 'J', 'K', 'L', 'Z']
const REASONS = ['Parti avant la fin', 'Ne veut pas attendre', 'Malaise / urgence']

/** Same name written another way, as on a paper list (Mohamed / Mohammed, El Idrissi / Elidrissi…). */
function variant(name: string, r: () => number) {
  const rules: [RegExp, string][] = [
    [/Mohamed/, 'Mohammed'],
    [/Youssef/, 'Yousef'],
    [/Fatima Zahra/, 'Fatimazahra'],
    [/Aicha/, 'Aïcha'],
    [/El (\w)/, 'El$1'],
    [/ou/, 'u'],
    [/ss/, 's'],
    [/Khadija/, 'Khadidja'],
    [/Abdellah/, 'Abdallah'],
    [/Mustapha/, 'Mustafa'],
  ]
  const hits = rules.filter(([re]) => re.test(name))
  if (!hits.length || r() < 0.35) return name
  const [re, to] = hits[Math.floor(r() * hits.length)]!
  return name.replace(re, to)
}

export function seedDemo({ patients = 300, list = 400 } = {}) {
  // Deterministic pseudo-random: the same demo every time.
  let seed = 20261209
  const r = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)]!
  const now = Date.now()
  const iso = (t: number) => new Date(t).toISOString()
  const today = new Date()
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  tx((t: DatabaseSync) => {
    t.prepare('INSERT INTO caravan (id, name, day_date, place, status, day_pin_hash, coord_pin_hash, auto_wipe_at) VALUES (1, ?, ?, ?, ?, ?, ?, ?)').run(
      APP_NAME,
      day,
      'Démonstration · patients fictifs',
      'en_cours',
      hashPin(DEMO_DAY_PIN),
      hashPin(DEMO_COORD_PIN),
      autoWipeAt(day),
    )
    const insR = t.prepare('INSERT INTO reading_def (label, unit, kind, sort) VALUES (?, ?, ?, ?)')
    DEFAULT_READINGS.forEach((x, i) => insR.run(x.label, x.unit, x.kind, i))
    const insS = t.prepare('INSERT INTO specialty (name, room, form_type, always_last, sort) VALUES (?, ?, ?, ?, ?)')
    DEFAULT_SPECIALTIES.forEach((x, i) => insS.run(x.name, x.room, x.form_type, x.always_last ? 1 : 0, i))
    const readings = t.prepare('SELECT id, label FROM reading_def ORDER BY sort').all() as { id: number; label: string }[]
    const specs = t.prepare('SELECT id, name, form_type, always_last FROM specialty ORDER BY sort').all() as { id: number; name: string; form_type: string; always_last: number }[]
    const spec = (n: string) => specs.find((s) => s.name.startsWith(n))!

    const insP = t.prepare(
      'INSERT INTO patient (number, full_name, name_norm, name_key, age, sex, cin, status, left_reason, registered_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const insV = t.prepare('INSERT INTO area_a_visit (patient_id, readings, complaint, note, doctor, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    const insRef = t.prepare('INSERT INTO referral (patient_id, specialty_id, status, claimed_by, absences, queued_at, called_at, done_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    const insN = t.prepare('INSERT INTO specialist_note (referral_id, form, note, doctor) VALUES (?, ?, ?, ?)')
    const people: { id: number; name: string; cin: string | null; status: string; doneAt: number }[] = []

    const start = now - 6 * 3600_000
    for (let i = 0; i < patients; i++) {
      const female = r() < 0.55
      const age = r() < 0.25 ? 2 + Math.floor(r() * 13) : 15 + Math.floor(r() * 70)
      const name = `${pick(female ? WOMEN : MEN)} ${pick(LAST)}`
      const cin = age >= 18 && r() < 0.7 ? `${pick(CIN_LETTERS)}${100000 + Math.floor(r() * 899999)}` : null
      const arrived = start + (i / patients) * (6 * 3600_000 - 5 * 60_000)
      const f = i / patients
      const stage = f < 0.6 ? (i % 17 === 5 ? 'parti' : 'termine') : f < 0.85 ? 'zone_b' : 'attente_a'
      const pid = Number(
        insP.run(
          i + 1,
          name,
          normalizeName(name),
          nameKey(name),
          age,
          female ? 'F' : 'M',
          normalizeCin(cin),
          stage,
          stage === 'parti' ? pick(REASONS) : null,
          `Accueil ${1 + (i % 2)}`,
          iso(arrived),
          iso(arrived),
        ).lastInsertRowid,
      )
      let clock = arrived
      if (stage === 'attente_a') {
        people.push({ id: pid, name, cin, status: stage, doneAt: clock })
        continue
      }

      // Zone A
      clock += (10 + r() * 30) * 60_000
      const values: Record<string, string> = {}
      for (const rd of readings) {
        if (rd.label.startsWith('Tension')) values[rd.id] = `${11 + Math.floor(r() * 5)}/${7 + Math.floor(r() * 3)}`
        else if (rd.label.startsWith('Glyc')) values[rd.id] = (0.8 + r() * 0.9).toFixed(2)
        else if (rd.label.startsWith('Poids')) values[rd.id] = String(age < 15 ? 12 + age * 3 : 50 + Math.floor(r() * 40))
        else if (rd.label.startsWith('Temp')) values[rd.id] = (36.4 + r() * 1.4).toFixed(1)
        else if (rd.label.startsWith('Fréq')) values[rd.id] = String(62 + Math.floor(r() * 30))
      }
      insV.run(
        pid,
        JSON.stringify(values),
        pick(['Douleurs dentaires', 'Baisse de la vue', 'Fatigue', 'Contrôle', 'Toux', 'Maux de tête', 'Démangeaisons']),
        '',
        `Dr ${pick(['A', 'B', 'C'])}`,
        iso(clock),
      )

      // Specialties to see (plausible for age and sex); optician always last
      const want = new Set<number>()
      if (r() < 0.5) want.add(spec('Dent').id)
      if (age < 15 && r() < 0.6) want.add(spec('Pédia').id)
      if (female && age >= 18 && r() < 0.2) want.add(spec('Gyné').id)
      if (age > 45 && r() < 0.3) want.add(spec('Cardio').id)
      if (r() < 0.15) want.add(spec('Derma').id)
      if (r() < 0.12) want.add(spec('ORL').id)
      if (r() < 0.4) want.add(spec('Optique').id)
      if (r() < 0.08) want.clear()
      const route = specs.filter((s) => want.has(s.id)).sort((a, b) => a.always_last - b.always_last || r() - 0.5)
      const doneCount = stage === 'zone_b' ? Math.floor(r() * route.length) : route.length
      if (stage === 'zone_b' && route.length === 0) route.push(spec('Dent'))

      route.forEach((s, k) => {
        const queued = clock
        if (stage === 'parti' && k >= Math.max(1, route.length - 1)) {
          insRef.run(pid, s.id, 'annule', null, 0, null, null, null)
          return
        }
        if (k < doneCount) {
          const called = queued + (5 + r() * 40) * 60_000
          const done = called + (4 + r() * 12) * 60_000
          clock = done
          const absences = r() < 0.06 ? 1 : 0
          const rid = Number(insRef.run(pid, s.id, 'fait', null, absences, iso(queued), iso(called), iso(done)).lastInsertRowid)
          const form =
            s.form_type === 'dentiste'
              ? {
                  actes: ['Consultation', ...(r() < 0.5 ? ['Détartrage'] : []), ...(r() < 0.3 ? ['Extraction'] : [])],
                  dents: r() < 0.5 ? pick(['16', '26', '36', '46', '11']) : '',
                  aOrienter: r() < 0.1,
                }
              : s.form_type === 'opticien'
                ? { acuiteOD: `${5 + Math.floor(r() * 5)}/10`, acuiteOG: `${5 + Math.floor(r() * 5)}/10`, lunettes: r() < 0.7 }
                : {}
          insN.run(rid, JSON.stringify(form), r() < 0.3 ? 'RAS' : '', `Dr ${s.name.slice(0, 4)}`)
        } else if (k === doneCount) {
          const inRoom = r() < 0.15
          insRef.run(pid, s.id, inRoom ? 'en_consultation' : 'en_file', inRoom ? 'demo' : null, r() < 0.08 ? 1 : 0, iso(clock), inRoom ? iso(now - 4 * 60_000) : null, null)
        } else insRef.run(pid, s.id, 'a_faire', null, 0, null, null, null)
      })
      t.prepare('UPDATE patient SET updated_at = ? WHERE id = ?').run(iso(Math.min(clock, now - 60_000)), pid)
      people.push({ id: pid, name, cin, status: stage, doneAt: Math.min(clock, now - 60_000) })
    }

    // Eligibility list: about half of the patients (spelled differently), plus people who did not come.
    const insE = t.prepare(
      'INSERT INTO eligibility (full_name, name_norm, name_key, cin, page, line, basket_given, given_at, given_by, given_reason, patient_id, entered_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
    const rows: { name: string; cin: string | null; patient?: (typeof people)[number] }[] = []
    for (const p of people) if (r() < 0.55) rows.push({ name: variant(p.name, r), cin: p.cin && r() < 0.6 ? p.cin : null, patient: p })
    while (rows.length < list) {
      const female = r() < 0.55
      rows.push({ name: `${pick(female ? WOMEN : MEN)} ${pick(LAST)}`, cin: r() < 0.5 ? `${pick(CIN_LETTERS)}${100000 + Math.floor(r() * 899999)}` : null })
    }
    rows.sort(() => r() - 0.5)
    let basketOnly = 0
    rows.forEach((x, i) => {
      const p = x.patient
      const given = p && (p.status === 'termine' || p.status === 'parti') && r() < 0.85
      const alone = !p && basketOnly < 12 && r() < 0.05
      if (alone) basketOnly++
      insE.run(
        x.name,
        normalizeName(x.name),
        nameKey(x.name),
        normalizeCin(x.cin),
        1 + Math.floor(i / 30),
        1 + (i % 30),
        given || alone ? 1 : 0,
        given ? iso(p!.doneAt + 5 * 60_000) : alone ? iso(now - r() * 4 * 3600_000) : null,
        given || alone ? pick(['Sortie 1', 'Sortie 2']) : null,
        alone ? 'Panier seul' : given && p!.status === 'parti' ? 'Parti avant la fin' : null,
        given ? p!.id : null,
        pick(['Saisie 1', 'Saisie 2', 'Saisie 3']),
      )
    })
  })
}
