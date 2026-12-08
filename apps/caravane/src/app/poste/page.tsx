import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireSession, STATION_LABEL } from '@/lib/auth'
import { db, getCaravan } from '@/lib/db'
import { ConnectionBanner } from '@/components/connection'
import { changeStation } from '../actions'

export const metadata: Metadata = { title: 'Poste' }
export const dynamic = 'force-dynamic'

/** The phone's station screen. Phase 1: header + placeholder (the station screens come in phase 2). */
export default async function PostePage() {
  const s = await requireSession()
  if (!s.station) redirect('/station')
  if (s.station === 'preparation') redirect('/preparation')
  const caravan = getCaravan()!
  const specialty = s.specialty_id ? (db().prepare('SELECT name, room FROM specialty WHERE id = ?').get(s.specialty_id) as { name: string; room: string } | undefined) : undefined

  return (
    <>
      <ConnectionBanner />
      <header className="flex items-center justify-between gap-3 bg-navy-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-xs text-white/70">{caravan.name}</p>
          <p className="truncate font-heading text-lg font-bold">
            {specialty ? `${specialty.name}${specialty.room ? ` · ${specialty.room}` : ''}` : STATION_LABEL[s.station]}
          </p>
        </div>
        <form action={changeStation}>
          <button type="submit" className="min-h-10 rounded-[10px] bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
            Changer de poste
          </button>
        </form>
      </header>
      <main className="mx-auto max-w-lg p-5">
        <div className="card p-6 text-center">
          <p className="font-heading text-xl font-bold">Poste prêt</p>
          <p className="mt-1 text-ink-600">L’écran « {STATION_LABEL[s.station]} » arrive dans la phase 2. Pour l’instant, vous pouvez tester la connexion.</p>
          <Link href="/test" className="btn btn-primary mt-4">
            Tester la connexion
          </Link>
        </div>
      </main>
    </>
  )
}
