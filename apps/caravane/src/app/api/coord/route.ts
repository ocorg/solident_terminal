import { NextResponse, type NextRequest } from 'next/server'
import { getSession } from '@/lib/auth'
import { liveBoard } from '@/lib/coord'
import { rev } from '@/lib/db'

// Live coordination board (coordinator PIN only), polled every 3 s. Waiting times move even when
// nothing changes, so the board is also resent at least every 30 s.
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const s = await getSession()
  if (!s?.coord) return NextResponse.json({ error: 'coord' }, { status: 403 })
  const url = new URL(req.url)
  const current = rev()
  const tick = Math.floor(Date.now() / 30_000)
  const tag = `${current}.${tick}`
  if (url.searchParams.get('rev') === tag) return new NextResponse(null, { status: 204 })
  return NextResponse.json({ rev: tag, ...liveBoard() }, { headers: { 'Cache-Control': 'no-store' } })
}
