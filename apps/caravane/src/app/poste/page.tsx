import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireSession, STATION_LABEL } from '@/lib/auth'
import { getCaravan, listReadings, listSpecialties } from '@/lib/db'
import { ConnectionBanner } from '@/components/connection'
import { changeStation } from '../actions'
import { Eligibilite } from './eligibilite'
import { Inscription } from './inscription'
import { Orientation } from './orientation'
import { Sortie } from './sortie'
import { Specialite } from './specialite'
import { ZoneA } from './zone-a'
import { APP_NAME } from '@/lib/defaults'

export const metadata: Metadata = { title: 'Poste' }
export const dynamic = 'force-dynamic'

/** The phone's station screen: header + the screen of the chosen station. */
export default async function PostePage() {
  const s = await requireSession()
  if (!s.station) redirect('/station')
  if (s.station === 'preparation') redirect('/preparation')
  if (s.station === 'coordination') redirect('/coordination')
  const caravan = getCaravan()!
  const specialties = listSpecialties().filter((x) => x.active)
  const specialty = s.specialty_id ? specialties.find((x) => x.id === s.specialty_id) : undefined
  if (s.station === 'specialite' && !specialty) redirect('/station')

  let screen: React.ReactNode = null
  if (caravan.status === 'cloturee')
    screen = (
      <div className="card p-6 text-center">
        <p className="font-heading text-xl font-bold">Caravane clôturée</p>
        <p className="mt-1 text-ink-600">La coordination a clôturé la journée : plus rien ne peut être enregistré. Si c’est une erreur, elle peut rouvrir la caravane.</p>
      </div>
    )
  else if (s.station === 'inscription') screen = <Inscription />
  else if (s.station === 'zone_a')
    screen = (
      <ZoneA
        readings={listReadings()
          .filter((r) => r.active)
          .map((r) => ({ id: r.id, label: r.label, unit: r.unit, kind: r.kind }))}
        specialties={specialties.map((x) => ({ id: x.id, name: x.name, room: x.room, alwaysLast: !!x.always_last }))}
      />
    )
  else if (s.station === 'specialite' && specialty) screen = <Specialite key={specialty.id} spec={{ id: specialty.id, name: specialty.name, room: specialty.room, formType: specialty.form_type }} />
  else if (s.station === 'orientation') screen = <Orientation />
  else if (s.station === 'sortie') screen = <Sortie />
  else if (s.station === 'eligibilite') screen = <Eligibilite />

  return (
    <>
      <ConnectionBanner />
      <header className="flex items-center justify-between gap-3 bg-navy-900 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="truncate text-xs text-white/70">
            {APP_NAME}
            {caravan.place ? ` · ${caravan.place}` : ''}
          </p>
          <p className="truncate font-heading text-lg font-bold">{specialty ? `${specialty.name}${specialty.room ? ` · ${specialty.room}` : ''}` : STATION_LABEL[s.station]}</p>
        </div>
        <form action={changeStation}>
          <button type="submit" className="min-h-10 rounded-[10px] bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
            Changer de poste
          </button>
        </form>
      </header>
      <main className="mx-auto max-w-lg p-5">{screen}</main>
    </>
  )
}
