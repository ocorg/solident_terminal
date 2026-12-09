import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { dayId } from '@/lib/db'

// Heartbeat for phones: tiny answer, never cached. It also marks the phone as connected (every
// station, even those with no queue to poll: Inscription, Orientation).
export const dynamic = 'force-dynamic'

export async function GET() {
  await getSession()
  return NextResponse.json({ ok: true, dayId: dayId(), t: Date.now() }, { headers: { 'Cache-Control': 'no-store' } })
}
