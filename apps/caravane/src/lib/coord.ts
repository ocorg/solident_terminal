import 'server-only'
import { all, get } from './db'
import { STATION_LABEL, type Station } from './auth'

// Live view for the coordination: where people are, which rooms are blocked, who waits too long.

export const STUCK_MIN = 45 // waiting longer than this = shown in "Bloqués"
const BOTTLENECK_MIN = 40 // oldest wait in a queue above this = bottleneck

const since = (iso: string | null, now: number) => (iso ? Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000)) : null)
const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null)

export type Board = ReturnType<typeof liveBoard>

export function liveBoard() {
  const now = Date.now()
  const hourAgo = new Date(now - 3600_000).toISOString()

  const st = Object.fromEntries(all<{ status: string; n: number }>('SELECT status, COUNT(*) n FROM patient GROUP BY status').map((r) => [r.status, r.n])) as Record<string, number>
  const baskets = get<{ total: number; given: number }>('SELECT COUNT(*) total, COALESCE(SUM(basket_given), 0) given FROM eligibility')!
  const stages = {
    total: Object.values(st).reduce((s, n) => s + n, 0),
    attenteA: st.attente_a ?? 0,
    zoneA: st.zone_a ?? 0,
    zoneB: st.zone_b ?? 0,
    termine: st.termine ?? 0,
    parti: st.parti ?? 0,
    basketsGiven: baskets.given,
    basketsList: baskets.total,
  }

  const phones = all<{ station: Station | null; specialty_id: number | null; n: number }>(
    "SELECT station, specialty_id, COUNT(*) n FROM session WHERE last_seen > strftime('%Y-%m-%dT%H:%M:%fZ','now','-60 seconds') GROUP BY station, specialty_id",
  )

  // Zone A
  const oldestA = get<{ t: string | null }>("SELECT MIN(created_at) t FROM patient WHERE status = 'attente_a'")!.t
  const recentA = all<{ a: string; b: string }>('SELECT p.created_at a, v.created_at b FROM area_a_visit v JOIN patient p ON p.id = v.patient_id WHERE v.created_at > ?', hourAgo)
  const zoneA = {
    name: 'Zone A',
    room: '',
    waiting: stages.attenteA,
    inRoom: stages.zoneA,
    done: get<{ n: number }>('SELECT COUNT(*) n FROM area_a_visit')!.n,
    avgWait: avg(recentA.map((r) => (new Date(r.b).getTime() - new Date(r.a).getTime()) / 60_000)),
    oldest: since(oldestA, now),
    phones: phones.filter((p) => p.station === 'zone_a').reduce((s, p) => s + p.n, 0),
    bottleneck: false,
  }

  // Specialty rooms
  const specs = all<{ id: number; name: string; room: string }>('SELECT id, name, room FROM specialty WHERE active = 1 ORDER BY sort, id')
  const counts = all<{ specialty_id: number; status: string; n: number; oldest: string | null }>(
    "SELECT specialty_id, status, COUNT(*) n, MIN(queued_at) oldest FROM referral WHERE status IN ('en_file','en_consultation','fait') GROUP BY specialty_id, status",
  )
  const waits = all<{ specialty_id: number; q: string; c: string }>('SELECT specialty_id, queued_at q, called_at c FROM referral WHERE called_at > ? AND queued_at IS NOT NULL', hourAgo)
  const rooms = specs.map((s) => {
    const c = (status: string) => counts.find((x) => x.specialty_id === s.id && x.status === status)
    const w = waits.filter((x) => x.specialty_id === s.id).map((x) => (new Date(x.c).getTime() - new Date(x.q).getTime()) / 60_000)
    return {
      id: s.id,
      name: s.name,
      room: s.room,
      waiting: c('en_file')?.n ?? 0,
      inRoom: c('en_consultation')?.n ?? 0,
      done: c('fait')?.n ?? 0,
      avgWait: avg(w.filter((x) => x >= 0)),
      oldest: since(c('en_file')?.oldest ?? null, now),
      phones: phones.filter((p) => p.station === 'specialite' && p.specialty_id === s.id).reduce((n, p) => n + p.n, 0),
      bottleneck: false,
    }
  })
  const all_ = [zoneA, ...rooms]
  const maxWaiting = Math.max(0, ...all_.map((r) => r.waiting))
  for (const r of all_) r.bottleneck = (r.waiting >= 5 && r.waiting === maxWaiting) || (r.oldest ?? 0) >= BOTTLENECK_MIN

  // Called but absent, still in a queue (Zone A or a room)
  const absents = [
    ...all<{ number: number; absences: number; created_at: string }>("SELECT number, a_absences AS absences, created_at FROM patient WHERE status = 'attente_a' AND a_absences > 0").map((a) => ({
      number: a.number,
      where: 'Zone A',
      absences: a.absences,
      minutes: since(a.created_at, now),
    })),
    ...all<{ number: number; name: string; absences: number; queued_at: string }>(
      "SELECT p.number, s.name, r.absences, r.queued_at FROM referral r JOIN patient p ON p.id = r.patient_id JOIN specialty s ON s.id = r.specialty_id WHERE r.status = 'en_file' AND r.absences > 0",
    ).map((a) => ({ number: a.number, where: a.name, absences: a.absences, minutes: since(a.queued_at, now) })),
  ].sort((a, b) => b.absences - a.absences || a.number - b.number)

  // Waiting too long (same place for more than STUCK_MIN minutes)
  const limit = new Date(now - STUCK_MIN * 60_000).toISOString()
  const stuck = [
    ...all<{ number: number; t: string }>("SELECT number, created_at t FROM patient WHERE status = 'attente_a' AND created_at < ?", limit).map((x) => ({
      number: x.number,
      where: 'Attente Zone A',
      t: x.t,
    })),
    ...all<{ number: number; name: string; t: string }>(
      "SELECT p.number, s.name, r.queued_at t FROM referral r JOIN patient p ON p.id = r.patient_id JOIN specialty s ON s.id = r.specialty_id WHERE r.status = 'en_file' AND r.queued_at < ?",
      limit,
    ).map((x) => ({ number: x.number, where: `File ${x.name}`, t: x.t })),
    ...all<{ number: number; name: string; t: string }>(
      "SELECT p.number, s.name, r.called_at t FROM referral r JOIN patient p ON p.id = r.patient_id JOIN specialty s ON s.id = r.specialty_id WHERE r.status = 'en_consultation' AND r.called_at < ?",
      limit,
    ).map((x) => ({ number: x.number, where: `En consultation ${x.name}`, t: x.t })),
  ]
    .map((x) => ({ number: x.number, where: x.where, minutes: since(x.t, now)! }))
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 30)

  const phonesByStation = Object.entries(
    phones.reduce<Record<string, number>>((acc, p) => {
      const label = p.station ? STATION_LABEL[p.station] : 'Choix du poste'
      acc[label] = (acc[label] ?? 0) + p.n
      return acc
    }, {}),
  ).map(([label, n]) => ({ label, n }))

  return { stages, rooms: all_, absents, stuck, phones: phonesByStation }
}
