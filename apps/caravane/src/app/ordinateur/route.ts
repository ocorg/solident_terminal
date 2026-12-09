import { NextResponse, type NextRequest } from 'next/server'
import { LAPTOP_COOKIE } from '@/lib/auth'
import { laptopKey } from '@/lib/db'

// Opened by the launcher on the laptop (/ordinateur?cle=…): marks this browser as the laptop.
// The key is in data/ordinateur.key, which phones cannot read.
export const dynamic = 'force-dynamic'

export function GET(req: NextRequest) {
  const url = new URL(req.url)
  const host = (req.headers.get('host') ?? '').toLowerCase()
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)
  const res = NextResponse.redirect(new URL('/accueil', `http://${host || 'localhost'}`))
  if (local && url.searchParams.get('cle') === laptopKey()) {
    res.cookies.set(LAPTOP_COOKIE, laptopKey(), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 })
  }
  return res
}
