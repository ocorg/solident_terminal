import type { Metadata } from 'next'
import { requireSession } from '@/lib/auth'
import { getCaravan } from '@/lib/db'
import { ConnectionBanner } from '@/components/connection'
import { changeStation } from '../actions'
import { Board } from './board'
import { Cloture } from './cloture'
import { APP_NAME } from '@/lib/defaults'

export const metadata: Metadata = { title: 'Coordination' }
export const dynamic = 'force-dynamic'

export default async function CoordinationPage() {
  await requireSession({ coord: true })
  const c = getCaravan()!
  return (
    <>
      <ConnectionBanner />
      <header className="flex items-center justify-between gap-3 bg-navy-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-xs text-white/70">
            {APP_NAME}
            {c.place ? ` · ${c.place}` : ''}
          </p>
          <p className="font-heading text-lg font-bold">Coordination</p>
        </div>
        <form action={changeStation}>
          <button type="submit" className="min-h-10 rounded-[10px] bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
            Changer de poste
          </button>
        </form>
      </header>
      <main className="mx-auto max-w-5xl space-y-8 p-5">
        <Board />
        <Cloture closedAt={c.status === 'cloturee' ? (c.closed_at ?? c.auto_wipe_at) : null} wipeAt={c.auto_wipe_at} />
      </main>
    </>
  )
}
