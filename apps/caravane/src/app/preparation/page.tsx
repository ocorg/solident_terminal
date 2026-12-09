import type { Metadata } from 'next'
import Link from 'next/link'
import { requireSession } from '@/lib/auth'
import { getCaravan, listReadings, listSpecialties } from '@/lib/db'
import { ConnectionBanner } from '@/components/connection'
import { changeStation } from '../actions'
import { InfoForm, PinForm, ReadingList, SpecialtyList } from './editors'
import { APP_NAME } from '@/lib/defaults'

export const metadata: Metadata = { title: 'Préparation' }
export const dynamic = 'force-dynamic'

export default async function PreparationPage() {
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
          <p className="font-heading text-lg font-bold">Préparation</p>
        </div>
        <form action={changeStation}>
          <button type="submit" className="min-h-10 rounded-[10px] bg-white/10 px-3 text-sm font-semibold hover:bg-white/20">
            Changer de poste
          </button>
        </form>
      </header>
      <main className="mx-auto max-w-3xl space-y-8 p-5">
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">La caravane</h2>
          <InfoForm initial={{ dayDate: c.day_date, place: c.place, wifiSsid: c.wifi_ssid, wifiPassword: c.wifi_password }} />
          <p className="text-sm text-ink-600">
            Effacement automatique prévu le <strong>{new Date(c.auto_wipe_at).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short' })}</strong>.
          </p>
        </section>
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">Spécialités et salles</h2>
          <p className="text-sm text-ink-600">L’ordre sert à l’affichage. « Toujours en dernier » : la salle passe après toutes les autres (ex. opticiens).</p>
          <SpecialtyList items={listSpecialties()} />
        </section>
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">Mesures de la Zone A</h2>
          <SpecialReadingNote />
          <ReadingList items={listReadings()} />
        </section>
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">Codes</h2>
          <PinForm />
        </section>
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">Kit papier (Plan B)</h2>
          <p className="text-sm text-ink-600">
            Fiches patient, registre d’inscription, feuilles de salle et liste d’éligibilité à cocher, générés à partir de ces réglages. À imprimer avant la caravane : ils servent aussi de secours si
            l’ordinateur tombe en panne.
          </p>
          <Link href="/imprimer" className="btn btn-primary">
            Préparer le kit papier
          </Link>
        </section>
        <p className="text-center">
          <Link href="/test" className="text-sm font-semibold text-navy-700 underline">
            Tester la connexion de ce téléphone
          </Link>
        </p>
      </main>
    </>
  )
}

function SpecialReadingNote() {
  return <p className="text-sm text-ink-600">« Paire » = deux nombres séparés par / (ex. tension 12/8). Une mesure désactivée n’est plus proposée en Zone A.</p>
}
