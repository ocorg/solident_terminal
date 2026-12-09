'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { call, DestinationPanel, EarlierNotes, LeaveRoute, PatientHeader, PatientSearch, TakeOver, useDraft, useQueue, ZoneASummary } from '@/components/station-kit'
import type { PatientCard } from '@/lib/patients'
import type { Destination } from '@/lib/routing'
import { findPatients, getCard, leaveRoute, roomAbsent, roomCall, roomFinish } from './actions'
import { QueueBoard } from './zone-a'

type FormType = 'simple' | 'dentiste' | 'opticien'
type Spec = { id: number; name: string; room: string; formType: FormType }
type Queue = { count: number; inRoom: number; done: number; next: { number: number; absences: number }[]; mine: { referralId: number; patientId: number } | null }
type Fields = Record<string, string | boolean | string[]>
type Draft = { form: Fields; note: string }
const EMPTY: Draft = { form: {}, note: '' }

const ACTES = ['Consultation', 'Détartrage', 'Extraction', 'Soin / obturation', 'Conseils d’hygiène']

export function Specialite({ spec }: { spec: Spec }) {
  const { data: q, refresh } = useQueue<Queue>(`kind=salle&id=${spec.id}`)
  const [current, setCurrent] = useState<{ referralId: number; card: PatientCard } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [dest, setDest] = useState<{ d: Destination; number: number } | null>(null)
  const [ask, setAsk] = useState<{ id: number; number: number } | null>(null)
  const [take, setTake] = useState<{ id: number; number: number } | null>(null)

  const open = useCallback(async (referralId: number, patientId: number) => {
    const card = await call(() => getCard({ patientId }))
    if (card) setCurrent({ referralId, card })
  }, [])

  // After a page reload: reopen the patient this phone was working on (once, at the first answer;
  // later answers can be a few seconds old and would reopen a patient just finished).
  const restored = useRef(false)
  useEffect(() => {
    if (!q || restored.current) return
    restored.current = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore after a reload
    if (q.mine) void open(q.mine.referralId, q.mine.patientId)
  }, [q, open])

  async function callPatient(patientId?: number, addIfMissing = false, takeOver = false) {
    setBusy('call')
    const r = await call(() => roomCall({ specialtyId: spec.id, patientId: patientId ?? null, addIfMissing, takeOver }))
    setBusy(null)
    if (!r) return
    if ('notReferred' in r) return
    if ('busy' in r) return
    setAsk(null)
    setTake(null)
    setDest(null)
    await open(r.referralId, r.patientId)
    void refresh()
  }

  if (dest)
    return (
      <DestinationPanel
        dest={dest.d}
        number={dest.number}
        onNext={() => {
          setDest(null)
          void callPatient()
        }}
        nextLabel={q && q.count > 0 ? `Patient suivant (n° ${q.next[0]?.number})` : 'Retour à la file'}
      />
    )

  if (current)
    return (
      <RoomForm
        key={current.referralId}
        spec={spec}
        referralId={current.referralId}
        card={current.card}
        onDone={(d) => {
          if (d) setDest({ d, number: current.card.patient.number })
          setCurrent(null)
          void refresh()
        }}
      />
    )

  return (
    <div className="space-y-5">
      <QueueBoard count={q?.count} next={q?.next} extra={q ? `${q.inRoom} en consultation · ${q.done} vu${q.done > 1 ? 's' : ''} aujourd’hui` : undefined} />
      <Btn variant="primary" size="xl" className="w-full" busy={busy === 'call'} disabled={!q || q.count === 0} onClick={() => callPatient()}>
        {q && q.count > 0 ? `Appeler le suivant · n° ${q.next[0]?.number}` : 'Personne en attente'}
      </Btn>
      <div className="card space-y-2 p-4">
        <p className="text-sm font-bold">Le patient est devant vous ?</p>
        <PatientSearch
          search={(text) => findPatients({ q: text })}
          onPick={async (p) => {
            setBusy('pick')
            const r = await call(() => roomCall({ specialtyId: spec.id, patientId: p.id }))
            setBusy(null)
            if (!r) return
            if ('notReferred' in r) return setAsk({ id: p.id, number: p.number })
            if ('busy' in r) return setTake({ id: p.id, number: p.number })
            await open(r.referralId, r.patientId)
            void refresh()
          }}
        />
        {take && <TakeOver number={take.number} busy={busy === 'call'} onCancel={() => setTake(null)} onConfirm={() => void callPatient(take.id, false, true)} />}
        {ask && (
          <div className="space-y-2 rounded-[12px] border border-gold-500 bg-gold-100/60 p-3">
            <p className="text-sm">
              Le n° <b>{ask.number}</b> n’a pas été orienté vers {spec.name}. L’ajouter à son parcours et le recevoir maintenant ?
            </p>
            <div className="flex gap-2">
              <Btn variant="quiet" onClick={() => setAsk(null)}>
                Annuler
              </Btn>
              <Btn variant="primary" className="ms-auto" busy={busy === 'call'} onClick={() => callPatient(ask.id, true)}>
                Ajouter et recevoir
              </Btn>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function RoomForm({ spec, referralId, card, onDone }: { spec: Spec; referralId: number; card: PatientCard; onDone: (d: Destination | null) => void }) {
  const [f, setF, clear] = useDraft<Draft>(`salle:${referralId}`, EMPTY)
  const [busy, setBusy] = useState<string | null>(null)
  const set = (k: string, v: string | boolean | string[]) => setF((x) => ({ ...x, form: { ...x.form, [k]: v } }))
  const str = (k: string) => (typeof f.form[k] === 'string' ? (f.form[k] as string) : '')

  async function finish() {
    setBusy('finish')
    const d = await call(() => roomFinish({ referralId, form: f.form, note: f.note }))
    setBusy(null)
    if (!d) return
    clear()
    toast.success(`N° ${card.patient.number} terminé`)
    onDone(d)
  }

  return (
    <div className="space-y-5">
      <div className="card space-y-4 p-4">
        <PatientHeader p={card.patient} />
        <ZoneASummary card={card} />
        <EarlierNotes card={card} exceptReferralId={referralId} />
      </div>

      <section className="card space-y-4 p-4">
        <p className="font-heading text-lg font-bold">Consultation</p>

        {spec.formType === 'dentiste' && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Actes</legend>
              <div className="grid grid-cols-2 gap-2">
                {ACTES.map((a) => {
                  const list = Array.isArray(f.form.actes) ? f.form.actes : []
                  const on = list.includes(a)
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={on}
                      onClick={() => set('actes', on ? list.filter((x) => x !== a) : [...list, a])}
                      className={`min-h-12 rounded-[12px] border-2 px-3 text-start text-sm font-semibold transition active:scale-[0.98] ${on ? 'border-navy-700 bg-navy-700 text-white' : 'border-navy-100 bg-white'}`}
                    >
                      {a}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <div>
              <Label htmlFor="sp-dents" hint="Ex. 16, 26, 36">
                Dents concernées
              </Label>
              <input id="sp-dents" className="field" value={str('dents')} onChange={(e) => set('dents', e.target.value)} autoComplete="off" />
            </div>
            <label className="flex min-h-12 items-center gap-3 font-semibold">
              <input type="checkbox" checked={f.form.aOrienter === true} onChange={(e) => set('aOrienter', e.target.checked)} />À orienter vers un cabinet / un hôpital
            </label>
          </>
        )}

        {spec.formType === 'opticien' && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field id="op-aod" label="Acuité OD" value={str('acuiteOD')} onChange={(v) => set('acuiteOD', v)} />
              <Field id="op-aog" label="Acuité OG" value={str('acuiteOG')} onChange={(v) => set('acuiteOG', v)} />
              <Field id="op-cod" label="Correction OD" hint="sph cyl axe" value={str('corrOD')} onChange={(v) => set('corrOD', v)} />
              <Field id="op-cog" label="Correction OG" hint="sph cyl axe" value={str('corrOG')} onChange={(v) => set('corrOG', v)} />
              <Field id="op-add" label="Addition" value={str('addition')} onChange={(v) => set('addition', v)} />
            </div>
            <label className="flex min-h-12 items-center gap-3 font-semibold">
              <input type="checkbox" checked={f.form.lunettes === true} onChange={(e) => set('lunettes', e.target.checked)} />
              Lunettes remises
            </label>
          </>
        )}

        <div>
          <Label htmlFor="sp-note" hint={spec.formType === 'simple' ? 'Ce qui a été fait, ce qu’il faut retenir' : 'Facultatif'}>
            Note
          </Label>
          <textarea id="sp-note" className="field" rows={3} value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} />
        </div>
      </section>

      <div className="sticky bottom-0 -mx-5 space-y-2 border-t border-navy-100 bg-cream-50/95 px-5 py-3 backdrop-blur-sm">
        <Btn variant="primary" size="xl" className="w-full" busy={busy === 'finish'} disabled={!!busy} onClick={finish}>
          Terminé : orienter la suite
        </Btn>
        <div className="flex items-center justify-between gap-2">
          <Btn
            variant="quiet"
            size="sm"
            busy={busy === 'absent'}
            onClick={async () => {
              setBusy('absent')
              const r = await call(() => roomAbsent({ referralId }))
              setBusy(null)
              if (r === null) return
              toast(`N° ${card.patient.number} remis en fin de file`)
              onDone(null)
            }}
          >
            Absent : remettre en fin de file
          </Btn>
          <LeaveRoute
            onLeave={async (reason) => {
              const r = await call(() => leaveRoute({ patientId: card.patient.id, reason }))
              if (r === null) return false
              clear()
              toast.success('Patient sorti du parcours')
              onDone(null)
              return true
            }}
          />
        </div>
      </div>
    </div>
  )
}

function Field({ id, label, hint, value, onChange }: { id: string; label: string; hint?: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label htmlFor={id} hint={hint}>
        {label}
      </Label>
      <input id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
    </div>
  )
}
