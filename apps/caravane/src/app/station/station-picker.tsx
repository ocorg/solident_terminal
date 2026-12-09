'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { chooseStation, elevate, logout } from '../actions'
import { PinPad } from '../connexion/pin-pad'

type St = 'inscription' | 'zone_a' | 'specialite' | 'orientation' | 'sortie' | 'eligibilite' | 'coordination' | 'preparation'

const STATIONS: { key: St; title: string; hint: string; coord?: boolean }[] = [
  { key: 'inscription', title: 'Inscription', hint: 'Enregistrer les arrivées, donner le numéro' },
  { key: 'zone_a', title: 'Zone A · Généralistes', hint: 'Mesures, plainte, spécialistes à voir' },
  { key: 'specialite', title: 'Spécialité (salle)', hint: 'Dentiste, opticien, pédiatre…' },
  { key: 'orientation', title: 'Orientation', hint: 'Bénévoles : où envoyer ce patient ?' },
  { key: 'sortie', title: 'Sortie', hint: 'Fin du parcours et bon de panier' },
  { key: 'eligibilite', title: 'Saisie liste d’éligibilité', hint: 'La veille : taper la liste du bureau' },
  { key: 'coordination', title: 'Coordination', hint: 'Files, temps d’attente, recherche', coord: true },
  { key: 'preparation', title: 'Préparation', hint: 'Spécialités, salles, mesures, codes', coord: true },
]

export function StationPicker({
  coord,
  specialties,
  current,
}: {
  coord: boolean
  specialties: { id: number; name: string; room: string }[]
  current: { station: string | null; specialtyId: number | null; label: string }
}) {
  const router = useRouter()
  const [station, setStation] = useState<St | null>((current.station as St) ?? null)
  const [specialtyId, setSpecialtyId] = useState<number | null>(current.specialtyId)
  const [label, setLabel] = useState(current.label)
  const [busy, setBusy] = useState(false)
  const [askCoord, setAskCoord] = useState(false)
  // Coordinator access, kept locally as soon as the code is accepted (no wait for the page refresh).
  const [isCoord, setIsCoord] = useState(coord)

  function pick(s: (typeof STATIONS)[number]) {
    if (s.coord && !isCoord) {
      setAskCoord(true)
      setStation(s.key)
      return
    }
    setStation(s.key)
  }

  async function confirm() {
    if (!station) return
    setBusy(true)
    const res = await chooseStation({ station, specialtyId: station === 'specialite' ? specialtyId : null, label })
    setBusy(false)
    if (res.status === 'error') return void toast.error(res.message)
    router.replace(station === 'preparation' ? '/preparation' : station === 'coordination' ? '/coordination' : '/poste')
  }

  if (askCoord)
    return (
      <div className="space-y-4">
        <p className="text-ink-600">Ce poste est réservé à la coordination. Entrez le code coordinateur.</p>
        <PinPad
          label="Vérifier"
          onSubmit={async (pin) => {
            const res = await elevate({ pin })
            if (res.status === 'error') {
              toast.error(res.message)
              return false
            }
            toast.success('Accès coordination activé')
            setIsCoord(true)
            setAskCoord(false)
            router.refresh()
            return true
          }}
        />
        <Btn variant="quiet" className="w-full" onClick={() => setAskCoord(false)}>
          Retour
        </Btn>
      </div>
    )

  return (
    <div className="space-y-4">
      <ul className="grid gap-2">
        {STATIONS.map((s) => (
          <li key={s.key}>
            <button
              type="button"
              onClick={() => pick(s)}
              aria-pressed={station === s.key}
              className={`flex w-full items-center gap-3 rounded-[12px] border-2 bg-white px-4 py-3 text-start transition active:scale-[0.99] ${station === s.key ? 'border-navy-700 shadow-card' : 'border-transparent shadow-sm hover:border-navy-100'}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-heading text-lg font-bold">{s.title}</span>
                <span className="block text-sm text-ink-600">{s.hint}</span>
              </span>
              {s.coord && !isCoord && <span className="rounded-[4px] bg-gold-100 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-gold-700">Code coord.</span>}
            </button>
          </li>
        ))}
      </ul>

      {station === 'specialite' && (
        <div className="card p-4">
          <Label htmlFor="sp">Quelle spécialité dans cette salle ?</Label>
          <select id="sp" className="field" value={specialtyId ?? ''} onChange={(e) => setSpecialtyId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Choisir…</option>
            {specialties.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.room ? ` · ${s.room}` : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      {station && station !== 'preparation' && (
        <div className="card p-4">
          <Label htmlFor="lbl" hint="Facultatif. Aide la coordination à savoir qui est sur quel téléphone.">
            Votre nom ou n° de poste
          </Label>
          <input id="lbl" className="field" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={40} placeholder="Ex. Dr Amal, Poste 2" />
        </div>
      )}

      <Btn variant="primary" size="xl" className="w-full" busy={busy} disabled={!station || (station === 'specialite' && !specialtyId)} onClick={confirm}>
        Commencer
      </Btn>
      <form action={logout} className="text-center">
        <button type="submit" className="min-h-11 px-4 text-sm font-semibold text-ink-600 hover:text-navy-900">
          Se déconnecter de ce téléphone
        </button>
      </form>
    </div>
  )
}
