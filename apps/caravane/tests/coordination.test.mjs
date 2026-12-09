// P4 end-to-end check: Coordination board, basket undo, anonymous export, wipe, auto-wipe.
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const require = createRequire(new URL('../../../tools/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')

const HERE = path.join(os.tmpdir(), 'caravane-tests', 'coordination') // test database, screenshots, PDFs
const BUNDLE = fileURLToPath(new URL('../dist/Caravane-Solident', import.meta.url))
const DATA = path.join(HERE, 'data')
const dayISO = (offset = 0) => new Date(Date.now() + offset * 86400_000).toLocaleDateString('sv-SE') // YYYY-MM-DD, laptop time
// The laptop's own browser: opened with the secret key the launcher uses (data/ordinateur.key).
const laptopUrl = () => `/ordinateur?cle=${readFileSync(path.join(DATA, 'ordinateur.key'), 'utf8').trim()}`
const PORT = 8092
rmSync(DATA, { recursive: true, force: true })
mkdirSync(DATA, { recursive: true })
const ip = Object.values(os.networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address
const server = spawn(path.join(BUNDLE, 'node/node.exe'), ['server.js'], {
  cwd: path.join(BUNDLE, 'app/apps/caravane'),
  env: { ...process.env, PORT: String(PORT), HOSTNAME: '0.0.0.0', CARAVANE_DATA_DIR: DATA, NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let serverLog = ''
server.stdout.on('data', (d) => (serverLog += d))
server.stderr.on('data', (d) => !/Experimental|trace-warnings/.test(String(d)) && process.stderr.write('[server] ' + d))
await new Promise((r) => setTimeout(r, 2500))
const sql = (q, ...p) => {
  const d = new DatabaseSync(path.join(DATA, 'caravane.db'))
  try {
    return /^\s*select/i.test(q) ? d.prepare(q).all(...p) : d.prepare(q).run(...p)
  } finally {
    d.close()
  }
}

const results = []
const check = (name, okv, extra = '') => {
  results.push([okv ? 'PASS' : 'FAIL', name, extra])
  console.log(okv ? 'PASS' : 'FAIL', name, extra)
}
const external = new Set()
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', headless: true })
async function ctx(base, mobile = true) {
  const c = await browser.newContext({ baseURL: base, viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }, isMobile: mobile, hasTouch: mobile })
  c.on('request', (r) => {
    const h = new URL(r.url()).hostname
    if (!['localhost', '127.0.0.1', ip].includes(h) && !r.url().startsWith('data:')) external.add(r.url())
  })
  return c
}
const PHONE = `http://${ip}:${PORT}`
async function phone(station, opts = {}) {
  const c = await ctx(PHONE, !opts.desktop)
  const p = await c.newPage()
  await p.goto('/connexion')
  for (const d of '1234') await p.getByRole('button', { name: d, exact: true }).click()
  await p.getByRole('button', { name: 'Valider' }).click()
  await p.waitForURL('**/station')
  if (opts.coord) {
    await p.getByRole('button', { name: new RegExp(station) }).click()
    for (const d of '987654') await p.getByRole('button', { name: d, exact: true }).click()
    await p.getByRole('button', { name: 'Vérifier' }).click()
    await p.waitForSelector('text=Accès coordination activé')
  }
  await p.getByRole('button', { name: new RegExp(station) }).click()
  if (opts.specialty) await p.selectOption('#sp', { label: opts.specialty })
  if (opts.label) await p.fill('#lbl', opts.label).catch(() => {})
  await p.getByRole('button', { name: 'Commencer' }).click()
  await p.waitForURL(opts.coord ? '**/coordination' : '**/poste')
  return p
}
async function setup(lap, date = dayISO()) {
  await lap.goto(laptopUrl())
  await lap.fill('#s-place', 'Douar Test, Ksar El Kébir')
  await lap.fill('#s-date', date)
  await lap.fill('#s-day', '1234')
  await lap.fill('#s-coord', '987654')
  await lap.click('button:has-text("Créer la caravane")')
}

const NAMES = ['Amina Tazi', 'Brahim Fassi', 'Charaf Kettani', 'Driss Lahlou', 'Hamza Sqalli', 'Karim Bennis', 'Laila Chraibi', 'Nabil Ouazzani', 'Rachid Berrada', 'Salma Zniber']
const CINS = ['AA111', 'BB222', 'CC333', '', '', '', '', '', '', 'JJ999']

try {
  const lap = await (await ctx(`http://localhost:${PORT}`, false)).newPage()
  // a date already past its auto-wipe is refused
  await setup(lap, dayISO(-8))
  await lap.waitForSelector('text=/Cette date est passée/', { timeout: 10000 })
  check('setup refuses a date that would be wiped at once', true)
  await lap.fill('#s-date', dayISO())
  await lap.click('button:has-text("Créer la caravane")')
  await lap.waitForSelector('#s-place', { state: 'detached', timeout: 15000 })
  check('setup done', true)

  // 10 registrations at the same moment from 10 phones
  const regs = await Promise.all(NAMES.map(() => phone('^Inscription')))
  for (let i = 0; i < 10; i++) {
    await regs[i].fill('#i-name', NAMES[i])
    await regs[i].fill('#i-age', String(20 + i * 6))
    if (CINS[i]) await regs[i].fill('#i-cin', CINS[i])
  }
  await Promise.all(regs.map((p) => p.getByRole('button', { name: 'Inscrire' }).click()))
  const nums = await Promise.all(regs.map(async (p) => Number(await p.locator('p.tabular-nums').first().textContent({ timeout: 15000 }))))
  check('10 simultaneous registrations → numbers 1 to 10, no gap, no double', [...nums].sort((a, b) => a - b).join() === '1,2,3,4,5,6,7,8,9,10', nums.join(','))
  // keep a draft on one registration phone (must be purged by the wipe)
  const draftPhone = regs[0]
  await draftPhone.getByRole('button', { name: 'Inscription suivante' }).click()
  await draftPhone.fill('#i-name', 'Brouillon Pas Envoye')
  for (const p of regs.slice(1)) await p.context().close()

  // Zone A: send 7 patients to Dentisterie (bottleneck), 2 to the exit
  const za = await phone('Zone A')
  await za.waitForSelector('text=/Appeler le suivant/')
  for (let i = 0; i < 9; i++) {
    await za
      .getByRole('button', { name: /Appeler le suivant|Patient suivant/ })
      .first()
      .click()
    await za.waitForSelector('#za-complaint')
    const n = Number(await za.locator('span.bg-navy-700.font-heading').first().textContent())
    if (n <= 7) await za.getByRole('button', { name: /^Dentisterie/ }).click()
    else await za.getByRole('button', { name: /Aucun spécialiste/ }).click()
    await za.getByRole('button', { name: 'Enregistrer et orienter' }).click()
    await za.waitForSelector('text=Envoyer le patient vers')
  }

  // dentist: patient 1 done, patient 2 absent
  const den = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1' })
  await den.waitForSelector('text=/Appeler le suivant · n° 1/')
  await den.getByRole('button', { name: /Appeler le suivant/ }).click()
  await den.getByRole('button', { name: 'Extraction' }).click()
  await den.getByRole('button', { name: /Terminé/ }).click()
  await den.waitForSelector('text=Envoyer le patient vers')
  await den.getByRole('button', { name: /Patient suivant/ }).click()
  await den.waitForSelector('#sp-note')
  await den.getByRole('button', { name: /Absent/ }).click()
  await den.waitForSelector('text=/remis en fin de file/')

  // list + baskets: patient n°8 eligible by CIN
  const li = await phone('Saisie liste')
  for (const [n, c] of [
    ['Hamza Sqalli', ''],
    ['Laila Chraibi', ''],
    ['Brahim Fassi', 'BB222'],
  ]) {
    await li.fill('#l-name', n)
    await li.fill('#l-cin', c)
    await li.getByRole('button', { name: 'Ajouter à la liste' }).click()
    await li.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  }
  const so = await phone('^Sortie')
  // whoever got n°8 and n°9 went straight to the exit; give n°8 a basket on a deliberately wrong line
  await so.fill('input[placeholder="N°, nom ou CIN"]', '8')
  await so.getByRole('button', { name: 'Chercher' }).first().click()
  await so.waitForSelector('text=Parcours terminé')
  await so.fill('input[placeholder="Nom ou CIN"]', 'Laila Chraibi')
  await so.getByRole('button', { name: 'Chercher' }).last().click()
  await so.locator('li', { hasText: 'Laila Chraibi' }).getByRole('button', { name: 'C’est cette personne' }).click()
  await so.getByRole('button', { name: 'Bon remis' }).click()
  await so.waitForSelector('text=Personne suivante')
  await so.getByRole('button', { name: 'Personne suivante' }).click()

  // ── Coordination (coordinator PIN), desktop size
  const co = await phone('^Coordination', { coord: true, desktop: true })
  await co.waitForSelector('text=Files d’attente', { timeout: 15000 })
  const tile = async (label) => Number(await co.locator('div.card', { hasText: label }).first().locator('p.font-heading').textContent())
  check('tiles: 10 registered', (await tile('Inscrits')) === 10)
  check('tiles: 1 still waiting for Zone A', (await tile('Attente Zone A')) === 1)
  check('tiles: 1 basket given', (await tile('Bons remis')) === 1)
  const denRow = co.locator('tr', { hasText: 'Dentisterie' })
  check('Dentisterie flagged as bottleneck (6 waiting)', (await denRow.getByText('Goulot').isVisible()) && (await denRow.locator('td').nth(1).textContent()) === '6', await denRow.textContent())
  check('absent patient listed', await co.locator('section', { hasText: 'Absents à l’appel' }).getByText('Dentisterie').isVisible())
  check('phones per room shown', (await denRow.locator('td').last().textContent()) === '1')

  // stuck: patient waiting for Zone A since 70 min
  const waitingNo = sql("SELECT number FROM patient WHERE status = 'attente_a'")[0].number
  sql("UPDATE patient SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ','now','-70 minutes') WHERE status = 'attente_a'")
  await co.reload()
  await co.waitForSelector('text=Files d’attente')
  const stuck = co.locator('section', { hasText: 'Attendent depuis longtemps' })
  check(
    'patient waiting 70 min appears in "Attendent depuis longtemps"',
    (await stuck.getByText('Attente Zone A').isVisible()) && (await stuck.textContent()).includes(String(waitingNo)),
    await stuck.textContent(),
  )
  check('Zone A becomes a bottleneck (oldest ≥ 40 min)', await co.locator('tr', { hasText: 'Zone A' }).getByText('Goulot').isVisible())

  // live update without reload
  const before = await tile('Bons remis')
  await so.getByRole('tab', { name: 'Panier seul' }).click()
  await so.fill('input[placeholder="Nom ou CIN"]', 'BB222')
  await so.getByRole('button', { name: 'Chercher' }).click()
  await so.getByRole('button', { name: 'C’est cette personne' }).first().click()
  await so.getByRole('button', { name: 'Bon remis' }).click()
  await so.waitForSelector('text=Personne suivante')
  await co.waitForTimeout(4000)
  check('board updates by itself (polling)', (await tile('Bons remis')) === before + 1, `${before} → ${await tile('Bons remis')}`)

  // basket undo
  await co.fill('input[placeholder="N°, nom ou CIN"]', '8')
  await co.getByRole('button', { name: 'Chercher' }).click()
  await co.waitForSelector('text=/Bon remis à/')
  await co.getByRole('button', { name: 'Annuler ce bon (erreur)…' }).click()
  await co.getByRole('button', { name: 'Annuler le bon' }).click()
  await co.waitForSelector('text=Pas de bon remis.')
  check('coordinator cancels a basket given by mistake', sql("SELECT basket_given FROM eligibility WHERE full_name = 'Laila Chraibi'")[0].basket_given === 0)

  // export
  const res = await co.request.get('/api/export')
  const csv = await res.text()
  check('export downloads a CSV', res.status() === 200 && /attachment/.test(res.headers()['content-disposition'] ?? ''))
  check('export has the totals (Inscrits;10, Extraction;1)', csv.includes('Patients;Inscrits;10') && /Acte : Extraction;1/.test(csv), csv.split('\r\n').slice(0, 6).join(' | '))
  const leaks = [...NAMES.flatMap((n) => n.split(' ')), ...CINS.filter(Boolean)].filter((w) => csv.toLowerCase().includes(w.toLowerCase()))
  check('export contains no name and no CIN', leaks.length === 0, leaks.join(','))
  const anon = await so.request.get('/api/export')
  check('export refused without the coordinator PIN', anon.status() === 403)
  const rp = await co.context().newPage()
  await rp.goto('/coordination/resume')
  check('printable summary page', (await rp.getByText('totaux anonymes').first().isVisible()) && (await rp.getByText('Inscrits').first().isVisible()))
  const page = await rp.content()
  check('printable page contains no name', !NAMES.some((n) => page.includes(n)))
  await rp.screenshot({ path: path.join(HERE, 'p4-resume.png'), fullPage: true })
  await co.screenshot({ path: path.join(HERE, 'p4-coordination.png'), fullPage: true })

  // a phone without the coordinator PIN cannot open /coordination
  await so.goto('/coordination')
  check('/coordination refused without the coordinator PIN', /\/station/.test(so.url()))

  // ── wipe
  await co.fill('#wipe', 'effacer')
  await co.getByRole('button', { name: 'Effacer les données' }).click()
  await co.waitForURL((u) => /connexion|accueil/.test(String(u)), { timeout: 15000 })
  const counts = ['patient', 'eligibility', 'referral', 'session', 'caravan', 'area_a_visit', 'specialist_note'].map((t) => sql(`SELECT COUNT(*) n FROM ${t}`)[0].n)
  check(
    'wipe leaves an empty database',
    counts.every((n) => n === 0),
    counts.join(','),
  )
  await draftPhone.waitForTimeout(4500)
  const drafts = await draftPhone.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('caravane:draft:')))
  check('phones erase their saved drafts after the wipe', drafts.length === 0, drafts.join(','))
  await lap.goto('/accueil')
  check('laptop is back to the setup screen', await lap.locator('#s-place').isVisible())

  // ── auto-wipe: new caravan, wipe date moved to the past, next use erases everything
  await setup(lap)
  await lap.waitForSelector('#s-place', { state: 'detached', timeout: 15000 })
  sql("INSERT INTO patient (number, full_name, name_norm, name_key) VALUES (1, 'Test Auto', 'auto test', 'tst')")
  sql("UPDATE caravan SET auto_wipe_at = strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minutes')")
  await lap.waitForTimeout(16000)
  await lap.goto('/accueil')
  const left = sql('SELECT COUNT(*) n FROM patient')[0].n + sql('SELECT COUNT(*) n FROM caravan')[0].n
  check('auto-wipe erases everything once the date has passed', left === 0 && (await lap.locator('#s-place').isVisible()), `rows left: ${left}`)
  check('auto-wipe is logged on the laptop', /Effacement automatique/.test(serverLog))

  check('no external requests', external.size === 0, [...external].join(' '))
} catch (e) {
  console.log('ERROR', e.message)
  check('script ran to the end', false, e.message.split('\n')[0])
  let i = 0
  for (const c of browser.contexts()) for (const pg of c.pages()) await pg.screenshot({ path: path.join(HERE, `fail-${i++}.png`), fullPage: true }).catch(() => {})
} finally {
  await browser.close()
  server.kill()
  const fails = results.filter((r) => r[0] === 'FAIL').length
  console.log(`\n${results.length - fails}/${results.length} passed`)
  process.exitCode = fails ? 1 : 0
}
