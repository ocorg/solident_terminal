import type { Metadata } from 'next'
import { ConnectionTest } from './connection-test'

export const metadata: Metadata = { title: 'Test de connexion' }

/** Open on each phone before the day starts: 20 round trips to the laptop, with timings. */
export default function TestPage() {
  return (
    <main className="mx-auto max-w-md p-5">
      <h1 className="font-heading text-3xl font-bold">Test de connexion</h1>
      <p className="mt-1 text-ink-600">Vérifie que ce téléphone parle bien à l’ordinateur de la caravane.</p>
      <div className="mt-5">
        <ConnectionTest />
      </div>
    </main>
  )
}
