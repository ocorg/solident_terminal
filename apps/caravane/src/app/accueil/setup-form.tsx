'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { setupCaravan, setupDemo } from '../actions'

/** First setup of the day, on the laptop. */
export function SetupForm() {
  const router = useRouter()
  const [f, setF] = useState({ dayDate: '', place: '', dayPin: '', coordPin: '', wifiSsid: '', wifiPassword: '' })
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (f.dayPin.length < 4) return void toast.error('Le code du jour doit avoir au moins 4 chiffres.')
    if (f.coordPin.length < 6) return void toast.error('Le code coordinateur doit avoir au moins 6 chiffres.')
    setBusy(true)
    const res = await setupCaravan(f)
    setBusy(false)
    if (res.status === 'error') return void toast.error(res.message)
    toast.success('Caravane Solident créée')
    router.refresh()
  }

  return (
    <>
      <form onSubmit={submit} className="card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="s-place" hint="Le nom de l’opération est toujours « Caravane Solident ».">
              Lieu
            </Label>
            <input id="s-place" className="field" value={f.place} onChange={set('place')} placeholder="Ex. Douar Oulad Ouchih, Ksar El Kébir" required minLength={2} />
          </div>
          <div>
            <Label htmlFor="s-date" hint="Plusieurs jours : la caravane reste ouverte jusqu’à « Clôturer la journée ».">
              Premier jour
            </Label>
            <input id="s-date" type="date" className="field" value={f.dayDate} onChange={set('dayDate')} required />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="s-day" hint="Donné à toute l’équipe. 4 à 8 chiffres.">
              Code du jour
            </Label>
            <input
              id="s-day"
              className="field"
              inputMode="numeric"
              autoComplete="off"
              value={f.dayPin}
              onChange={(e) => setF({ ...f, dayPin: e.target.value.replace(/\D/g, '').slice(0, 8) })}
              required
            />
          </div>
          <div>
            <Label htmlFor="s-coord" hint="Coordination seulement : réglages, export, effacement. 6 à 8 chiffres.">
              Code coordinateur
            </Label>
            <input
              id="s-coord"
              className="field"
              inputMode="numeric"
              autoComplete="off"
              value={f.coordPin}
              onChange={(e) => setF({ ...f, coordPin: e.target.value.replace(/\D/g, '').slice(0, 8) })}
              required
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="s-ssid" hint="Pour le QR code « Rejoindre le Wi-Fi ».">
              Nom du Wi-Fi (routeur)
            </Label>
            <input id="s-ssid" className="field" value={f.wifiSsid} onChange={set('wifiSsid')} autoComplete="off" />
          </div>
          <div>
            <Label htmlFor="s-wifi">Mot de passe du Wi-Fi</Label>
            <input id="s-wifi" className="field" value={f.wifiPassword} onChange={set('wifiPassword')} autoComplete="off" />
          </div>
        </div>
        <p className="text-sm text-ink-600">Tout sera effacé automatiquement 48 h après la date de la caravane.</p>
        <div className="flex justify-end border-t border-navy-100 pt-4">
          <Btn type="submit" variant="primary" size="lg" busy={busy}>
            Créer la caravane
          </Btn>
        </div>
      </form>
      <DemoCard />
    </>
  )
}

/** Try the app with fake patients before the real day. */
function DemoCard() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <div className="mt-6 rounded-[12px] border border-dashed border-navy-100 p-5">
      <p className="font-semibold">Juste pour essayer ?</p>
      <p className="mt-1 text-sm text-ink-600">
        Crée une caravane de démonstration avec 300 patients fictifs à toutes les étapes et une liste d’éligibilité de 400 personnes. Code du jour <b>1234</b>, code coordinateur <b>123456</b>. À
        effacer ensuite en bas de Coordination → « Effacer les données ».
      </p>
      <Btn
        variant="secondary"
        className="mt-3"
        busy={busy}
        onClick={async () => {
          setBusy(true)
          const res = await setupDemo()
          setBusy(false)
          if (res.status === 'error') return void toast.error(res.message)
          toast.success('Démonstration prête')
          router.refresh()
        }}
      >
        Lancer la démonstration
      </Btn>
    </div>
  )
}
