// Runs every end-to-end test of the caravan app against the portable folder (build it first:
// pnpm bundle:caravane). The load test runs too unless SANS_CHARGE=1.
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('.', import.meta.url))
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.test.mjs'))
  .filter((f) => !(process.env.SANS_CHARGE && f === 'charge.test.mjs'))
  .sort((a, b) => (a === 'charge.test.mjs' ? 1 : b === 'charge.test.mjs' ? -1 : a.localeCompare(b)))
const summary = []
for (const f of files) {
  console.log(`\n━━━ ${f}`)
  const r = spawnSync(process.execPath, [`${dir}${f}`], { stdio: 'inherit' })
  summary.push([f, r.status === 0])
}
console.log('\n━━━ Résumé')
for (const [f, ok] of summary) console.log(`${ok ? 'OK   ' : 'ÉCHEC'} ${f}`)
process.exitCode = summary.every(([, ok]) => ok) ? 0 : 1
