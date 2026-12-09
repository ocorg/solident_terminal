import 'server-only'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { db, getCaravan, isClosed, laptopKey } from './db'

// Access: Wi-Fi password, then the day PIN (any station) or the coordinator PIN (settings,
// coordination, export, wipe). The phone gets a random session token in an httpOnly cookie.

const COOKIE = 'caravane_session'

export function hashPin(pin: string) {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(pin, salt, 32).toString('hex')}`
}
export function checkPin(pin: string, stored: string) {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const a = Buffer.from(hash, 'hex')
  const b = scryptSync(pin, salt, 32)
  return a.length === b.length && timingSafeEqual(a, b)
}

// ───────── PIN guessing guard (single server process: memory is enough) ─────────
// 5 wrong PINs in a minute on one phone → that phone waits 60 s. 30 wrong PINs in a minute on
// all phones together (someone guessing from several devices) → every PIN refused for 60 s.
// A few typos by 30 volunteers at 8 am never lock the whole team.
const DEVICE = 'caravane_appareil'
const LIMITS: [scope: 'device' | 'all', max: number][] = [
  ['device', 5],
  ['all', 30],
]
const wrong = new Map<string, number[]>()
const lockedUntil = new Map<string, number>()

async function deviceId() {
  const jar = await cookies()
  let d = jar.get(DEVICE)?.value
  if (!d) {
    d = randomBytes(12).toString('hex')
    jar.set(DEVICE, d, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 })
  }
  return d
}

/** Null if a PIN may be tried now, else the French message to show. */
export async function pinLocked(): Promise<string | null> {
  const now = Date.now()
  if ((lockedUntil.get('*') ?? 0) > now) return 'Trop d’essais. Attendez une minute.'
  if ((lockedUntil.get(await deviceId()) ?? 0) > now) return 'Trop d’essais sur ce téléphone. Attendez une minute.'
  return null
}
export async function recordWrongPin() {
  const now = Date.now()
  const d = await deviceId()
  for (const [scope, max] of LIMITS) {
    const k = scope === 'all' ? '*' : d
    const xs = (wrong.get(k) ?? []).filter((t) => now - t < 60_000)
    xs.push(now)
    wrong.set(k, xs)
    if (xs.length >= max) {
      lockedUntil.set(k, now + 60_000)
      wrong.delete(k)
    }
  }
  for (const [k, xs] of wrong) if (now - xs[xs.length - 1]! > 60_000) wrong.delete(k) // forget old phones
}

// ───────── sessions ─────────
export type Station = 'inscription' | 'zone_a' | 'specialite' | 'orientation' | 'sortie' | 'eligibilite' | 'coordination' | 'preparation'
export type Session = { token: string; coord: boolean; station: Station | null; specialty_id: number | null; label: string }

export const STATION_LABEL: Record<Station, string> = {
  inscription: 'Inscription',
  zone_a: 'Zone A',
  specialite: 'Spécialité',
  orientation: 'Orientation',
  sortie: 'Sortie',
  eligibilite: 'Saisie liste d’éligibilité',
  coordination: 'Coordination',
  preparation: 'Préparation',
}
/** Stations that need the coordinator PIN. */
export const COORD_STATIONS: Station[] = ['coordination', 'preparation']

export async function createSession(coord: boolean) {
  const token = randomBytes(24).toString('hex')
  db()
    .prepare('INSERT INTO session (token, coord) VALUES (?, ?)')
    .run(token, coord ? 1 : 0)
  const jar = await cookies()
  // Plain http on the local network: the cookie cannot be "secure". 24 h is enough for one day.
  jar.set(COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 })
  return token
}

const seen = new Map<string, number>()

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value
  if (!token) return null
  const row = db().prepare('SELECT token, coord, station, specialty_id, label FROM session WHERE token = ?').get(token) as
    { token: string; coord: number; station: Station | null; specialty_id: number | null; label: string } | undefined
  if (!row) return null
  // "Connected phones" only needs to know who was seen in the last 30 s: one write per phone
  // every 15 s instead of one per request (each write is a disk flush on the server's only thread).
  const now = Date.now()
  if (now - (seen.get(token) ?? 0) > 15_000) {
    seen.set(token, now)
    db().prepare("UPDATE session SET last_seen = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token = ?").run(token)
  }
  return { ...row, coord: row.coord === 1 }
}

export async function endSession() {
  const jar = await cookies()
  const token = jar.get(COOKIE)?.value
  if (token) db().prepare('DELETE FROM session WHERE token = ?').run(token)
  jar.delete(COOKIE)
}

/** For pages: a logged-in phone (and a configured caravan), else the PIN screen. */
export async function requireSession(opts: { coord?: boolean } = {}) {
  if (!getCaravan()) redirect('/connexion')
  const s = await getSession()
  if (!s) redirect('/connexion')
  if (opts.coord && !s.coord) redirect('/station?refus=coord')
  return s
}

/**
 * For server actions: throws instead of redirecting. `open`: the action records patient data,
 * refused once the coordinator has closed the caravan ("Clôturer la journée").
 */
export async function requireSessionAction(opts: { coord?: boolean; open?: boolean } = {}) {
  const s = await getSession()
  if (!s) throw new Error('Session expirée : entrez à nouveau le code du jour.')
  if (opts.coord && !s.coord) throw new Error('Réservé à la coordination (code coordinateur).')
  if (opts.open && isClosed()) throw new Error('Caravane clôturée : rien ne peut plus être enregistré (la coordination peut la rouvrir).')
  return s
}

export const LAPTOP_COOKIE = 'caravane_ordinateur'

/**
 * True for the laptop's own browser (first setup, Accueil with the QR codes, paper kit): the
 * address must be the laptop itself AND the browser must hold the laptop key (set by the
 * launcher through /ordinateur). In development (pnpm dev) the address is enough.
 */
export async function isLaptop() {
  const host = ((await headers()).get('host') ?? '').toLowerCase()
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false
  if (process.env.NODE_ENV !== 'production') return true
  return (await cookies()).get(LAPTOP_COOKIE)?.value === laptopKey()
}
