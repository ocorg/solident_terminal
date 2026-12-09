'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { call } from '@/components/station-kit'
import { closeDay, reopenDay, wipeDay } from './actions'

const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Casablanca' })

/** End of the caravan: close it, export the anonymous totals, then erase everything. */
export function Cloture({ closedAt, wipeAt }: { closedAt: string | null; wipeAt: string }) {
  const router = useRouter()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)

  async function closeOrReopen(fn: typeof closeDay, done: string) {
    setBusy('close')
    const r = await call(fn)
    setBusy(null)
    setConfirmClose(false)
    if (r === null) return
    toast.success(done)
    router.refresh()
  }

  return (
    <section className="space-y-4 border-t-2 border-navy-100 pt-8">
      <h2 className="font-heading text-xl font-bold">Fin de la caravane</h2>

      <div className={`card space-y-3 p-4 ${closedAt ? 'border-s-4 border-success' : ''}`}>
        <p className="font-semibold">1. Clôturer la journée</p>
        {closedAt ? (
          <>
            <p className="text-sm">
              <b>Journée clôturée</b> le {when(closedAt)}. Les téléphones ne peuvent plus rien enregistrer. Effacement automatique le {when(wipeAt)}.
            </p>
            <Btn variant="quiet" size="sm" busy={busy === 'close'} onClick={() => closeOrReopen(reopenDay, 'Caravane rouverte')}>
              Rouvrir la caravane (clôturée par erreur)
            </Btn>
          </>
        ) : (
          <>
            <p className="text-sm text-ink-600">
              Quand le dernier patient est parti. Une caravane de plusieurs jours reste ouverte d’un jour à l’autre : clôturez seulement à la fin du dernier jour. Après la clôture, les téléphones ne
              peuvent plus rien enregistrer et tout est effacé automatiquement 48 h plus tard. Sans clôture, l’effacement automatique a lieu le {when(wipeAt)}.
            </p>
            {confirmClose ? (
              <div className="flex flex-wrap gap-2">
                <Btn variant="quiet" onClick={() => setConfirmClose(false)}>
                  Annuler
                </Btn>
                <Btn variant="primary" busy={busy === 'close'} onClick={() => closeOrReopen(closeDay, 'Journée clôturée')}>
                  Oui, clôturer maintenant
                </Btn>
              </div>
            ) : (
              <Btn variant="primary" onClick={() => setConfirmClose(true)}>
                Clôturer la journée
              </Btn>
            )}
          </>
        )}
      </div>

      <div className="card space-y-3 p-4">
        <p className="font-semibold">2. Exporter les totaux anonymes</p>
        <p className="text-sm text-ink-600">
          Chiffres seulement : patients par âge et sexe, vus par spécialité, actes, lunettes, paniers, temps d’attente. Aucun nom, aucune CIN. Le fichier arrive dans le dossier « Téléchargements » de
          l’appareil : copiez-le sur une clé USB avant d’effacer.
        </p>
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
        <p className="font-semibold">3. Effacer les données</p>
        <p className="text-sm text-ink-600">Supprime tout : patients, liste d’éligibilité, réglages, codes. Les téléphones sont déconnectés. Impossible à annuler : exportez les totaux avant.</p>
        <div>
          <Label htmlFor="wipe">Tapez EFFACER pour confirmer</Label>
          <input id="wipe" className="field max-w-xs uppercase" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" data-no-guard />
        </div>
        <Btn
          variant="danger"
          busy={busy === 'wipe'}
          disabled={text.trim().toUpperCase() !== 'EFFACER'}
          onClick={async () => {
            setBusy('wipe')
            const ok = await call(() => wipeDay({ confirm: text }))
            setBusy(null)
            if (!ok) return
            toast.success('Données effacées')
            // Full reload on purpose: the caravan, the session and every cached screen are gone.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.href = '/'
          }}
        >
          Effacer les données
        </Btn>
      </div>
    </section>
  )
}
