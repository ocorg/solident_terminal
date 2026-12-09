// P2 end-to-end check against the portable server (fresh data folder).
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../../tools/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')

const HERE = path.join(os.tmpdir(), 'caravane-tests', 'parcours') // test database, screenshots, PDFs
const BUNDLE = fileURLToPath(new URL('../dist/Caravane-Solident', import.meta.url))
const DATA = path.join(HERE, 'data')
const dayISO = (offset = 0) => new Date(Date.now() + offset * 86400_000).toLocaleDateString('sv-SE') // YYYY-MM-DD, laptop time
// The laptop's own browser: opened with the secret key the launcher uses (data/ordinateur.key).
const laptopUrl = () => `/ordinateur?cle=${readFileSync(path.join(DATA, 'ordinateur.key'), 'utf8').trim()}`
const PORT = 8090
rmSync(DATA, { recursive: true, force: true })
mkdirSync(DATA, { recursive: true })

const ip = Object.values(os.networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address
const LAPTOP = `http://localhost:${PORT}`
const PHONE = `http://${ip}:${PORT}`

const server = spawn(path.join(BUNDLE, 'node/node.exe'), ['server.js'], {
  cwd: path.join(BUNDLE, 'app/apps/caravane'),
  env: { ...process.env, PORT: String(PORT), HOSTNAME: '0.0.0.0', CARAVANE_DATA_DIR: DATA, NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stderr.on('data', (d) => process.stderr.write('[server] ' + d))
await new Promise((r) => setTimeout(r, 2500))

const results = []
const check = (name, okv, extra = '') => {
  results.push([okv ? 'PASS' : 'FAIL', name, extra])
  console.log(okv ? 'PASS' : 'FAIL', name, extra)
}
const external = new Set()

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', headless: true })
async function ctx(base, mobile = true) {
  const c = await browser.newContext({ baseURL: base, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: mobile, hasTouch: mobile })
  c.on('request', (r) => {
    const h = new URL(r.url()).hostname
    if (!['localhost', '127.0.0.1', ip].includes(h) && !r.url().startsWith('data:')) external.add(r.url())
  })
  return c
}

try {
  // ── laptop setup
  const lap = await (await ctx(LAPTOP, false)).newPage()
  await lap.goto(laptopUrl())
  await lap.fill('#s-place', 'Douar Test, Ksar El Kébir')
  await lap.fill('#s-date', dayISO())
  await lap.fill('#s-day', '1234')
  await lap.fill('#s-coord', '987654')
  await lap.click('button:has-text("Créer la caravane")')
  await lap.waitForTimeout(1500)
  await lap.screenshot({ path: path.join(HERE, 'p2-setup.png') })
  await lap.waitForSelector('#s-place', { state: 'detached', timeout: 15000 })
  check('setup done on laptop', true)

  async function phone(station, opts = {}) {
    const c = await ctx(PHONE)
    const p = await c.newPage()
    await p.goto('/connexion')
    for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click()
    await p.getByRole('button', { name: 'Valider' }).click()
    await p.waitForURL('**/station')
    await p.getByRole('button', { name: new RegExp(station) }).click()
    if (opts.specialty) await p.selectOption('#sp', { label: opts.specialty })
    if (opts.label) await p.fill('#lbl', opts.label)
    await p.getByRole('button', { name: 'Commencer' }).click()
    await p.waitForURL('**/poste')
    return p
  }

  // ── Inscription
  const ins = await phone('^Inscription', { label: 'Accueil 1' })
  async function register(p, name, age, sex) {
    await p.fill('#i-name', name)
    await p.fill('#i-age', String(age))
    if (sex)
      await p
        .getByRole('radio', { name: sex === 'F' ? /F/ : /M|H/ })
        .first()
        .click()
    await p.getByRole('button', { name: 'Inscrire' }).click()
  }
  async function bigNumber(p) {
    const el = p.locator('p.tabular-nums').first()
    await el.waitFor({ timeout: 10000 })
    return Number(await el.textContent())
  }
  await register(ins, 'Fatima Zahra El Idrissi', 45, 'F')
  const n1 = await bigNumber(ins)
  check('first registration gets n°1', n1 === 1, `got ${n1}`)
  await ins.getByRole('button', { name: 'Inscription suivante' }).click()
  await register(ins, 'Mohamed Benali', 30, 'M')
  const n2 = await bigNumber(ins)
  check('second registration gets n°2', n2 === 2, `got ${n2}`)
  await ins.getByRole('button', { name: 'Inscription suivante' }).click()
  await register(ins, 'Fatma Zahra Idrisi', 46, 'F')
  await ins.waitForSelector('text=Déjà inscrit ?', { timeout: 10000 })
  check('near-duplicate name is flagged', true)
  await ins.getByRole('button', { name: 'C’est elle' }).click()
  const same = await bigNumber(ins)
  check('"C’est elle" shows the existing number', same === 1, `got ${same}`)
  await ins.getByRole('button', { name: 'Inscription suivante' }).click()

  // two phones registering at the same moment
  const ins2 = await phone('^Inscription', { label: 'Accueil 2' })
  await ins.fill('#i-name', 'Ahmed Tazi')
  await ins.fill('#i-age', '52')
  await ins2.fill('#i-name', 'Khadija Amrani')
  await ins2.fill('#i-age', '38')
  await Promise.all([ins.getByRole('button', { name: 'Inscrire' }).click(), ins2.getByRole('button', { name: 'Inscrire' }).click()])
  const [a, b] = await Promise.all([bigNumber(ins), bigNumber(ins2)])
  check('simultaneous registrations get different numbers', a !== b && [a, b].sort().join() === '3,4', `${a} / ${b}`)
  await ins.getByRole('button', { name: 'Inscription suivante' }).click()
  await register(ins, 'Youssef Alaoui', 8, 'M')
  check('fifth patient', (await bigNumber(ins)) === 5)
  await ins.getByRole('button', { name: 'Inscription suivante' }).click()
  await register(ins, 'Nadia Berrada', 60, 'F')
  check('sixth patient', (await bigNumber(ins)) === 6)

  // ── Zone A: two doctors call at the same time
  const za1 = await phone('Zone A', { label: 'Dr A' })
  const za2 = await phone('Zone A', { label: 'Dr B' })
  await za1.waitForSelector('text=/Appeler le suivant/')
  await Promise.all([za1.getByRole('button', { name: /Appeler le suivant/ }).click(), za2.getByRole('button', { name: /Appeler le suivant/ }).click()])
  const head = async (p) => Number(await p.locator('span.bg-navy-700.font-heading').first().textContent({ timeout: 10000 }))
  const [c1, c2] = await Promise.all([head(za1), head(za2)])
  check('two Zone A phones never get the same patient', c1 !== c2 && [c1, c2].sort().join() === '1,2', `${c1} / ${c2}`)
  const zp1 = c1 === 1 ? za1 : za2
  const zp2 = c1 === 1 ? za2 : za1

  async function zoneA(p, specs, tension = '12', tension2 = '8') {
    await p.getByLabel('Première valeur').fill(tension)
    await p.getByLabel('Deuxième valeur').fill(tension2)
    await p.fill('#za-complaint', 'Douleurs')
    if (specs === 'none') await p.getByRole('button', { name: /Aucun spécialiste/ }).click()
    else for (const s of specs) await p.getByRole('button', { name: new RegExp('^' + s) }).click()
    await p.getByRole('button', { name: 'Enregistrer et orienter' }).click()
    await p.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 })
    return (await p.locator('[role=status]').last().textContent()) ?? ''
  }
  // patient 1: dentist + optics (optics always last) → dentist
  let d = await zoneA(zp1, ['Dentisterie', 'Optique'])
  check('patient 1 goes to Dentisterie before Optique (always last)', /Salle 1/.test(d) && /Dentisterie/.test(d), d)
  // patient 2: dentist + pediatrics → pediatrics (dentist queue already has 1)
  d = await zoneA(zp2, ['Dentisterie', 'Pédiatrie'])
  check('patient 2 goes to the shortest queue (Pédiatrie)', /Pédiatrie/.test(d), d)
  // patient 3: no specialist → exit
  await zp1.getByRole('button', { name: /Patient suivant/ }).click()
  check('next call gives patient 3', (await head(zp1)) === 3)
  d = await zoneA(zp1, 'none')
  check('no specialist → Sortie', /Sortie/.test(d), d)

  // Wi-Fi cut during Zone A: draft survives a closed tab, save fails cleanly then works
  await zp1.getByRole('button', { name: /Patient suivant/ }).click()
  const p4 = await head(zp1)
  await zp1.getByLabel('Première valeur').fill('14')
  await zp1.getByLabel('Deuxième valeur').fill('9')
  await zp1.fill('#za-complaint', 'Toux depuis 2 semaines')
  await zp1.getByRole('button', { name: /^Cardiologie/ }).click()
  const zctx = zp1.context()
  await zp1.close()
  const zp1b = await zctx.newPage()
  await zp1b.goto('/poste')
  await zp1b.waitForSelector('#za-complaint', { timeout: 10000 })
  await zp1b.waitForTimeout(500)
  check('Zone A draft restored after closing the tab', (await zp1b.inputValue('#za-complaint')) === 'Toux depuis 2 semaines' && (await head(zp1b)) === p4)
  await zctx.setOffline(true)
  await zp1b.getByRole('button', { name: 'Enregistrer et orienter' }).click()
  await zp1b.waitForSelector('text=/Pas de connexion/', { timeout: 10000 })
  check('offline save shows the "no connection" message', true)
  await zctx.setOffline(false)
  await zp1b.getByRole('button', { name: 'Enregistrer et orienter' }).click()
  d = (await zp1b.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 }), (await zp1b.locator('[role=status]').last().textContent()) ?? '')
  check('save works once the Wi-Fi is back', /Cardiologie/.test(d), d)

  // patients 5 & 6 via Zone A
  await zp2.getByRole('button', { name: /Patient suivant/ }).click()
  await head(zp2)
  d = await zoneA(zp2, ['Pédiatrie'])
  await zp2.getByRole('button', { name: /Patient suivant/ }).click()
  await head(zp2)
  d = await zoneA(zp2, ['Dermatologie'])

  // ── Dentisterie: two phones, one patient waiting
  const den1 = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1', label: 'Dr Dent 1' })
  const den2 = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1', label: 'Dr Dent 2' })
  await den1.waitForSelector('text=/Appeler le suivant/')
  await den1.getByRole('button', { name: /Appeler le suivant/ }).click()
  check('dentist calls patient 1', (await head(den1)) === 1)
  await den2.waitForTimeout(3500)
  check('second dentist phone sees nobody waiting', await den2.getByRole('button', { name: 'Personne en attente' }).isDisabled())
  check('dentist sees Zone A readings', await den1.getByText('12/8').first().isVisible())
  await den1.getByRole('button', { name: 'Extraction' }).click()
  await den1.fill('#sp-dents', '36')
  await den1.getByRole('button', { name: /Terminé/ }).click()
  await den1.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 })
  d = (await den1.locator('[role=status]').last().textContent()) ?? ''
  check('after the dentist, patient 1 goes to Optique', /Optique/.test(d), d)

  // ── Pédiatrie: absent then finish
  const ped = await phone('^Spécialité', { specialty: 'Pédiatrie · Salle 2' })
  await ped.waitForSelector('text=/Appeler le suivant · n° 2/', { timeout: 10000 })
  await ped.getByRole('button', { name: /Appeler le suivant/ }).click()
  check('pediatrics calls patient 2', (await head(ped)) === 2)
  await ped.getByRole('button', { name: /Absent/ }).click()
  await ped.waitForSelector('text=/Appeler le suivant · n° 5/', { timeout: 10000 })
  check('absent patient goes to the end of the queue (n°5 now first)', true)
  await ped.getByRole('button', { name: /Appeler le suivant/ }).click()
  check('next is patient 5', (await head(ped)) === 5)
  await ped.fill('#sp-note', 'RAS')
  await ped.getByRole('button', { name: /Terminé/ }).click()
  await ped.waitForSelector('text=Envoyer le patient vers')
  d = (await ped.locator('[role=status]').last().textContent()) ?? ''
  check('patient 5 (pediatrics only) → Sortie', /Sortie/.test(d), d)
  await ped.getByRole('button', { name: /Patient suivant/ }).click()
  check('then patient 2 again', (await head(ped)) === 2)
  await ped.getByRole('button', { name: /Terminé/ }).click()
  await ped.waitForSelector('text=Envoyer le patient vers')
  d = (await ped.locator('[role=status]').last().textContent()) ?? ''
  check('patient 2 → Dentisterie (still to do)', /Dentisterie/.test(d), d)

  // ── Optique: sees Zone A + earlier notes
  const opt = await phone('^Spécialité', { specialty: 'Optique / Ophtalmologie · Salle 7' })
  await opt.waitForSelector('text=/Appeler le suivant · n° 1/', { timeout: 10000 })
  await opt.getByRole('button', { name: /Appeler le suivant/ }).click()
  await head(opt)
  check(
    'optician sees the dentist note (Extraction, dent 36)',
    (await opt.getByText('Déjà vu').isVisible()) &&
      (await opt
        .getByText(/Extraction/)
        .first()
        .isVisible()) &&
      (await opt.getByText(/36/).first().isVisible()),
  )
  await opt.fill('#op-aod', '6/10')
  await opt.getByLabel('Lunettes remises').check()
  await opt.getByRole('button', { name: /Terminé/ }).click()
  await opt.waitForSelector('text=Envoyer le patient vers')
  d = (await opt.locator('[role=status]').last().textContent()) ?? ''
  check('patient 1 done → Sortie', /Sortie/.test(d), d)

  // ── Cardiologie: patient who was not sent here (n°6, dermatology) is added on the spot
  const car = await phone('^Spécialité', { specialty: 'Cardiologie · Salle 4' })
  await car.fill('input[placeholder="N°, nom ou CIN"]', '6')
  await car.getByRole('button', { name: 'Chercher' }).click()
  await car.waitForSelector('text=/n’a pas été orienté/', { timeout: 10000 })
  await car.getByRole('button', { name: 'Ajouter et recevoir' }).click()
  check('unreferred patient can be added and received', (await head(car)) === 6)
  await car.getByRole('button', { name: /Terminé/ }).click()
  await car.waitForSelector('text=Envoyer le patient vers')
  d = (await car.locator('[role=status]').last().textContent()) ?? ''
  check('patient 6 then goes to Dermatologie', /Dermatologie/.test(d), d)

  // ── Orientation
  const ori = await phone('^Orientation')
  await ori.fill('input[placeholder="N°, nom ou CIN"]', '2')
  await ori.getByRole('button', { name: 'Chercher' }).click()
  await ori.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 })
  d = (await ori.locator('[role=status]').last().textContent()) ?? ''
  check('orientation: n°2 → Dentisterie', /Dentisterie/.test(d), d)
  await ori.fill('input[placeholder="N°, nom ou CIN"]', 'idrissi')
  await ori.getByRole('button', { name: 'Chercher' }).click()
  await ori.getByRole('button', { name: /Fatima Zahra/ }).click()
  await ori.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 })
  d = (await ori.locator('[role=status]').last().textContent()) ?? ''
  check('orientation by name: Idrissi → Sortie', /Sortie/.test(d), d)

  // leave early
  await zp2
    .getByRole('button', { name: /Patient suivant/ })
    .click()
    .catch(() => {})
  await ped.screenshot({ path: path.join(HERE, 'p2-pediatrie.png'), fullPage: true })
  await den1.screenshot({ path: path.join(HERE, 'p2-dentiste.png'), fullPage: true })
  await opt.screenshot({ path: path.join(HERE, 'p2-optique.png'), fullPage: true })
  await ori.screenshot({ path: path.join(HERE, 'p2-orientation.png'), fullPage: true })

  check('no external requests', external.size === 0, [...external].join(' '))
} catch (e) {
  console.log('ERROR', e.message)
  let i = 0
  for (const c of browser.contexts()) for (const pg of c.pages()) await pg.screenshot({ path: path.join(HERE, `fail-${i++}.png`), fullPage: true }).catch(() => {})
  check('script ran to the end', false, e.message.split('\n')[0])
} finally {
  await browser.close()
  server.kill()
  const fails = results.filter((r) => r[0] === 'FAIL').length
  console.log(`\n${results.length - fails}/${results.length} passed`)
  process.exitCode = fails ? 1 : 0
}
