'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { ActionResult } from '@/lib/action'
import { LEAVE_REASONS } from '@/lib/defaults'
import type { PatientCard } from '@/lib/patients'
import type { Destination } from '@/lib/routing'
import { Btn, Spinner } from './ui'

// Shared building blocks of the station screens.

/** One-time key for a request (plain http: no crypto.randomUUID, so time + random is enough here). */
export const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`

/**
 * Calls a server action. Wi-Fi cut → the action throws: say so clearly, keep the typed data
 * (the caller keeps its draft), return null. Server refusal → its French message.
 */
export async function call<T>(fn: () => Promise<ActionResult<T>>): Promise<T | null> {
  try {
    const res = await fn()
    if (res.status === 'error') {
      toast.error(res.message)
      return null
    }
    return res.data
  } catch {
    toast.error('Pas de connexion avec l’ordinateur. Ce qui est saisi est gardé : réessayez dans un instant.')
    return null
  }
}

/** State kept in localStorage (survives Wi-Fi cuts and page reloads; erased after a wipe). */
export function useDraft<T>(name: string, initial: T) {
  const key = `caravane:draft:${name}`
  const [value, setValue] = useState<T>(initial)
  const loaded = useRef(false)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a saved draft once, after the static first render
      if (raw) setValue({ ...initial, ...(JSON.parse(raw) as T) })
    } catch {}
    loaded.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the draft name changes
  }, [key])
  const update = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
        try {
          localStorage.setItem(key, JSON.stringify(v))
        } catch {}
        return v
      })
    },
    [key],
  )
  const clear = useCallback(() => {
    try {
      localStorage.removeItem(key)
    } catch {}
    setValue(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial is a constant per screen
  }, [key])
  return [value, update, clear] as const
}

/**
 * Polls a station's queue every 3 s; the server answers "nothing new" (204) most of the time.
 * When the coordination changes the settings (rooms, readings), the screen reloads them.
 */
export function useQueue<T>(query: string, endpoint = '/api/file') {
  const router = useRouter()
  const [data, setData] = useState<T | null>(null)
  const rev = useRef<string>('')
  const settings = useRef<string | null>(null)
  const refresh = useCallback(
    async (force = false) => {
      if (document.visibilityState === 'hidden') return
      try {
        const res = await fetch(`${endpoint}?${query}${force || !rev.current ? '' : `&rev=${rev.current}`}`, { cache: 'no-store' })
        if (res.status === 204) return
        if (!res.ok) return
        const json = (await res.json()) as T & { rev: number; settings?: string }
        rev.current = String(json.rev)
        if (json.settings !== undefined) {
          if (settings.current !== null && settings.current !== json.settings) router.refresh()
          settings.current = json.settings
        }
        setData(json)
      } catch {}
    },
    [query, endpoint, router],
  )
  useEffect(() => {
    void refresh(true)
    const id = setInterval(() => void refresh(), 3000)
    const wake = () => document.visibilityState === 'visible' && void refresh(true)
    document.addEventListener('visibilitychange', wake)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [refresh])
  return { data, refresh: () => refresh(true) }
}

// ───────── patient search ─────────
type Found = { id: number; number: number; fullName: string; age: number | null; cin: string | null; status: string }

export function PatientSearch({ onPick, search, label = 'Trouver un patient' }: { onPick: (p: Found) => void; search: (q: string) => Promise<ActionResult<Found[]>>; label?: string }) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Found[] | null>(null)
  async function go(e: React.FormEvent) {
    e.preventDefault()
    if (!q.trim()) return
    setBusy(true)
    const r = await call(() => search(q))
    setBusy(false)
    if (!r) return
    if (r.length === 1 && /^\d+$/.test(q.trim())) {
      onPick(r[0]!)
      setQ('')
      setResults(null)
      return
    }
    setResults(r)
  }
  return (
    <div className="space-y-2">
      <form onSubmit={go} className="flex gap-2" data-no-guard>
        <input className="field flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, nom ou CIN" aria-label={label} autoComplete="off" enterKeyHint="search" />
        <Btn type="submit" variant="secondary" size="lg" busy={busy}>
          Chercher
        </Btn>
      </form>
      {results && (
        <ul className="card divide-y divide-navy-100 p-0">
          {results.length === 0 && <li className="p-3 text-sm text-ink-600">Aucun patient trouvé.</li>}
          {results.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="flex w-full items-center gap-3 px-3 py-3 text-start hover:bg-navy-100/40"
                onClick={() => {
                  onPick(p)
                  setResults(null)
                  setQ('')
                }}
              >
                <span className="w-14 shrink-0 text-center font-heading text-xl font-bold text-navy-700">{p.number}</span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.fullName}</span>
                  <span className="block text-xs text-ink-600">
                    {p.age !== null ? `${p.age} ans` : 'âge ?'}
                    {p.cin ? ` · ${p.cin}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ───────── patient display ─────────
export function PatientHeader({ p }: { p: PatientCard['patient'] }) {
  return (
    <div className="flex items-center gap-4">
      <span className="flex h-20 min-w-20 items-center justify-center rounded-[14px] bg-navy-700 px-3 font-heading text-4xl font-bold text-white">{p.number}</span>
      <div className="min-w-0">
        <p className="font-heading text-xl font-bold leading-tight">{p.full_name}</p>
        <p className="text-ink-600">
          {p.age !== null ? `${p.age} ans` : 'Âge non indiqué'}
          {p.sex ? ` · ${p.sex === 'F' ? 'Femme' : 'Homme'}` : ''}
          {p.cin ? ` · CIN ${p.cin}` : ''}
        </p>
      </div>
    </div>
  )
}

export function ZoneASummary({ card }: { card: PatientCard }) {
  if (!card.zoneA) return null
  const z = card.zoneA
  return (
    <section className="rounded-[12px] border-s-4 border-navy-700 bg-white p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Zone A{z.doctor ? ` · ${z.doctor}` : ''}</p>
      {z.readings.length > 0 && (
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {z.readings.map((r) => (
            <div key={r.id} className="flex justify-between gap-2 border-b border-navy-100 py-1">
              <dt className="text-ink-600">{r.label}</dt>
              <dd className="font-semibold">
                {r.value} {r.unit}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {z.complaint && (
        <p className="mt-2 text-sm">
          <span className="font-semibold">Plainte : </span>
          {z.complaint}
        </p>
      )}
      {z.note && (
        <p className="mt-1 text-sm">
          <span className="font-semibold">Note : </span>
          {z.note}
        </p>
      )}
    </section>
  )
}

/** Notes of the specialists already seen (same team, same day: useful medically). */
export function EarlierNotes({ card, exceptReferralId }: { card: PatientCard; exceptReferralId?: number }) {
  const done = card.referrals.filter((r) => r.status === 'fait' && r.id !== exceptReferralId)
  if (!done.length) return null
  return (
    <section className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Déjà vu</p>
      {done.map((r) => (
        <div key={r.id} className="rounded-[12px] border-s-4 border-success bg-white p-3 text-sm">
          <p className="font-semibold">
            {r.name}
            {r.doctor ? ` · ${r.doctor}` : ''}
          </p>
          <FormSummary form={r.form} />
          {r.note && <p className="mt-1">{r.note}</p>}
        </div>
      ))}
    </section>
  )
}

const FIELD_LABEL: Record<string, string> = {
  actes: 'Actes',
  dents: 'Dents',
  aOrienter: 'À orienter',
  acuiteOD: 'Acuité OD',
  acuiteOG: 'Acuité OG',
  corrOD: 'Correction OD',
  corrOG: 'Correction OG',
  addition: 'Addition',
  lunettes: 'Lunettes remises',
}
function FormSummary({ form }: { form: Record<string, unknown> | null }) {
  if (!form) return null
  const items = Object.entries(form).filter(([, v]) => v !== '' && v !== false && !(Array.isArray(v) && !v.length))
  if (!items.length) return null
  return (
    <p className="mt-1 text-ink-600">
      {items.map(([k, v], i) => (
        <span key={k}>
          {i > 0 && ' · '}
          {FIELD_LABEL[k] ?? k} : <span className="text-navy-900">{v === true ? 'oui' : Array.isArray(v) ? v.join(', ') : String(v)}</span>
        </span>
      ))}
    </p>
  )
}

/** Big "where to go now" panel, shown to the doctor or the guide after each step. */
export function DestinationPanel({ dest, number, onNext, nextLabel = 'Patient suivant' }: { dest: Destination; number?: number; onNext?: () => void; nextLabel?: string }) {
  return (
    <div className={`rounded-[16px] p-6 text-center ${dest.kind === 'sortie' ? 'bg-success text-white' : 'bg-gold-500 text-navy-900'}`} role="status">
      {number !== undefined && <p className="text-sm font-semibold opacity-80">Patient n° {number}</p>}
      <p className="text-sm font-semibold uppercase tracking-wide opacity-80">Envoyer le patient vers</p>
      {dest.kind === 'sortie' ? (
        <p className="mt-1 font-heading text-4xl font-bold">Sortie</p>
      ) : (
        <>
          <p className="mt-1 font-heading text-4xl font-bold leading-tight">{dest.room || dest.name}</p>
          <p className="text-lg font-semibold">{dest.name}</p>
          <p className="mt-1 text-sm opacity-80">{dest.ahead === 0 ? 'Personne avant lui' : `${dest.ahead} personne${dest.ahead > 1 ? 's' : ''} avant lui`}</p>
        </>
      )}
      {onNext && (
        <Btn variant="primary" size="xl" className="mt-5 w-full" onClick={onNext}>
          {nextLabel}
        </Btn>
      )}
    </div>
  )
}

/** "Quitte le parcours" with a reason (patient leaving early). */
export function LeaveRoute({ onLeave }: { onLeave: (reason: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<string>(LEAVE_REASONS[0])
  const [busy, setBusy] = useState(false)
  if (!open)
    return (
      <Btn variant="dangerQuiet" size="sm" onClick={() => setOpen(true)}>
        Quitte le parcours…
      </Btn>
    )
  return (
    <div className="space-y-2 rounded-[12px] border border-danger/30 bg-danger/5 p-3">
      <p className="text-sm font-semibold">Le patient quitte le parcours. Raison :</p>
      <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
        {LEAVE_REASONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      <div className="flex gap-2">
        <Btn variant="quiet" onClick={() => setOpen(false)}>
          Annuler
        </Btn>
        <Btn
          variant="danger"
          className="ms-auto"
          busy={busy}
          onClick={async () => {
            setBusy(true)
            const done = await onLeave(reason)
            setBusy(false)
            if (done) setOpen(false)
          }}
        >
          Confirmer
        </Btn>
      </div>
    </div>
  )
}

/** A patient already open on another phone: take them over here (dead battery, phone swapped…). */
export function TakeOver({ number, busy, onCancel, onConfirm }: { number: number; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="space-y-2 rounded-[12px] border border-gold-500 bg-gold-100/60 p-3">
      <p className="text-sm">
        Le n° <b>{number}</b> est déjà ouvert sur un autre téléphone. Si ce téléphone n’est plus utilisé (batterie vide, téléphone changé), reprenez le patient ici. Ce qui n’a pas été enregistré sur
        l’autre téléphone sera perdu.
      </p>
      <div className="flex gap-2">
        <Btn variant="quiet" onClick={onCancel}>
          Annuler
        </Btn>
        <Btn variant="primary" className="ms-auto" busy={busy} onClick={onConfirm}>
          Reprendre le patient
        </Btn>
      </div>
    </div>
  )
}

export function Loading() {
  return (
    <p className="flex items-center justify-center gap-2 py-10 text-ink-600">
      <Spinner /> Chargement…
    </p>
  )
}
