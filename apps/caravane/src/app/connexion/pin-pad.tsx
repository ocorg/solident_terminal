'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Spinner } from '@/components/ui'
import { login } from '../actions'

/** Big numeric keypad (works the same on every phone, no keyboard popping up). */
export function PinPad({ onSubmit, label = 'Valider' }: { onSubmit?: (pin: string) => Promise<boolean>; label?: string }) {
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (pin.length < 4) return void toast.error('Le code a au moins 4 chiffres.')
    setBusy(true)
    let success = false
    if (onSubmit) success = await onSubmit(pin)
    else {
      const res = await login({ pin })
      if (res.status === 'error') toast.error(res.message)
      else {
        success = true
        toast.success(res.data.coord ? 'Connecté (coordination)' : 'Connecté')
        router.replace('/station')
      }
    }
    setBusy(false)
    if (!success) setPin('')
  }

  const key = 'flex h-16 items-center justify-center rounded-[12px] bg-white font-heading text-2xl font-bold shadow-card transition active:scale-95 active:bg-navy-100 disabled:opacity-50'
  return (
    <div className="space-y-4">
      <div aria-live="polite" aria-label={`${pin.length} chiffres saisis`} className="flex h-14 items-center justify-center gap-3 rounded-[12px] bg-navy-100/60">
        {pin.length === 0 ? <span className="text-ink-600">— — — —</span> : pin.split('').map((_, i) => <span key={i} className="size-3.5 rounded-full bg-navy-700" />)}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} type="button" className={key} disabled={busy || pin.length >= 8} onClick={() => setPin(pin + d)}>
            {d}
          </button>
        ))}
        <button type="button" className={`${key} text-base text-ink-600`} disabled={busy || !pin} onClick={() => setPin('')}>
          Effacer
        </button>
        <button type="button" className={key} disabled={busy || pin.length >= 8} onClick={() => setPin(pin + '0')}>
          0
        </button>
        <button type="button" className={`${key} text-base text-ink-600`} disabled={busy || !pin} onClick={() => setPin(pin.slice(0, -1))} aria-label="Supprimer le dernier chiffre">
          ⌫
        </button>
      </div>
      <button
        type="button"
        onClick={submit}
        disabled={busy || pin.length < 4}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-[12px] bg-navy-700 font-heading text-lg font-bold text-white transition active:scale-[0.98] disabled:opacity-50"
      >
        {busy && <Spinner />} {label}
      </button>
    </div>
  )
}
