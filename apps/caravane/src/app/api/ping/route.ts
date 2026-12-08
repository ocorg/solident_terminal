import { NextResponse } from 'next/server'
import { dayId } from '@/lib/db'

// Heartbeat for phones: tiny answer, never cached.
export const dynamic = 'force-dynamic'

export function GET() {
  return NextResponse.json({ ok: true, dayId: dayId(), t: Date.now() }, { headers: { 'Cache-Control': 'no-store' } })
}
