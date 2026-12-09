'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Btn } from '@/components/ui'
import { LEAVE_REASONS } from '@/lib/defaults'
import { call, newKey, PatientHeader, PatientSearch, useQueue } from '@/components/station-kit'
import type { Candidate } from '@/lib/eligibility'
import { findPatients } from './actions'
import type { ListeTotals } from './eligibilite'
import { exitCheck, findEligible, giveBasket, type ExitInfo } from './liste-actions'

const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '')
const REASONS = LEAVE_REASONS

type Given = { name: string; at: string; number: number | null }

/** Exit: route finished? → who is it in the eligibility list? → "Bon remis" (once, locked). */
export function Sortie() {
  const { data: q } = useQueue<ListeTotals>('kind=liste')
  const [mode, setMode] = useState<'patient' | 'seul'>('patient')
  const [info, setInfo] = useState<ExitInfo | null>(null)
  const [given, setGiven] = useState<Given | null>(null)
  const [busy, setBusy] = useState(false)

  async function check(patientId: number) {
    setBusy(true)
    const r = await call(() => exitCheck({ patientId }))
    setBusy(false)
    if (r) setInfo(r)
  }
  const reset = () => (setInfo(null), setGiven(null))

  if (given)
    return (
      <div className="space-y-5">
        <div className="rounded-[16px] bg-success p-6 text-center text-white" role="status">
          <p className="text-sm font-semibold uppercase tracking-wide opacity-85">{given.number !== null ? `Patient n° ${given.number}` : 'Panier seul'}</p>
          <p className="mt-1 font-heading text-4xl font-bold">Bon remis</p>
          <p className="mt-1 text-lg font-semibold">{given.name}</p>
          <p className="text-sm opacity-85">à {hhmm(given.at)}</p>
        </div>
        <Btn variant="primary" size="xl" className="w-full" onClick={reset}>
          Personne suivante
        </Btn>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="card flex items-baseline justify-between gap-3 p-4">
        <p className="text-sm font-semibold text-ink-600">Bons remis</p>
        <p className="font-heading text-3xl font-bold tabular-nums">
          {q ? q.given : '…'}
          <span className="text-lg text-ink-600"> / {q ? q.total : '…'}</span>
        </p>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-navy-100/60 p-1" role="tablist">
        {(
          [
            ['patient', 'Patient (numéro)'],
            ['seul', 'Panier seul'],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={mode === k}
            onClick={() => (setMode(k), reset())}
            className={`min-h-11 rounded-[9px] text-sm font-semibold transition ${mode === k ? 'bg-white text-navy-900 shadow-sm' : 'text-ink-600'}`}
          >
            {l}
          </button>
        ))}
      </div>

      {mode === 'patient' ? (
        <>
          {!info && (
            <div className="card space-y-2 p-4">
              <p className="text-sm font-bold">Numéro du patient (ou nom, CIN)</p>
              <PatientSearch search={(text) => findPatients({ q: text })} onPick={(p) => void check(p.id)} />
              {busy && <p className="text-sm text-ink-600">Vérification…</p>}
            </div>
          )}
          {info && <PatientExit info={info} onGiven={setGiven} onBack={reset} onRefresh={() => check(info.card.patient.id)} />}
        </>
      ) : (
        <BasketOnly onGiven={setGiven} />
      )}
    </div>
  )
}

function PatientExit({ info, onGiven, onBack, onRefresh }: { info: ExitInfo; onGiven: (g: Given) => void; onBack: () => void; onRefresh: () => void }) {
  const p = info.card.patient
  const [extra, setExtra] = useState<Candidate[] | null>(null)
  const list = [...info.candidates, ...(extra ?? []).filter((c) => !info.candidates.some((x) => x.id === c.id))]

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <PatientHeader p={p} />
      </div>

      {info.complete ? (
        <Banner tone="success" title="Parcours terminé" />
      ) : p.status === 'parti' ? (
        <Banner tone="muted" title="A quitté le parcours" text={p.left_reason ?? ''} />
      ) : (
        <Banner tone="gold" title="Parcours pas terminé" text={`Reste : ${info.remaining.join(', ') || '—'}. Il peut recevoir le bon s’il part maintenant (avec une raison).`} />
      )}

      {info.basket ? (
        <Banner tone="danger" title="Bon déjà remis" text={`À ${hhmm(info.basket.given_at)}${info.basket.given_by ? ` par ${info.basket.given_by}` : ''} · ${info.basket.full_name}`} />
      ) : (
        <>
          <p className="pt-1 text-xs font-bold uppercase tracking-wide text-ink-600">Liste d’éligibilité</p>
          {list.length === 0 ? (
            <Banner
              tone="muted"
              title="Pas dans la liste d’éligibilité"
              text="Aucun nom proche, aucun CIN identique. Pas de bon pour cette personne (sauf erreur de saisie : chercher autrement ci-dessous)."
            />
          ) : (
            <ul className="space-y-2">
              {list.map((c) => (
                <CandidateCard
                  key={c.id}
                  c={c}
                  patientId={p.id}
                  needReason={!info.complete && p.status !== 'parti'}
                  onGiven={(at) => onGiven({ name: c.full_name, at, number: p.number })}
                  onTaken={onRefresh}
                />
              ))}
            </ul>
          )}
          <div className="card space-y-2 p-4">
            <p className="text-sm font-bold">Pas la bonne personne ? Chercher dans la liste</p>
            <ListSearch onResults={setExtra} />
          </div>
        </>
      )}

      <Btn variant="quiet" className="w-full" onClick={onBack}>
        Retour
      </Btn>
    </div>
  )
}

function BasketOnly({ onGiven }: { onGiven: (g: Given) => void }) {
  const [results, setResults] = useState<Candidate[] | null>(null)
  return (
    <div className="space-y-4">
      <div className="card space-y-2 p-4">
        <p className="text-sm font-bold">Personne venue seulement pour le panier</p>
        <p className="text-xs text-ink-600">Chercher son nom ou sa CIN dans la liste d’éligibilité.</p>
        <ListSearch onResults={setResults} />
      </div>
      {results && results.length === 0 && <Banner tone="muted" title="Pas dans la liste d’éligibilité" text="Vérifiez l’orthographe ou essayez avec la CIN." />}
      {results && results.length > 0 && (
        <ul className="space-y-2">
          {results.map((c) => (
            <CandidateCard key={c.id} c={c} patientId={null} needReason={false} onGiven={(at) => onGiven({ name: c.full_name, at, number: null })} onTaken={() => {}} />
          ))}
        </ul>
      )}
    </div>
  )
}

function ListSearch({ onResults }: { onResults: (r: Candidate[]) => void }) {
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="flex gap-2"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!q.trim()) return
        setBusy(true)
        const r = await call(() => findEligible({ q }))
        setBusy(false)
        if (r) onResults(r)
      }}
    >
      <input
        className="field flex-1"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Nom ou CIN"
        aria-label="Chercher dans la liste d’éligibilité"
        autoComplete="off"
        enterKeyHint="search"
      />
      <Btn type="submit" variant="secondary" size="lg" busy={busy}>
        Chercher
      </Btn>
    </form>
  )
}

const MATCH: Record<Candidate['match'], { label: string; cls: string }> = {
  cin: { label: 'CIN identique', cls: 'bg-success/10 text-success' },
  nom: { label: 'Nom proche', cls: 'bg-gold-100 text-gold-700' },
  cin_different: { label: 'Nom proche mais CIN différente', cls: 'bg-danger/10 text-danger' },
}

function CandidateCard({ c, patientId, needReason, onGiven, onTaken }: { c: Candidate; patientId: number | null; needReason: boolean; onGiven: (at: string) => void; onTaken: () => void }) {
  const [confirm, setConfirm] = useState(false)
  const [reason, setReason] = useState<string>(REASONS[0])
  const [busy, setBusy] = useState(false)
  // One key per hand-over: a retry after a Wi-Fi cut is recognised by the server.
  const [key] = useState(newKey)
  const m = MATCH[c.match]

  return (
    <li className={`card space-y-2 p-4 ${c.basket_given ? 'opacity-70' : ''}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-heading text-lg font-bold leading-tight">{c.full_name}</p>
          <p className="text-sm text-ink-600">
            {c.cin ? `CIN ${c.cin}` : 'Sans CIN'}
            {c.page !== null ? ` · p. ${c.page}` : ''}
            {c.line !== null ? `, l. ${c.line}` : ''}
          </p>
        </div>
        <span className={`shrink-0 rounded-[6px] px-2 py-0.5 text-xs font-bold ${m.cls}`}>{m.label}</span>
      </div>

      {c.basket_given ? (
        <p className="text-sm font-semibold text-danger">
          Bon déjà remis à {hhmm(c.given_at)}
          {c.given_by ? ` par ${c.given_by}` : ''}
          {c.patientNumber ? ` (patient n° ${c.patientNumber})` : c.given_reason === 'Panier seul' ? ' (panier seul)' : ''}
        </p>
      ) : !confirm ? (
        <Btn variant="secondary" size="lg" className="w-full" onClick={() => setConfirm(true)}>
          C’est cette personne
        </Btn>
      ) : (
        <div className="space-y-2 rounded-[12px] bg-cream-50 p-3">
          {needReason && (
            <>
              <p className="text-sm font-semibold">Parcours pas terminé. Raison du départ :</p>
              <select className="field" value={reason} onChange={(e) => setReason(e.target.value)}>
                {REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </>
          )}
          <p className="text-sm">Vérifiez le nom (et la CIN si elle est présentée). Un seul bon par personne : impossible à annuler ici.</p>
          <div className="flex gap-2">
            <Btn variant="quiet" onClick={() => setConfirm(false)}>
              Annuler
            </Btn>
            <Btn
              variant="cta"
              size="lg"
              className="ms-auto"
              busy={busy}
              onClick={async () => {
                setBusy(true)
                const r = await call(() => giveBasket({ key, eligibilityId: c.id, patientId, reason: needReason ? reason : null }))
                setBusy(false)
                if (r) {
                  toast.success('Bon remis')
                  onGiven(r.givenAt)
                } else onTaken()
              }}
            >
              Bon remis
            </Btn>
          </div>
        </div>
      )}
    </li>
  )
}

function Banner({ tone, title, text }: { tone: 'success' | 'gold' | 'danger' | 'muted'; title: string; text?: string }) {
  const cls = {
    success: 'bg-success text-white',
    gold: 'bg-gold-100 text-navy-900 border-s-4 border-gold-500',
    danger: 'bg-danger text-white',
    muted: 'bg-white text-navy-900 border-s-4 border-ink-600',
  }[tone]
  return (
    <div className={`rounded-[14px] p-4 ${cls}`} role="status">
      <p className="font-heading text-xl font-bold">{title}</p>
      {text && <p className="mt-0.5 text-sm">{text}</p>}
    </div>
  )
}
