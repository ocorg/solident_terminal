import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/auth'
import { all, get, rev } from '@/lib/db'

// Queue state for a station, polled every 3 s. If nothing changed since the phone's last copy
// (same change counter), the answer is an empty 204: almost no traffic on the router.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const s = await getSession()
  if (!s) return NextResponse.json({ error: 'session' }, { status: 401 })
  const url = new URL(req.url)
  const current = rev()
  if (url.searchParams.get('rev') === String(current)) return new NextResponse(null, { status: 204 })

  const kind = url.searchParams.get('kind')
  if (kind === 'zone_a') {
    const waiting = all<{ number: number }>("SELECT number FROM patient WHERE status = 'attente_a' ORDER BY number LIMIT 12")
    const count = get<{ n: number }>("SELECT COUNT(*) n FROM patient WHERE status = 'attente_a'")!.n
    const inZone = get<{ n: number }>("SELECT COUNT(*) n FROM patient WHERE status = 'zone_a'")!.n
    const mine = get<{ id: number }>("SELECT id FROM patient WHERE status = 'zone_a' AND claimed_by = ?", s.token)
    return NextResponse.json({ rev: current, count, inZone, next: waiting.map((w) => w.number), mine: mine?.id ?? null }, { headers: { 'Cache-Control': 'no-store' } })
  }
  if (kind === 'salle') {
    const sid = Number(url.searchParams.get('id'))
    const waiting = all<{ number: number; absences: number }>(
      "SELECT p.number, r.absences FROM referral r JOIN patient p ON p.id = r.patient_id WHERE r.specialty_id = ? AND r.status = 'en_file' ORDER BY r.queued_at LIMIT 12",
      sid,
    )
    const count = get<{ n: number }>("SELECT COUNT(*) n FROM referral WHERE specialty_id = ? AND status = 'en_file'", sid)!.n
    const inRoom = get<{ n: number }>("SELECT COUNT(*) n FROM referral WHERE specialty_id = ? AND status = 'en_consultation'", sid)!.n
    const done = get<{ n: number }>("SELECT COUNT(*) n FROM referral WHERE specialty_id = ? AND status = 'fait'", sid)!.n
    const mine = get<{ id: number; patient_id: number }>("SELECT id, patient_id FROM referral WHERE specialty_id = ? AND status = 'en_consultation' AND claimed_by = ?", sid, s.token)
    return NextResponse.json(
      { rev: current, count, inRoom, done, next: waiting, mine: mine ? { referralId: mine.id, patientId: mine.patient_id } : null },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
  return NextResponse.json({ error: 'kind' }, { status: 400 })
}
