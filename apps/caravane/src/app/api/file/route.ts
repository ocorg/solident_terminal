import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/auth'
import { all, get, rev, settingsRev } from '@/lib/db'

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
  const settings = settingsRev() // rooms / readings changed in Préparation → the phone reloads its screen
  if (kind === 'zone_a') {
    // Absents sent to the end of the queue have an a_rank (see zoneAAbsent).
    const waiting = all<{ number: number; absences: number }>("SELECT number, a_absences AS absences FROM patient WHERE status = 'attente_a' ORDER BY COALESCE(a_rank, number), number LIMIT 12")
    const count = get<{ n: number }>("SELECT COUNT(*) n FROM patient WHERE status = 'attente_a'")!.n
    const inZone = get<{ n: number }>("SELECT COUNT(*) n FROM patient WHERE status = 'zone_a'")!.n
    const mine = get<{ id: number }>("SELECT id FROM patient WHERE status = 'zone_a' AND claimed_by = ?", s.token)
    return NextResponse.json({ rev: current, settings, count, inZone, next: waiting, mine: mine?.id ?? null }, { headers: { 'Cache-Control': 'no-store' } })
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
      { rev: current, settings, count, inRoom, done, next: waiting, mine: mine ? { referralId: mine.id, patientId: mine.patient_id } : null },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  }
  if (kind === 'liste') {
    // Eligibility list: totals + lines typed per page (to tick off the paper list).
    const totals = get<{ total: number; given: number; seul: number }>(
      'SELECT COUNT(*) total, COALESCE(SUM(basket_given), 0) given, COALESCE(SUM(CASE WHEN basket_given = 1 AND patient_id IS NULL THEN 1 ELSE 0 END), 0) seul FROM eligibility',
    )!
    const pages = all<{ page: number | null; count: number; maxLine: number | null }>('SELECT page, COUNT(*) count, MAX(line) maxLine FROM eligibility GROUP BY page ORDER BY page')
    return NextResponse.json({ rev: current, ...totals, pages }, { headers: { 'Cache-Control': 'no-store' } })
  }
  return NextResponse.json({ error: 'kind' }, { status: 400 })
}
