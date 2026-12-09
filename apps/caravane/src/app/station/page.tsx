import type { Metadata } from 'next'
import { requireSession } from '@/lib/auth'
import { getCaravan, listSpecialties } from '@/lib/db'
import { ConnectionBanner } from '@/components/connection'
import { StationPicker } from './station-picker'
import { APP_NAME } from '@/lib/defaults'

export const metadata: Metadata = { title: 'Choisir le poste' }
export const dynamic = 'force-dynamic'

export default async function StationPage({ searchParams }: { searchParams: Promise<{ refus?: string }> }) {
  const s = await requireSession()
  const caravan = getCaravan()!
  const specialties = listSpecialties()
    .filter((x) => x.active)
    .map((x) => ({ id: x.id, name: x.name, room: x.room }))
  const refused = (await searchParams).refus === 'coord'
  return (
    <>
      <ConnectionBanner />
      <main className="mx-auto max-w-lg p-5">
        <p className="text-sm font-semibold uppercase tracking-wide text-gold-700">
          {APP_NAME}
          {caravan.place ? ` · ${caravan.place}` : ''}
        </p>
        <h1 className="font-heading text-3xl font-bold">Quel est votre poste ?</h1>
        {refused && <p className="mt-2 rounded-[10px] border-s-4 border-danger bg-danger/10 px-3 py-2 text-sm text-danger">Ce poste demande le code coordinateur.</p>}
        <div className="mt-5">
          <StationPicker coord={s.coord} specialties={specialties} current={{ station: s.station, specialtyId: s.specialty_id, label: s.label }} />
        </div>
      </main>
    </>
  )
}
