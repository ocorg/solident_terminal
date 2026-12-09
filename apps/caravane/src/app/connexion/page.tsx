import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { getCaravan } from '@/lib/db'
import { PinPad } from './pin-pad'
import { APP_NAME } from '@/lib/defaults'

export const metadata: Metadata = { title: 'Code du jour' }
export const dynamic = 'force-dynamic'

export default async function ConnexionPage() {
  const caravan = getCaravan()
  if (caravan && (await getSession())) redirect('/')
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-6">
      <p className="text-center text-sm font-semibold uppercase tracking-wide text-gold-700">Association Solident</p>
      <h1 className="text-center font-heading text-3xl font-bold">{APP_NAME}</h1>
      {caravan?.place && <p className="text-center text-ink-600">{caravan.place}</p>}
      {caravan ? (
        <>
          <p className="mb-6 mt-1 text-center text-ink-600">Entrez le code du jour.</p>
          <PinPad />
        </>
      ) : (
        <p className="mt-4 text-center text-ink-600">La caravane n’est pas encore configurée. Ouvrez l’accueil sur l’ordinateur.</p>
      )}
    </main>
  )
}
