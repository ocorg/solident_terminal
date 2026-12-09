// P3 end-to-end check: eligibility list typed from 5 phones + Sortie (basket once only).
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(new URL('../../../tools/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')

const HERE = path.join(os.tmpdir(), 'caravane-tests', 'liste-sortie') // test database, screenshots, PDFs
const BUNDLE = fileURLToPath(new URL('../dist/Caravane-Solident', import.meta.url))
const DATA = path.join(HERE, 'data')
const dayISO = (offset = 0) => new Date(Date.now() + offset * 86400_000).toLocaleDateString('sv-SE') // YYYY-MM-DD, laptop time
// The laptop's own browser: opened with the secret key the launcher uses (data/ordinateur.key).
const laptopUrl = () => `/ordinateur?cle=${readFileSync(path.join(DATA, 'ordinateur.key'), 'utf8').trim()}`
const PORT = 8091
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
server.stderr.on('data', (d) => !/Experimental|trace-warnings/.test(String(d)) && process.stderr.write('[server] ' + d))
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
async function phone(station, opts = {}) {
  const c = await ctx(`http://${ip}:${PORT}`)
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
const total = async (p) => Number((await p.locator('p.tabular-nums').first().textContent()).replace(/\D.*$/s, ''))
const waitTotal = async (p, n) => {
  for (let i = 0; i < 20; i++) {
    if ((await total(p)) === n) return true
    await p.waitForTimeout(500)
  }
  return false
}

try {
  const lap = await (await ctx(`http://localhost:${PORT}`, false)).newPage()
  await lap.goto(laptopUrl())
  await lap.fill('#s-place', 'Douar Test, Ksar El Kébir')
  await lap.fill('#s-date', dayISO())
  await lap.fill('#s-day', '1234')
  await lap.fill('#s-coord', '987654')
  await lap.click('button:has-text("Créer la caravane")')
  await lap.waitForSelector('#s-place', { state: 'detached', timeout: 15000 })
  check('setup done', true)

  // ── 5 phones typing the list at the same time (page = phone number)
  const FIRST = ['Amina', 'Brahim', 'Charaf', 'Driss', 'Hamza', 'Karim']
  const LAST = ['Tazi', 'Fassi', 'Kettani', 'Lahlou', 'Sqalli']
  const typers = await Promise.all([1, 2, 3, 4, 5].map((i) => phone('Saisie liste', { label: `Saisie ${i}` })))
  async function add(p, name, cin = '') {
    await p.fill('#l-name', name)
    await p.fill('#l-cin', cin)
    await p.getByRole('button', { name: 'Ajouter à la liste' }).click()
  }
  await Promise.all(
    typers.map(async (p, i) => {
      await p.fill('#l-page', String(i + 1))
      await p.fill('#l-line', '1')
      for (const f of FIRST) {
        await add(p, `${f} ${LAST[i]}`)
        await p.waitForFunction(() => document.querySelector('#l-name')?.value === '', null, { timeout: 10000 })
      }
    }),
  )
  check('5 phones × 6 lines typed at once → 30 lines', await waitTotal(typers[0], 30), String(await total(typers[0])))
  check('line number advances by itself', (await typers[2].inputValue('#l-line')) === '7' && (await typers[2].inputValue('#l-page')) === '3')

  const t = typers[0]
  await add(t, 'Fatima Zahra El Idrissi', 'AB123456')
  await t.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  await add(t, 'Mohammed Ben Ali', '')
  await t.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  await add(t, 'Khadija Amrani', 'C998877')
  await t.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  await add(t, 'Youssef Alaoui', '')
  await t.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  check('34 lines', await waitTotal(t, 34))

  // duplicates
  const t2 = typers[1]
  await add(t2, 'Fatma Zahra Idrisi', '')
  await t2.waitForSelector('text=Déjà dans la liste ?', { timeout: 10000 })
  check('close spelling of a name already typed is flagged', true)
  await t2.getByRole('button', { name: /doublon/ }).click()
  check('"doublon" adds nothing', await waitTotal(t2, 34))
  await add(t2, 'Autre Nom Complet', 'ab 123 456')
  await t2.waitForSelector('text=Même CIN', { timeout: 10000 })
  check('same CIN (typed differently) is flagged', true)
  await t2.getByRole('button', { name: 'Corriger la saisie' }).click()
  await t2.fill('#l-cin', '')
  await t2.getByRole('button', { name: 'Ajouter à la liste' }).click()
  await t2.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  check('corrected entry added', await waitTotal(t2, 35))

  // Wi-Fi cut while typing
  await t2.context().setOffline(true)
  await t2.fill('#l-name', 'Nawal Chraibi')
  await t2.getByRole('button', { name: 'Ajouter à la liste' }).click()
  await t2.waitForSelector('text=/Pas de connexion/', { timeout: 10000 })
  await t2.context().setOffline(false)
  check('offline: the typed name is still there', (await t2.inputValue('#l-name')) === 'Nawal Chraibi')
  await t2.getByRole('button', { name: 'Ajouter à la liste' }).click()
  await t2.waitForFunction(() => document.querySelector('#l-name')?.value === '')
  check('added once the Wi-Fi is back', await waitTotal(t2, 36))

  // delete a wrong line
  await t2.getByRole('button', { name: 'Supprimer…' }).first().click()
  await t2.getByRole('button', { name: 'Supprimer', exact: true }).click()
  check('a wrong line can be deleted', await waitTotal(t2, 35))

  // CSV import (Excel, Windows-1252, ";")
  const rows = ['Nom;CIN;Page;Ligne', 'Hélène Bouchra Zerouali;;9;1', 'Mustapha Ouazzani;D111222;9;2', 'Khadija Amrani;C998877;9;3', 'Soukaina Berrada;;9;4', 'Fatima Zahra El Idrissi;AB123456;9;5']
  writeFileSync(path.join(HERE, 'liste.csv'), Buffer.from(rows.join('\r\n'), 'latin1'))
  await t2.getByRole('button', { name: /Importer un fichier CSV/ }).click()
  await t2.setInputFiles('input[type=file]', path.join(HERE, 'liste.csv'))
  await t2.waitForSelector('text=/5.*lignes lues/')
  check('CSV with accents (Windows-1252) read correctly', await t2.getByText('Hélène Bouchra Zerouali').isVisible())
  await t2.getByRole('button', { name: 'Importer 5 lignes' }).click()
  await t2.waitForSelector('text=/3 ajoutées, 2 déjà dans la liste/', { timeout: 10000 })
  check('CSV import skips the 2 already in the list', await waitTotal(t2, 38))

  // ── Patients
  const ins = await phone('^Inscription')
  async function register(name, age, cin = '') {
    await ins.fill('#i-name', name)
    await ins.fill('#i-age', String(age))
    await ins.fill('#i-cin', cin).catch(() => {})
    await ins.getByRole('button', { name: 'Inscrire' }).click()
    const dup = ins.getByRole('button', { name: /Personne différente/ })
    const big = ins.locator('p.tabular-nums').first()
    await Promise.race([dup.waitFor({ timeout: 10000 }), big.waitFor({ timeout: 10000 })])
    if (await dup.isVisible()) await dup.click()
    const n = Number(await big.textContent({ timeout: 10000 }))
    await ins.getByRole('button', { name: 'Inscription suivante' }).click()
    return n
  }
  const pFatima = await register('Fatima Zahra El Idrissi', 45, 'AB123456')
  const pFatma = await register('Fatma Zahra Idrisi', 30)
  const pMoh = await register('Mohamed Benali', 50)
  const pX = await register('Zakaria Inconnu Quelquepart', 40)

  const za = await phone('Zone A')
  async function zoneA(specs) {
    await za
      .getByRole('button', { name: /Appeler le suivant|Patient suivant/ })
      .first()
      .click()
    await za.waitForSelector('#za-complaint')
    if (specs === 'none') await za.getByRole('button', { name: /Aucun spécialiste/ }).click()
    else for (const s of specs) await za.getByRole('button', { name: new RegExp('^' + s) }).click()
    await za.getByRole('button', { name: 'Enregistrer et orienter' }).click()
    await za.waitForSelector('text=Envoyer le patient vers')
  }
  await za.waitForSelector('text=/Appeler le suivant/')
  await zoneA('none')
  await zoneA('none')
  await zoneA(['Dentisterie'])
  await zoneA('none')

  // ── Sortie
  const so = await phone('^Sortie', { label: 'Sortie 1' })
  const so2 = await phone('^Sortie', { label: 'Sortie 2' })
  async function lookup(p, n) {
    await p.fill('input[placeholder="N°, nom ou CIN"]', String(n))
    await p.getByRole('button', { name: 'Chercher' }).first().click()
    await p.waitForSelector('text=/Parcours|A quitté/', { timeout: 10000 })
  }
  await lookup(so, pFatima)
  check('exit: route finished', await so.getByText('Parcours terminé').isVisible())
  check('exit: same CIN proposed first', (await so.locator('li').first().textContent()).includes('CIN identique'))
  await so.getByRole('button', { name: 'C’est cette personne' }).first().click()
  await so.getByRole('button', { name: 'Bon remis' }).click()
  await so.waitForSelector('text=Personne suivante', { timeout: 10000 })
  check('basket given', await so.getByText('Bon remis').first().isVisible())

  await lookup(so2, pFatima)
  check('second phone: "Bon déjà remis" for the same patient', await so2.getByText('Bon déjà remis').first().isVisible())
  await so2.getByRole('button', { name: 'Retour' }).click()

  await so.getByRole('button', { name: 'Personne suivante' }).click()
  await lookup(so, pFatma)
  const fatmaCard = so.locator('li', { hasText: 'Fatima Zahra El Idrissi' })
  check('similar name already served: shown as already given, no button', (await fatmaCard.getByText(/Bon déjà remis/).isVisible()) && (await fatmaCard.getByRole('button').count()) === 0)
  await so.getByRole('button', { name: 'Retour' }).click()

  await lookup(so, pMoh)
  check('incomplete route is shown with what remains', await so.getByText(/Reste : Dentisterie/).isVisible())
  await so.getByRole('button', { name: 'C’est cette personne' }).first().click()
  check('reason asked when leaving early', await so.locator('select').isVisible())
  await so.getByRole('button', { name: 'Bon remis' }).click()
  await so.waitForSelector('text=Personne suivante')
  const den = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1' })
  await den.waitForSelector('text=/Personne en attente|Appeler le suivant/')
  check('his dentist queue is freed', await den.getByRole('button', { name: 'Personne en attente' }).isVisible())

  await so.getByRole('button', { name: 'Personne suivante' }).click()
  await lookup(so, pX)
  check('not on the list → clear message', await so.getByText('Pas dans la liste d’éligibilité').isVisible())
  await so.getByRole('button', { name: 'Retour' }).click()

  // panier seul + two phones on the same line at the same time
  for (const p of [so, so2]) {
    await p.getByRole('tab', { name: 'Panier seul' }).click()
    await p.fill('input[placeholder="Nom ou CIN"]', 'youssef alaoui')
    await p.getByRole('button', { name: 'Chercher' }).click()
    await p.getByRole('button', { name: 'C’est cette personne' }).first().click()
  }
  await Promise.all([so.getByRole('button', { name: 'Bon remis' }).click(), so2.getByRole('button', { name: 'Bon remis' }).click()])
  await so.waitForTimeout(1500)
  const okCount = (await so.getByText('Personne suivante').count()) + (await so2.getByText('Personne suivante').count())
  const errCount = (await so.getByText(/Bon déjà remis/).count()) + (await so2.getByText(/Bon déjà remis/).count())
  check('two phones, same basket, same moment → exactly one "Bon remis"', okCount === 1 && errCount >= 1, `ok=${okCount} err=${errCount}`)

  await so.screenshot({ path: path.join(HERE, 'p3-sortie.png'), fullPage: true })
  const winner = (await so.getByText('Personne suivante').count()) ? so : so2
  await winner.getByRole('button', { name: 'Personne suivante' }).click()
  await winner.getByRole('tab', { name: 'Panier seul' }).click()
  await winner.fill('input[placeholder="Nom ou CIN"]', 'C998877')
  await winner.getByRole('button', { name: 'Chercher' }).click()
  await winner.getByRole('button', { name: 'C’est cette personne' }).first().click()
  await winner.getByRole('button', { name: 'Bon remis' }).click()
  await winner.waitForSelector('text=Panier seul')
  check('basket-only by CIN', true)
  await winner.getByRole('button', { name: 'Personne suivante' }).click()
  check('counter: 4 baskets given out of 38', await waitTotal(winner, 4), (await winner.locator('p.tabular-nums').first().textContent()) ?? '')

  await typers[0].screenshot({ path: path.join(HERE, 'p3-saisie.png'), fullPage: true })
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
