'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { call } from '@/components/station-kit'
import { wipeDay } from './actions'

/** End of the day: anonymous totals (file + printable page), then erase everything. */
export function Cloture() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <section className="space-y-4 border-t-2 border-navy-100 pt-8">
      <h2 className="font-heading text-xl font-bold">Clôture de la journée</h2>

      <div className="card space-y-3 p-4">
        <p className="font-semibold">1. Exporter les totaux anonymes</p>
        <p className="text-sm text-ink-600">Chiffres seulement : patients par âge et sexe, vus par spécialité, actes, lunettes, paniers, temps d’attente. Aucun nom, aucune CIN.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/api/export" download className="btn btn-primary">
            Télécharger le fichier (Excel)
          </a>
          <a href="/coordination/resume" target="_blank" rel="noopener" className="btn btn-ghost">
            Page à imprimer
          </a>
        </div>
      </div>

      <div className="card space-y-3 border-s-4 border-danger p-4">
        <p className="font-semibold">2. Effacer la journée</p>
        <p className="text-sm text-ink-600">
          Supprime tout : patients, liste d’éligibilité, réglages, codes. Les téléphones sont déconnectés. Impossible à annuler : exportez les totaux avant. Sans action, tout est effacé automatiquement 48 h après la caravane.
        </p>
        <div>
          <Label htmlFor="wipe">Tapez EFFACER pour confirmer</Label>
          <input id="wipe" className="field max-w-xs uppercase" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" data-no-guard />
        </div>
        <Btn
          variant="danger"
          busy={busy}
          disabled={text.trim().toUpperCase() !== 'EFFACER'}
          onClick={async () => {
            setBusy(true)
            const ok = await call(() => wipeDay({ confirm: text }))
            setBusy(false)
            if (!ok) return
            toast.success('Journée effacée')
            // Full reload on purpose: the day, the session and every cached screen are gone.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.href = '/'
          }}
        >
          Effacer la journée
        </Btn>
      </div>
    </section>
  )
}
