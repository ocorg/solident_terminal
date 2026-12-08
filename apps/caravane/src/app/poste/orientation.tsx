'use client'

import { useState } from 'react'
import { Btn } from '@/components/ui'
import { call, DestinationPanel, PatientHeader, PatientSearch } from '@/components/station-kit'
import type { PatientCard } from '@/lib/patients'
import { findPatients, whereNext } from './actions'

const REF_LABEL: Record<string, string> = { a_faire: 'à voir', en_file: 'en file', en_consultation: 'en consultation', fait: 'vu', annule: 'annulé' }

/** Guide in Zone B: a patient is lost → type their number → where they go now. */
export function Orientation() {
  const [card, setCard] = useState<PatientCard | null>(null)
  const [busy, setBusy] = useState(false)

  async function look(patientId: number) {
    setBusy(true)
    const c = await call(() => whereNext({ patientId }))
    setBusy(false)
    if (c) setCard(c)
  }

  const d = card?.destination
  return (
    <div className="space-y-5">
      <div className="card space-y-2 p-4">
        <p className="text-sm font-bold">Où doit aller ce patient ?</p>
        <PatientSearch search={(text) => findPatients({ q: text })} onPick={(p) => void look(p.id)} />
      </div>

      {card && (
        <>
          <div className="card p-4">
            <PatientHeader p={card.patient} />
          </div>

          {d && (d.kind === 'salle' || d.kind === 'sortie') && <DestinationPanel dest={d} number={card.patient.number} />}
          {d?.kind === 'zone_a' && <Notice tone="navy" title="Zone A" text={d.waiting ? 'Pas encore passé en Zone A : attendre son numéro.' : 'En ce moment avec un médecin de la Zone A.'} />}
          {d?.kind === 'consultation' && <Notice tone="navy" title={d.room || d.name} text={`En consultation : ${d.name}.`} />}
          {d?.kind === 'parti' && <Notice tone="danger" title="A quitté le parcours" text={card.patient.left_reason ?? ''} />}

          {card.referrals.length > 0 && (
            <ul className="card divide-y divide-navy-100 p-0">
              {card.referrals.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="font-semibold">
                    {r.name}
                    {r.room && <span className="font-normal text-ink-600"> · {r.room}</span>}
                  </span>
                  <span className={`text-sm font-semibold ${r.status === 'fait' ? 'text-success' : r.status === 'annule' ? 'text-ink-600 line-through' : 'text-navy-700'}`}>{REF_LABEL[r.status] ?? r.status}</span>
                </li>
              ))}
            </ul>
          )}

          <Btn variant="secondary" size="lg" className="w-full" busy={busy} onClick={() => look(card.patient.id)}>
            Actualiser
          </Btn>
        </>
      )}
    </div>
  )
}

function Notice({ tone, title, text }: { tone: 'navy' | 'danger'; title: string; text: string }) {
  return (
    <div className={`rounded-[16px] p-6 text-center text-white ${tone === 'danger' ? 'bg-danger' : 'bg-navy-700'}`} role="status">
      <p className="font-heading text-3xl font-bold">{title}</p>
      {text && <p className="mt-1">{text}</p>}
    </div>
  )
}
