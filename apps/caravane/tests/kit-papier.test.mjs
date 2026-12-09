// P5 check: paper kit pages fit A4 exactly, counts match, access is restricted.
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const require = createRequire(new URL('../../../tools/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')
const HERE = path.join(os.tmpdir(), 'caravane-tests', 'kit-papier') // test database, screenshots, PDFs
const BUNDLE = fileURLToPath(new URL('../dist/Caravane-Solident', import.meta.url))
const DATA = path.join(HERE, 'data')
const dayISO = (offset = 0) => new Date(Date.now() + offset * 86400_000).toLocaleDateString('sv-SE') // YYYY-MM-DD, laptop time
// The laptop's own browser: opened with the secret key the launcher uses (data/ordinateur.key).
const laptopUrl = () => `/ordinateur?cle=${readFileSync(path.join(DATA, 'ordinateur.key'), 'utf8').trim()}`
const PORT = 8093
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
const sql = (q) => {
  const d = new DatabaseSync(path.join(DATA, 'caravane.db'))
  try {
    d.exec(q)
  } finally {
    d.close()
  }
}
const results = []
const check = (name, okv, extra = '') => {
  results.push([okv ? 'PASS' : 'FAIL', name, extra])
  console.log(okv ? 'PASS' : 'FAIL', name, extra)
}
const pdfPages = (buf) => (buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', headless: true })
async function heights(page) {
  await page.setViewportSize({ width: 718, height: 1047 })
  await page.emulateMedia({ media: 'print' })
  const h = await page.$$eval('.sheet', (els) => els.map((e) => Math.round((e.getBoundingClientRect().height / 96) * 25.4)))
  await page.emulateMedia({ media: null })
  await page.setViewportSize({ width: 1280, height: 900 })
  return h
}
try {
  const lapCtx = await browser.newContext({ baseURL: `http://localhost:${PORT}`, viewport: { width: 1280, height: 900 } })
  const lap = await lapCtx.newPage()
  await lap.goto(laptopUrl())
  await lap.fill('#s-place', 'Douar Test, Ksar El Kébir')
  await lap.fill('#s-date', dayISO())
  await lap.fill('#s-place', 'École Ibn Khaldoun, Fès')
  await lap.fill('#s-day', '1234')
  await lap.fill('#s-coord', '987654')
  await lap.click('button:has-text("Créer la caravane")')
  await lap.waitForSelector('#s-place', { state: 'detached', timeout: 15000 })
  // 70 people on the eligibility list
  const vals = Array.from(
    { length: 70 },
    (_, i) => `('Personne Test ${String(i).padStart(2, '0')}', 'personne test', 'prsn tst', ${i % 3 ? `'AB${100000 + i}'` : 'NULL'}, ${1 + Math.floor(i / 30)}, ${1 + (i % 30)})`,
  ).join(',')
  sql(`INSERT INTO eligibility (full_name, name_norm, name_key, cin, page, line) VALUES ${vals}`)

  await lap.goto('/imprimer')
  const label = await lap.getByRole('button', { name: /^Imprimer/ }).textContent()
  const expected = Number(label.match(/\d+/)[0])
  // default: guide 1 + register 4 + sheets 50 + tally 2 × 8 + list 3 = 74
  check('default kit = 74 pages announced', expected === 74, label)
  const pdf = await lap.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true })
  writeFileSync(path.join(HERE, 'kit.pdf'), pdf)
  check('printed PDF has exactly the announced number of pages', pdfPages(pdf) === expected, `${pdfPages(pdf)} pages`)

  // only patient sheets 101–103 → 3 pages, numbers printed
  await lap.goto('/imprimer?fiches=1&de=101&a=103&numeros=1')
  const three = await lap.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true })
  check('3 patient sheets = 3 A4 pages (each fits one page)', pdfPages(three) === 3, `${pdfPages(three)} · heights mm ${(await heights(lap)).join(',')} (max 277)`)
  check('sheet numbers pre-printed (101–103)', (await lap.locator('.sheet').first().textContent()).includes('101') && (await lap.locator('.sheet').last().textContent()).includes('103'))
  const sheetText = await lap.locator('.sheet').first().textContent()
  check(
    'sheet shows the configured readings and rooms',
    ['Tension', 'Glycémie', 'Dentisterie', 'Salle 7', 'Lunettes remises', 'Extraction', 'Bon remis'].every((w) => sheetText.includes(w)),
  )
  await lap.emulateMedia({ media: 'print' })
  await lap
    .locator('.sheet')
    .first()
    .screenshot({ path: path.join(HERE, 'p5-fiche.png') })
  await lap.emulateMedia({ media: null })

  // blank sheets
  await lap.goto('/imprimer?fiches=1&de=1&a=2')
  check('blank sheets (no number) when unticked', !(await lap.locator('.sheet').first().locator('.font-heading.text-\\[24pt\\]').textContent()).trim())

  // 12 specialties (compact layout) must still fit one page
  sql(
    "INSERT INTO specialty (name, room, form_type, sort) VALUES ('Neurologie','Salle 8','simple',20),('Rhumatologie','Salle 9','simple',21),('Psychologie','Salle 10','simple',22),('Nutrition','Salle 11','simple',23),('Kinésithérapie','Salle 12','simple',24)",
  )
  await lap.goto('/imprimer?fiches=1&de=1&a=4&numeros=1')
  await lap.waitForFunction(() => document.body.dataset.fitted === '1', null, { timeout: 10000 })
  const twelve = await lap.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true })
  writeFileSync(path.join(HERE, 'twelve.pdf'), twelve)
  check('with 12 specialties, 4 sheets still = 4 pages', pdfPages(twelve) === 4, `${pdfPages(twelve)} · heights mm ${(await heights(lap)).join(',')} (max 277)`)
  await lap.emulateMedia({ media: 'print' })
  await lap
    .locator('.sheet')
    .first()
    .screenshot({ path: path.join(HERE, 'p5-fiche-12.png') })
  await lap.emulateMedia({ media: null })

  // register numbering continues across pages
  await lap.goto('/imprimer?registre=1&regpages=3&regde=201')
  const reg = await lap.locator('.sheet').nth(2).textContent()
  check('register page 3 starts at 251 and ends at 275', reg.includes('251') && reg.includes('275') && reg.includes('Page 3 / 3'))
  // eligibility list alphabetical, 70 lines over 3 pages
  await lap.goto('/imprimer?liste=1')
  check('eligibility checklist: 3 pages, all 70 people', (await lap.locator('.sheet').count()) === 3 && (await lap.locator('.sheet').last().textContent()).includes('Personne Test 69'))
  await lap
    .locator('.sheet')
    .first()
    .screenshot({ path: path.join(HERE, 'p5-liste.png') })
  await lap.goto('/imprimer?guide=1')
  await lap
    .locator('.sheet')
    .first()
    .screenshot({ path: path.join(HERE, 'p5-guide.png') })
  await lap.goto('/imprimer?salles=1&salle=1')
  await lap
    .locator('.sheet')
    .nth(1)
    .screenshot({ path: path.join(HERE, 'p5-salle.png') })

  // a phone with only the day PIN cannot open the kit (names + CIN of the list)
  const ph = await (await browser.newContext({ baseURL: `http://${ip}:${PORT}` })).newPage()
  await ph.goto('/imprimer')
  check('phone without coordinator PIN is sent away', !/imprimer/.test(ph.url()), ph.url())
  await ph.goto('/connexion')
  for (const d of '1234') await ph.getByRole('button', { name: d, exact: true }).click()
  await ph.getByRole('button', { name: 'Valider' }).click()
  await ph.waitForURL('**/station')
  await ph.goto('/imprimer')
  check('logged-in phone without coordinator PIN refused too', !/imprimer/.test(ph.url()), ph.url())
} catch (e) {
  console.log('ERROR', e.message)
  check('script ran to the end', false, e.message.split('\n')[0])
} finally {
  await browser.close()
  server.kill()
  const fails = results.filter((r) => r[0] === 'FAIL').length
  console.log(`\n${results.length - fails}/${results.length} passed`)
  process.exitCode = fails ? 1 : 0
}
