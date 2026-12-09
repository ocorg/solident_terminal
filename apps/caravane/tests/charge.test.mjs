// Load test: 1000 patients, 1500 people on the list, 30 phones polling every 3 s, and 4 real
// phones working at the same time (registration, Zone A, dentist, exit). Measures response
// times and the laptop's CPU / memory. Run on the laptop that will be used on the day.
//   pnpm bundle:caravane, then: node apps/caravane/tests/charge.test.mjs   (DUREE=120 seconds by default)
import { createRequire } from 'node:module'
import { execSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const require = createRequire(new URL('../../../tools/qa/package.json', import.meta.url))
const { chromium } = require('playwright-core')
const HERE = path.join(os.tmpdir(), 'caravane-tests', 'charge')
const BUNDLE = fileURLToPath(new URL('../dist/Caravane-Solident', import.meta.url))
const DATA = path.join(HERE, 'data')
// The laptop's own browser: opened with the secret key the launcher uses (data/ordinateur.key).
const laptopUrl = () => `/ordinateur?cle=${readFileSync(path.join(DATA, 'ordinateur.key'), 'utf8').trim()}`
const PORT = 8095
const SECONDS = Number(process.env.DUREE) || 120
rmSync(DATA, { recursive: true, force: true })
mkdirSync(DATA, { recursive: true })
const ip = Object.values(os.networkInterfaces())
  .flat()
  .find((i) => i && i.family === 'IPv4' && !i.internal)?.address
const server = spawn(path.join(BUNDLE, 'node/node.exe'), ['server.js'], {
  cwd: path.join(BUNDLE, 'app/apps/caravane'),
  env: { ...process.env, PORT: String(PORT), HOSTNAME: '0.0.0.0', CARAVANE_DATA_DIR: DATA, NODE_ENV: 'production', CARAVANE_DEMO_PATIENTS: '1000', CARAVANE_DEMO_LIST: '1500' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
server.stderr.on('data', (d) => !/Experimental|trace-warnings/.test(String(d)) && process.stderr.write('[server] ' + d))
await new Promise((r) => setTimeout(r, 2500))
const db = () => new DatabaseSync(path.join(DATA, 'caravane.db'))
const BASE = `http://${ip}:${PORT}`

const cpuSeconds = () => Number(execSync(`powershell -NoProfile -Command "(Get-Process -Id ${server.pid}).CPU"`).toString().trim().replace(',', '.'))
const ramMb = () => Math.round(Number(execSync(`powershell -NoProfile -Command "(Get-Process -Id ${server.pid}).WorkingSet64"`).toString().trim()) / 1048576)
const pct = (xs, p) => {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  return Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))])
}

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? 'msedge', headless: true })
const results = []
const check = (name, okv, extra = '') => {
  results.push([okv ? 'PASS' : 'FAIL', name, extra])
  console.log(okv ? 'PASS' : 'FAIL', name, extra)
}

try {
  // demo caravan with 1000 patients (button on the laptop)
  const lap = await (await browser.newContext({ baseURL: `http://localhost:${PORT}` })).newPage()
  await lap.goto(laptopUrl())
  let t0 = Date.now()
  await lap.getByRole('button', { name: 'Lancer la démonstration' }).click()
  await lap.waitForSelector('text=/Sur les téléphones/', { timeout: 60000 })
  const d = db()
  const counts = d.prepare('SELECT (SELECT COUNT(*) FROM patient) p, (SELECT COUNT(*) FROM eligibility) e').get()
  console.log(`Demo: ${counts.p} patients, ${counts.e} people on the list (${Date.now() - t0} ms)`)
  check('demo with 1000 patients and 1500 list entries', counts.p === 1000 && counts.e === 1500)

  // 30 virtual phones (sessions written straight into the database)
  const specs = d
    .prepare('SELECT id FROM specialty ORDER BY sort')
    .all()
    .map((s) => s.id)
  const plan = [
    ...Array(4).fill(['inscription']),
    ...Array(4).fill(['zone_a']),
    ...Array.from({ length: 12 }, (_, i) => ['specialite', specs[i % specs.length]]),
    ...Array(3).fill(['orientation']),
    ...Array(3).fill(['sortie']),
    ...Array(2).fill(['eligibilite']),
    ...Array(2).fill(['coordination']),
  ]
  const phones = plan.map(([station, sid]) => {
    const token = randomBytes(24).toString('hex')
    d.prepare('INSERT INTO session (token, coord, station, specialty_id, label) VALUES (?, ?, ?, ?, ?)').run(token, station === 'coordination' ? 1 : 0, station, sid ?? null, 'charge')
    const q =
      station === 'zone_a'
        ? '/api/file?kind=zone_a'
        : station === 'specialite'
          ? `/api/file?kind=salle&id=${sid}`
          : station === 'coordination'
            ? '/api/coord?'
            : station === 'inscription' || station === 'orientation'
              ? null
              : '/api/file?kind=liste'
    return { token, station, q, rev: '' }
  })
  d.close()

  const lat = { queue: [], ping: [], coord: [] }
  let errors = 0
  let requests = 0
  let full = 0
  let stop = false
  async function poll(p) {
    while (!stop) {
      const started = Date.now()
      try {
        const h = { cookie: `caravane_session=${p.token}` }
        let a = Date.now()
        const pr = await fetch(`${BASE}/api/ping`, { headers: h })
        await pr.arrayBuffer()
        lat.ping.push(Date.now() - a)
        requests++
        if (p.q) {
          a = Date.now()
          const res = await fetch(`${BASE}${p.q}${p.rev ? `&rev=${p.rev}` : ''}`, { headers: h })
          if (res.status === 200) {
            p.rev = String((await res.json()).rev)
            full++
          } else if (res.status !== 204) errors++
          ;(p.station === 'coordination' ? lat.coord : lat.queue).push(Date.now() - a)
          requests++
        }
      } catch {
        errors++
      }
      await new Promise((r) => setTimeout(r, Math.max(0, 3000 - (Date.now() - started))))
    }
  }

  // 4 real phones working during the test
  async function phone(station, opts = {}) {
    const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, isMobile: true })
    const p = await c.newPage()
    await p.goto('/connexion')
    for (const x of '1234') await p.getByRole('button', { name: x, exact: true }).click()
    await p.getByRole('button', { name: 'Valider' }).click()
    await p.waitForURL('**/station')
    await p.getByRole('button', { name: new RegExp(station) }).click()
    if (opts.specialty) await p.selectOption('#sp', { label: opts.specialty })
    await p.getByRole('button', { name: 'Commencer' }).click()
    await p.waitForURL('**/poste')
    return p
  }
  const act = { inscription: [], zoneA: [], dentiste: [], sortie: [], recherche: [] }
  const timed = async (list, fn) => {
    const a = Date.now()
    await fn()
    list.push(Date.now() - a)
  }
  const ins = await phone('^Inscription')
  const za = await phone('Zone A')
  const den = await phone('^Spécialité', { specialty: 'Dentisterie · Salle 1' })
  const so = await phone('^Sortie')

  const cpu0 = cpuSeconds()
  t0 = Date.now()
  const pollers = phones.map((p, i) => new Promise((r) => setTimeout(r, (i * 100) % 3000)).then(() => poll(p)))
  const workers = [
    (async () => {
      let i = 0
      while (!stop) {
        await ins.fill('#i-name', `Charge Test ${i++} Patient`)
        await ins.fill('#i-age', '40')
        await timed(act.inscription, async () => {
          await ins.getByRole('button', { name: 'Inscrire' }).click()
          await ins
            .getByRole('button', { name: /Inscription suivante|Personne différente/ })
            .first()
            .waitFor({ timeout: 15000 })
        })
        const diff = ins.getByRole('button', { name: /Personne différente/ })
        if (await diff.isVisible()) await diff.click()
        await ins.getByRole('button', { name: 'Inscription suivante' }).click()
        await ins.waitForTimeout(3000)
      }
    })(),
    (async () => {
      while (!stop) {
        await za
          .getByRole('button', { name: /Appeler le suivant|Patient suivant/ })
          .first()
          .click()
        await za.waitForSelector('#za-complaint', { timeout: 15000 })
        await za.getByRole('button', { name: /^Dentisterie/ }).click()
        await timed(act.zoneA, async () => {
          await za.getByRole('button', { name: 'Enregistrer et orienter' }).click()
          await za.waitForSelector('text=Envoyer le patient vers', { timeout: 15000 })
        })
        await za.waitForTimeout(3000)
      }
    })(),
    (async () => {
      await den.waitForSelector('text=/Appeler le suivant/', { timeout: 15000 })
      while (!stop) {
        await timed(act.dentiste, async () => {
          await den
            .getByRole('button', { name: /Appeler le suivant|Patient suivant/ })
            .first()
            .click()
          await den.waitForSelector('#sp-note', { timeout: 15000 })
        })
        await den.getByRole('button', { name: 'Détartrage' }).click()
        await den.getByRole('button', { name: /Terminé/ }).click()
        await den.waitForSelector('text=Envoyer le patient vers', { timeout: 15000 })
        await den.waitForTimeout(3000)
      }
    })(),
    (async () => {
      let n = 1
      while (!stop) {
        await so.fill('input[placeholder="N°, nom ou CIN"]', String(n))
        await timed(act.sortie, async () => {
          await so.getByRole('button', { name: 'Chercher' }).first().click()
          await so.waitForSelector('text=/Parcours|A quitté/', { timeout: 15000 })
        })
        await so.getByRole('button', { name: 'Retour' }).click()
        await so.fill('input[placeholder="N°, nom ou CIN"]', n % 2 ? 'mohamed idrissi' : 'fatima zahra')
        await timed(act.recherche, async () => {
          await so.getByRole('button', { name: 'Chercher' }).first().click()
          await so.waitForSelector('ul.card li', { timeout: 15000 })
        })
        await so.reload()
        await so.waitForSelector('input[placeholder="N°, nom ou CIN"]')
        n += 7
        await so.waitForTimeout(2000)
      }
    })(),
  ]

  await new Promise((r) => setTimeout(r, SECONDS * 1000))
  stop = true
  const elapsed = (Date.now() - t0) / 1000
  const cpu = ((cpuSeconds() - cpu0) / elapsed) * 100
  const ram = ramMb()
  await Promise.allSettled([...pollers, ...workers])

  console.log(`\n${SECONDS} s · 30 polling phones + 4 working phones · ${requests} requests (${Math.round(requests / elapsed)}/s), ${full} full answers, ${errors} errors`)
  console.log(`Laptop: CPU ${cpu.toFixed(1)} % of one core on average, memory ${ram} MB (${os.cpus().length} cores, ${os.cpus()[0]?.model.trim()})`)
  const row = (name, xs) =>
    console.log(
      `  ${name.padEnd(30)} n=${String(xs.length).padStart(5)}  médiane ${String(pct(xs, 50)).padStart(4)} ms  p95 ${String(pct(xs, 95)).padStart(4)} ms  max ${String(Math.max(0, ...xs)).padStart(5)} ms`,
    )
  row('ping (connexion)', lat.ping)
  row('file d’attente (polling)', lat.queue)
  row('tableau coordination', lat.coord)
  row('inscription → numéro', act.inscription)
  row('Zone A enregistrer → salle', act.zoneA)
  row('dentiste appeler → fiche', act.dentiste)
  row('sortie n° → vérification', act.sortie)
  row('recherche par nom (1000)', act.recherche)

  check('no request failed', errors === 0, String(errors))
  check('polling: 95 % of answers under 300 ms', pct(lat.queue, 95) < 300 && pct(lat.ping, 95) < 300)
  check(
    'phone actions: 95 % under 1.5 s',
    ['inscription', 'zoneA', 'dentiste', 'sortie', 'recherche'].every((k) => act[k].length > 0 && pct(act[k], 95) < 1500),
  )
  check('laptop CPU below 50 % of one core', cpu < 50, `${cpu.toFixed(1)} %`)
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
