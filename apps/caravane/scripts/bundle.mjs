// Builds the portable folder dist/Caravane-Solident (run after `next build`):
//   app/   Next standalone server (pnpm symlinks resolved into real files)
//   node/  node.exe (the Node that runs this script: same version as development)
//   Demarrer-Caravane-Solident.bat, lancer.ps1, LISEZ-MOI.txt, GUIDE-JOUR-J.md
// Copy the whole folder to the caravan laptop (USB stick). Nothing to install there.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const appDir = path.resolve(here, '..')
const standalone = path.join(appDir, '.next', 'standalone')
const out = path.join(appDir, 'dist', 'Caravane-Solident')

if (!fs.existsSync(path.join(standalone, 'apps', 'caravane', 'server.js'))) {
  console.error('Build introuvable : lancez d’abord `next build` (output: standalone).')
  process.exit(1)
}
if (process.platform !== 'win32') console.warn('Attention : node.exe copié depuis une machine non-Windows ne fonctionnera pas sur le portable.')

// Keep the data folder if a previous bundle was used (never wipe a running day by accident).
fs.rmSync(path.join(out, 'app'), { recursive: true, force: true })
fs.rmSync(path.join(out, 'node'), { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

console.log('Copie du serveur…')
fs.cpSync(standalone, path.join(out, 'app'), { recursive: true, dereference: true })
fs.cpSync(path.join(appDir, '.next', 'static'), path.join(out, 'app', 'apps', 'caravane', '.next', 'static'), { recursive: true })
if (fs.existsSync(path.join(appDir, 'public'))) fs.cpSync(path.join(appDir, 'public'), path.join(out, 'app', 'apps', 'caravane', 'public'), { recursive: true })
// The standalone copy must never carry development data.
fs.rmSync(path.join(out, 'app', 'apps', 'caravane', 'data'), { recursive: true, force: true })

console.log('Copie de Node…')
fs.mkdirSync(path.join(out, 'node'), { recursive: true })
fs.copyFileSync(process.execPath, path.join(out, 'node', 'node.exe'))

for (const f of ['Demarrer-Caravane-Solident.bat', 'LISEZ-MOI.txt']) fs.copyFileSync(path.join(appDir, 'launcher', f), path.join(out, f))
fs.copyFileSync(path.join(appDir, 'GUIDE-JOUR-J.md'), path.join(out, 'GUIDE-JOUR-J.md'))
// Windows PowerShell 5.1 reads scripts as ANSI unless they start with a UTF-8 BOM.
const ps = fs.readFileSync(path.join(appDir, 'launcher', 'lancer.ps1'), 'utf8').replace(/^﻿/, '')
fs.writeFileSync(path.join(out, 'lancer.ps1'), '﻿' + ps.replace(/\r?\n/g, '\r\n'))
const bat = fs.readFileSync(path.join(appDir, 'launcher', 'Demarrer-Caravane-Solident.bat'), 'utf8')
fs.writeFileSync(path.join(out, 'Demarrer-Caravane-Solident.bat'), bat.replace(/\r?\n/g, '\r\n'))

const size = (dir) => fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).reduce((n, e) => n + fs.statSync(path.join(e.parentPath, e.name)).size, 0)
console.log(`Dossier portable prêt : ${out} (${Math.round(size(out) / 1024 / 1024)} Mo)`)
