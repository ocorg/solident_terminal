// Checks from the December 2026 audit: name "Caravane Solident", laptop key (forged Host refused),
// Arabic names, Zone A absent, taking over a patient from a dead phone, settings reaching the phones,
// rooms switched off, connected phones, per-phone PIN lock, closing and reopening the caravan.
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import http from 'node:http'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const require = createRequire(new URL('../../../tools/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')

const HERE = path.join(os.tmpdir(), 'caravane-tests', 'revue')
const BUNDLE = fileURLToPath(new URL('../dist/Caravane-Solident', import.meta.url))
const DATA = path.join(HERE, 'data')
const dayISO = (offset = 0) => new Date(Date.now() + offset * 86400_000).toLocaleDateString('sv-SE')
const laptopUrl = () => `/ordinateur?cle=${readFileSync(path.join(DATA, 'ordinateur.key'), 'utf8').trim()}`
const PORT = 8096
rmSync(DATA, { recursive: true, force: true })
mkdirSync(DATA, { recursive: true })

const ip = Object.values(os.networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address
const LAPTOP = `http://localhost:${PORT}`
const PHONE = `http://${ip}:${PORT}`
const server = spawn(path.join(BUNDLE, 'node/node.exe'), ['server.js'], {
  cwd: path.join(BUNDLE, 'app/apps/caravane'),
  env: { ...process.env, PORT: String(PORT), HOSTNAME: '0.0.0.0', CARAVANE_DATA_DIR: DATA, NODE_ENV: 'production', NODE_OPTIONS: '--no-warnings' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stderr.on('data', (d) => process.stderr.write('[server] ' + d))
await new Promise((r) => setTimeout(r, 2500))

const sql = (q, ...p) => {
  const d = new DatabaseSync(path.join(DATA, 'caravane.db'))
  try {
    return d.prepare(q).all(...p)
  } finally {
    d.close()
  }
}
const results = []
const check = (name, okv, extra = '') => {
  results.push([okv ? 'PASS' : 'FAIL', name, extra])
  console.log(okv ? 'PASS' : 'FAIL', name, extra)
}
/** A device on the Wi-Fi sending "Host: localhost" by hand (what a browser cannot do, a script can). */
const forged = (p) =>
  new Promise((resolve) => {
    http.get({ host: ip, port: PORT, path: p, headers: { Host: `localhost:${PORT}` } }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode, location: res.headers.location ?? '', body }))
    })
  })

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
async function login(p, pin) {
  await p.goto('/connexion')
  for (const d of pin) await p.getByRole('button', { name: d, exact: true }).click()
  await p.getByRole('button', { name: 'Valider' }).click()
}
async function phone(station, opts = {}) {
  const p = await (await ctx(PHONE)).newPage()
  await login(p, opts.pin ?? '1234')
  await p.waitForURL('**/station')
  await p.getByRole('button', { name: new RegExp(station) }).click()
  if (opts.specialty) await p.selectOption('#sp', { label: opts.specialty })
  await p.getByRole('button', { name: 'Commencer' }).click()
  await p.waitForURL(opts.url ?? '**/poste')
  return p
}
/** Waits for a text (isVisible() does not wait). */
const seen = (p, text) =>
  p
    .getByText(text)
    .first()
    .waitFor({ timeout: 10000 })
    .then(
      () => true,
      () => false,
    )
/** The big patient number at the top of a station's patient screen. */
const shownNumber = async (p) => Number(await p.locator('span.min-w-20').first().textContent({ timeout: 10000 }))
const toast = (p, re) =>
  p.waitForSelector(`[data-sonner-toast] >> text=/${re}/`, { timeout: 10000 }).then(
    () => true,
    () => false,
  )

try {
  // ── forged "laptop" before setup: the setup screen is refused
  const pre = await forged('/accueil')
  check('forged Host cannot open the setup screen', pre.body.includes('Écran réservé à l’ordinateur') && !pre.body.includes('Nouvelle Caravane Solident'))

  // ── setup from the laptop (key), name "Caravane Solident"
  const lap = await (await ctx(LAPTOP, false)).newPage()
  await lap.goto(laptopUrl())
  check('setup screen says "Nouvelle Caravane Solident"', await lap.getByRole('heading', { name: 'Nouvelle Caravane Solident' }).isVisible())
  await lap.fill('#s-place', 'Douar Oulad Ouchih, Ksar El Kébir')
  await lap.fill('#s-date', dayISO())
  await lap.fill('#s-day', '1234')
  await lap.fill('#s-coord', '987654')
  await lap.click('button:has-text("Créer la caravane")')
  await lap.waitForSelector('#s-place', { state: 'detached', timeout: 15000 })
  check('laptop shows "Caravane Solident" as the title', (await lap.locator('h1').textContent()) === 'Caravane Solident' && (await lap.title()).includes('Caravane Solident'))
  const kit = await forged('/imprimer')
  check('forged Host cannot print the list with names and CIN', kit.status >= 300 && kit.status < 400 && /connexion/.test(kit.location), `${kit.status} ${kit.location}`)
  const lapKit = await (await lap.context().newPage()).goto('/imprimer')
  check('the real laptop still opens the paper kit', lapKit?.url().includes('/imprimer') ?? false)

  // ── per-phone PIN lock: 5 typos lock this phone only
  const clumsy = await (await ctx(PHONE)).newPage()
  for (let i = 0; i < 5; i++) {
    await login(clumsy, '0000')
    await clumsy.waitForTimeout(300)
  }
  await login(clumsy, '1234')
  check('5 wrong codes lock that phone', await toast(clumsy, 'Trop d’essais sur ce téléphone'))
  const other = await (await ctx(PHONE)).newPage()
  await login(other, '1234')
  await other.waitForURL('**/station', { timeout: 10000 }).catch(() => {})
  check('another phone still logs in at once', other.url().includes('/station'))

  // ── Arabic names
  const liste = await phone('Saisie liste')
  for (const [name, cin] of [
    ['Fatima El Idrissi', ''],
    ['Mohammed Bennani', ''],
  ]) {
    await liste.fill('#l-name', name)
    await liste.fill('#l-cin', cin)
    await liste.getByRole('button', { name: 'Ajouter à la liste' }).click()
    await liste.waitForFunction(() => document.querySelector('#l-name')?.value === '', null, { timeout: 10000 })
  }
  await liste.fill('#l-name', 'محمد بناني')
  await liste.getByRole('button', { name: 'Ajouter à la liste' }).click()
  check('Arabic spelling of a name already typed in Latin is flagged', await seen(liste, /doublon/))

  const ins = await phone('^Inscription')
  async function register(name, age) {
    await ins.fill('#i-name', name)
    await ins.fill('#i-age', String(age))
    await ins.getByRole('button', { name: 'Inscrire' }).click()
    const el = ins.locator('p.tabular-nums').first()
    await el.waitFor({ timeout: 10000 })
    const n = Number(await el.textContent())
    await ins.getByRole('button', { name: 'Inscription suivante' }).click()
    return n
  }
  const a1 = await register('فاطمة الإدريسي', 40)
  await ins.fill('#i-name', 'خديجة الشرقاوي')
  await ins.fill('#i-age', '41')
  await ins.getByRole('button', { name: 'Inscrire' }).click()
  const second = await Promise.race([
    ins.waitForSelector('text=Déjà inscrit ?', { timeout: 8000 }).then(() => 'dup'),
    ins
      .locator('p.tabular-nums')
      .first()
      .waitFor({ timeout: 8000 })
      .then(() => 'ok'),
  ]).catch(() => 'none')
  check('two different Arabic names are not taken for the same person', second === 'ok', second)
  await ins.getByRole('button', { name: 'Inscription suivante' }).click()
  const a3 = await register('Youssef Tazi', 30)
  const a4 = await register('Karim Alami', 50)

  const ori = await phone('^Orientation')
  await ori.fill('input[placeholder="N°, nom ou CIN"]', 'idrissi')
  await ori.getByRole('button', { name: 'Chercher' }).first().click()
  check('Latin search finds the patient typed in Arabic', await seen(ori, 'فاطمة الإدريسي'))

  const so = await phone('^Sortie')
  await so.getByRole('tab', { name: 'Panier seul' }).click()
  await so.fill('input[placeholder="Nom ou CIN"]', 'الإدريسي')
  await so.locator('input[placeholder="Nom ou CIN"]').press('Enter')
  check('Arabic search finds the list entry typed in Latin', await seen(so, 'Fatima El Idrissi'))

  // ── Zone A: "Absent" sends the patient to the END of the queue
  const za = await phone('Zone A')
  await za.getByRole('button', { name: /Appeler le suivant/ }).click()
  await za.waitForSelector('#za-complaint')
  check(`Zone A calls n° ${a1} first`, (await shownNumber(za)) === a1)
  await za.getByRole('button', { name: 'Absent', exact: true }).click()
  await za.waitForSelector('text=/Appeler le suivant/', { timeout: 10000 })
  await za.waitForTimeout(3500)
  const label = await za.getByRole('button', { name: /Appeler le suivant/ }).textContent()
  check('after "Absent", the next call is someone else', !label.includes(`n° ${a1}`), label)
  const order = sql("SELECT number FROM patient WHERE status = 'attente_a' ORDER BY COALESCE(a_rank, number), number").map((r) => r.number)
  check('the absent patient is now last in the Zone A queue', order[order.length - 1] === a1, order.join(','))

  // ── taking over a patient held by a dead phone (Zone A)
  await za.getByRole('button', { name: /Appeler le suivant/ }).click()
  await za.waitForSelector('#za-complaint')
  const held = sql("SELECT number FROM patient WHERE status = 'zone_a'")[0].number
  const za2 = await phone('Zone A')
  await za2.fill('input[placeholder="N°, nom ou CIN"]', String(held))
  await za2.getByRole('button', { name: 'Chercher' }).first().click()
  await za2.waitForSelector('text=/déjà ouvert sur un autre téléphone/', { timeout: 10000 })
  await za2.getByRole('button', { name: 'Reprendre le patient' }).click()
  await za2.waitForSelector('#za-complaint', { timeout: 10000 })
  check('a second Zone A phone can take over the patient', (await shownNumber(za2)) === held)
  await za.getByRole('button', { name: /^Dentisterie/ }).click()
  await za.getByRole('button', { name: 'Enregistrer et orienter' }).click()
  check('the first phone is told the patient was taken over', await toast(za, 'repris par un autre téléphone'))
  await za2.getByRole('button', { name: /^Dentisterie/ }).click()
  await za2.getByRole('button', { name: 'Enregistrer et orienter' }).click()
  await za2.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 })

  // ── same in a room (dentist)
  const den = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1' })
  await den.getByRole('button', { name: /Appeler le suivant/ }).click()
  await den.waitForSelector('#sp-note', { timeout: 10000 })
  const den2 = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1' })
  await den2.fill('input[placeholder="N°, nom ou CIN"]', String(held))
  await den2.getByRole('button', { name: 'Chercher' }).first().click()
  await den2.waitForSelector('text=/déjà ouvert sur un autre téléphone/', { timeout: 10000 })
  await den2.getByRole('button', { name: 'Reprendre le patient' }).click()
  await den2.waitForSelector('#sp-note', { timeout: 10000 })
  check('a second dentist phone can take over the patient', true)

  // ── settings reach the phones without reloading; a room switched off re-routes its queue
  await za2
    .getByRole('button', { name: /Patient suivant|Appeler le suivant/ })
    .first()
    .click()
  await za2.waitForSelector('#za-complaint', { timeout: 10000 })
  const zNum = await shownNumber(za2)
  await za2.getByRole('button', { name: /^ORL/ }).click()
  await za2.getByRole('button', { name: 'Enregistrer et orienter' }).click()
  await za2.waitForSelector('text=Envoyer le patient vers', { timeout: 10000 })
  const coord = await phone('Préparation', { pin: '987654', url: '**/preparation' })
  await coord.getByRole('button', { name: '+ Ajouter une spécialité' }).click()
  await coord.fill('#sp-name', 'Kinésithérapie')
  await coord.fill('#sp-room', 'Salle 8')
  await coord.getByRole('button', { name: 'Enregistrer' }).last().click()
  check('new specialty saved', await toast(coord, 'Spécialité enregistrée'))
  await coord.getByRole('button', { name: /^ORL/ }).first().click()
  await coord.getByText('Active ce jour-là').click()
  await coord.getByRole('button', { name: 'Enregistrer' }).last().click()
  check('switching off ORL re-routes the patient waiting for it', await toast(coord, 'Salle fermée : 1 patient'))
  const zState = sql('SELECT status FROM patient WHERE number = ?', zNum)[0].status
  check('… who had nothing else to see and goes to the exit', zState === 'termine', zState)
  await za2
    .getByRole('button', { name: /Patient suivant|Appeler le suivant/ })
    .first()
    .click()
  await za2.waitForSelector('#za-complaint', { timeout: 10000 })
  const tiles = await za2.waitForSelector('button:has-text("Kinésithérapie")', { timeout: 8000 }).then(
    () => true,
    () => false,
  )
  check('Zone A shows the new room without reloading', tiles)
  check('Zone A no longer shows the closed room', !(await za2.getByRole('button', { name: /^ORL/ }).isVisible()))

  // ── connected phones: Inscription and Orientation (no queue to poll) still count
  await ins.waitForTimeout(20000)
  const stale = sql("SELECT COUNT(*) n FROM session WHERE station IN ('inscription','orientation') AND last_seen < strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 seconds')")[0].n
  check('idle Inscription / Orientation phones still count as connected', stale === 0, `${stale} stale`)

  // ── closing ("Clôturer la journée") and reopening
  await ins.fill('#i-name', 'Apres Cloture')
  await ins.fill('#i-age', '33')
  const board = await phone('Coordination', { pin: '987654', url: '**/coordination' })
  await board.getByRole('button', { name: 'Clôturer la journée' }).click()
  await board.getByRole('button', { name: 'Oui, clôturer maintenant' }).click()
  await board.waitForSelector('text=/Journée clôturée/', { timeout: 10000 })
  const cv = sql('SELECT status, auto_wipe_at FROM caravan')[0]
  const hours = (new Date(cv.auto_wipe_at).getTime() - Date.now()) / 3600_000
  check('closing: status closed, wipe 48 h later', cv.status === 'cloturee' && hours > 47.8 && hours <= 48, `${hours.toFixed(2)} h`)
  await ins.getByRole('button', { name: 'Inscrire' }).click()
  check('a phone cannot record anything once closed', await toast(ins, 'Caravane clôturée'))
  await ins.reload()
  check('station screens say "Caravane clôturée"', await seen(ins, 'Caravane clôturée'))
  await board.getByRole('button', { name: /Rouvrir la caravane/ }).click()
  await board.waitForSelector('text=/Clôturer la journée/', { timeout: 10000 })
  const wipe2 = (new Date(sql('SELECT auto_wipe_at FROM caravan')[0].auto_wipe_at).getTime() - Date.now()) / 86400_000
  check('reopened: safety-net wipe back to 14 days after the first day', sql('SELECT status FROM caravan')[0].status === 'en_cours' && wipe2 > 13 && wipe2 <= 15, `${wipe2.toFixed(1)} days`)
  await ins.reload()
  const n = await register('Apres Reouverture', 33)
  check('after reopening, registration works again', n > a4, String(n))

  // ── naming everywhere
  const pages = [await ins.content(), await board.content(), await coord.content(), await lap.content()]
  check(
    '"Caravane Solident" shown on stations, coordination and laptop',
    pages.every((h) => h.includes('Caravane Solident')),
  )
  check(
    'no other organisation name anywhere',
    pages.every((h) => !/Al Amal|Jissr/i.test(h)),
  )
  check('no external requests', external.size === 0, [...external].join(' '))
  void a3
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
