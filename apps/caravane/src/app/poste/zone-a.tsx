'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { call, DestinationPanel, LeaveRoute, Loading, PatientHeader, PatientSearch, TakeOver, useDraft, useQueue } from '@/components/station-kit'
import type { PatientCard } from '@/lib/patients'
import type { Destination } from '@/lib/routing'
import { findPatients, getCard, leaveRoute, zoneAAbsent, zoneACall, zoneARelease, zoneASave } from './actions'

type ReadingDef = { id: number; label: string; unit: string; kind: 'number' | 'text' | 'pair' }
type Spec = { id: number; name: string; room: string; alwaysLast: boolean }
type Queue = { count: number; inZone: number; next: { number: number; absences: number }[]; mine: number | null }
type Form = { readings: Record<string, string>; complaint: string; note: string; specialtyIds: number[]; none: boolean }
const EMPTY: Form = { readings: {}, complaint: '', note: '', specialtyIds: [], none: false }

export function ZoneA({ readings, specialties }: { readings: ReadingDef[]; specialties: Spec[] }) {
  const { data: q, refresh } = useQueue<Queue>('kind=zone_a')
  const [card, setCard] = useState<PatientCard | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [dest, setDest] = useState<{ d: Destination; number: number } | null>(null)
  const [take, setTake] = useState<{ id: number; number: number } | null>(null)

  const load = useCallback(async (patientId: number) => {
    const c = await call(() => getCard({ patientId }))
    if (c) setCard(c)
  }, [])

  // After a page reload: reopen the patient this phone was working on (once, at the first answer;
  // later answers can be a few seconds old and would reopen a patient just saved).
  const restored = useRef(false)
  useEffect(() => {
    if (!q || restored.current) return
    restored.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore after a reload
    if (q.mine) void load(q.mine)
  }, [q, load])

  async function callNext(patientId?: number, number?: number, takeOver = false) {
    setBusy('call')
    const r = await call(() => zoneACall({ patientId: patientId ?? null, takeOver }))
    setBusy(null)
    if (!r) return
    if ('busy' in r) return setTake(patientId && number ? { id: patientId, number } : null)
    setTake(null)
    setDest(null)
    await load(r.patientId)
    void refresh()
  }

  if (dest)
    return (
      <DestinationPanel
        dest={dest.d}
        number={dest.number}
        onNext={() => {
          setDest(null)
          void callNext()
        }}
        nextLabel={q && q.count > 0 ? `Patient suivant (n° ${q.next[0]?.number})` : 'Patient suivant'}
      />
    )

  if (card)
    return (
      <ZoneAForm
        card={card}
        readings={readings}
        specialties={specialties}
        onSaved={(d) => {
          setDest({ d, number: card.patient.number })
          setCard(null)
          void refresh()
        }}
        onReleased={() => {
          setCard(null)
          void refresh()
        }}
      />
    )

  return (
    <div className="space-y-5">
      <QueueBoard count={q?.count} next={q?.next} extra={q ? `${q.inZone} en consultation en Zone A` : undefined} />
      <Btn variant="primary" size="xl" className="w-full" busy={busy === 'call'} disabled={!q || q.count === 0} onClick={() => callNext()}>
        {q && q.count > 0 ? `Appeler le suivant · n° ${q.next[0]?.number}` : 'Personne en attente'}
      </Btn>
      <div className="card space-y-2 p-4">
        <p className="text-sm font-bold">Appeler un patient précis</p>
        <PatientSearch search={(text) => findPatients({ q: text })} onPick={(p) => void callNext(p.id, p.number)} />
        {take && <TakeOver number={take.number} busy={busy === 'call'} onCancel={() => setTake(null)} onConfirm={() => void callNext(take.id, take.number, true)} />}
      </div>
    </div>
  )
}

export function QueueBoard({ count, next, extra }: { count?: number; next?: (number | { number: number; absences: number })[]; extra?: string }) {
  if (count === undefined) return <Loading />
  return (
    <div className="card p-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-semibold text-ink-600">En attente</p>
        <p className={`font-heading text-4xl font-bold ${count > 15 ? 'text-danger' : ''}`}>{count}</p>
      </div>
      {next && next.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-1.5">
          {next.map((n) => {
            const num = typeof n === 'number' ? n : n.number
            const abs = typeof n === 'number' ? 0 : n.absences
            return (
              <span
                key={num}
                className={`rounded-[6px] px-2 py-0.5 font-heading text-sm font-bold tabular-nums ${abs ? 'bg-gold-100 text-gold-700' : 'bg-navy-100 text-navy-700'}`}
                title={abs ? `${abs} absence(s)` : undefined}
              >
                {num}
              </span>
            )
          })}
        </p>
      )}
      {extra && <p className="mt-2 text-xs text-ink-600">{extra}</p>}
    </div>
  )
}

function ZoneAForm({
  card,
  readings,
  specialties,
  onSaved,
  onReleased,
}: {
  card: PatientCard
  readings: ReadingDef[]
  specialties: Spec[]
  onSaved: (d: Destination) => void
  onReleased: () => void
}) {
  const [f, setF, clear] = useDraft<Form>(`zoneA:${card.patient.id}`, EMPTY)
  const [busy, setBusy] = useState<string | null>(null)
  const setReading = (id: number, v: string) => setF((x) => ({ ...x, readings: { ...x.readings, [id]: v } }))
  const toggle = (id: number) => setF((x) => ({ ...x, none: false, specialtyIds: x.specialtyIds.includes(id) ? x.specialtyIds.filter((y) => y !== id) : [...x.specialtyIds, id] }))

  async function save() {
    if (!f.none && f.specialtyIds.length === 0) return void toast.error('Cochez au moins une spécialité, ou « Aucun spécialiste ».')
    setBusy('save')
    const d = await call(() => zoneASave({ patientId: card.patient.id, readings: f.readings, complaint: f.complaint, note: f.note, specialtyIds: f.none ? [] : f.specialtyIds }))
    setBusy(null)
    if (!d) return
    clear()
    toast.success(`N° ${card.patient.number} enregistré`)
    onSaved(d)
  }

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <PatientHeader p={card.patient} />
      </div>

      <section className="card space-y-3 p-4">
        <p className="font-heading text-lg font-bold">Mesures</p>
        {readings.map((r) => (
          <div key={r.id}>
            <Label htmlFor={`r-${r.id}`}>
              {r.label} {r.unit && <span className="font-normal text-ink-600">({r.unit})</span>}
            </Label>
            {r.kind === 'pair' ? (
              <PairInput id={`r-${r.id}`} value={f.readings[r.id] ?? ''} onChange={(v) => setReading(r.id, v)} />
            ) : (
              <input
                id={`r-${r.id}`}
                className="field text-lg"
                inputMode={r.kind === 'number' ? 'decimal' : 'text'}
                value={f.readings[r.id] ?? ''}
                onChange={(e) => setReading(r.id, r.kind === 'number' ? e.target.value.replace(/[^\d.,]/g, '').replace(',', '.') : e.target.value)}
                autoComplete="off"
              />
            )}
          </div>
        ))}
      </section>

      <section className="card space-y-3 p-4">
        <div>
          <Label htmlFor="za-complaint">Plainte / motif</Label>
          <textarea id="za-complaint" className="field" rows={2} value={f.complaint} onChange={(e) => setF((x) => ({ ...x, complaint: e.target.value }))} />
        </div>
        <div>
          <Label htmlFor="za-note" hint="Facultatif : visible par les spécialistes">
            Note
          </Label>
          <textarea id="za-note" className="field" rows={2} value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} />
        </div>
      </section>

      <section className="card space-y-3 p-4">
        <p className="font-heading text-lg font-bold">Spécialistes à voir</p>
        <div className="grid grid-cols-2 gap-2">
          {specialties.map((s) => {
            const on = f.specialtyIds.includes(s.id)
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s.id)}
                className={`min-h-14 rounded-[12px] border-2 px-3 py-2 text-start text-sm font-semibold transition active:scale-[0.98] ${on ? 'border-navy-700 bg-navy-700 text-white' : 'border-navy-100 bg-white text-navy-900'}`}
              >
                {s.name}
                {s.alwaysLast && <span className={`block text-xs font-normal ${on ? 'text-white/75' : 'text-ink-600'}`}>en dernier</span>}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          aria-pressed={f.none}
          onClick={() => setF((x) => ({ ...x, none: !x.none, specialtyIds: [] }))}
          className={`min-h-12 w-full rounded-[12px] border-2 px-3 font-semibold transition ${f.none ? 'border-success bg-success text-white' : 'border-navy-100 bg-white text-ink-600'}`}
        >
          Aucun spécialiste : directement à la sortie
        </button>
      </section>

      <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-navy-100 bg-cream-50/95 px-5 py-3 backdrop-blur-sm">
        <Btn variant="primary" size="xl" className="w-full" busy={busy === 'save'} disabled={!!busy} onClick={save}>
          Enregistrer et orienter
        </Btn>
        <div className="flex items-center justify-between gap-2">
          <Btn
            variant="quiet"
            size="sm"
            busy={busy === 'release'}
            onClick={async () => {
              setBusy('release')
              const r = await call(() => zoneARelease({ patientId: card.patient.id }))
              setBusy(null)
              if (r !== null) onReleased()
            }}
          >
            Remettre en attente
          </Btn>
          <Btn
            variant="quiet"
            size="sm"
            busy={busy === 'absent'}
            onClick={async () => {
              setBusy('absent')
              const r = await call(() => zoneAAbsent({ patientId: card.patient.id }))
              setBusy(null)
              if (r === null) return
              toast.success(`N° ${card.patient.number} absent : remis en fin de file`)
              onReleased()
            }}
          >
            Absent
          </Btn>
          <LeaveRoute
            onLeave={async (reason) => {
              const r = await call(() => leaveRoute({ patientId: card.patient.id, reason }))
              if (r === null) return false
              clear()
              toast.success('Patient sorti du parcours')
              onReleased()
              return true
            }}
          />
        </div>
      </div>
    </div>
  )
}

/** Two numbers like a blood pressure "12/8": separate boxes, saved as "12/8". */
function PairInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [a = '', b = ''] = value.split('/')
  const clean = (s: string) => s.replace(/[^\d.,]/g, '').replace(',', '.')
  const set = (x: string, y: string) => onChange(x || y ? `${x}/${y}` : '')
  return (
    <div className="flex items-center gap-2">
      <input id={id} className="field text-center text-lg" inputMode="decimal" value={a} onChange={(e) => set(clean(e.target.value), b)} aria-label="Première valeur" autoComplete="off" />
      <span className="font-heading text-2xl text-ink-600">/</span>
      <input className="field text-center text-lg" inputMode="decimal" value={b} onChange={(e) => set(a, clean(e.target.value))} aria-label="Deuxième valeur" autoComplete="off" />
    </div>
  )
}
