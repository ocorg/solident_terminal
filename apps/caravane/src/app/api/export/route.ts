import { NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { computeStats, statsCsv } from '@/lib/stats'

// "Exporter les totaux anonymes": a CSV file for Excel (coordinator PIN only). No names, no CIN.
export const dynamic = 'force-dynamic'

export async function GET() {
  const s = await getSession()
  if (!s?.coord) return NextResponse.json({ error: 'coord' }, { status: 403 })
  const stats = computeStats()
  const date = stats.caravan?.date ?? new Date().toISOString().slice(0, 10)
  return new NextResponse(statsCsv(stats), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="caravane-totaux-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
