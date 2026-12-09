'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Btn } from '@/components/ui'
import { call, Loading, PatientHeader, PatientSearch, useQueue } from '@/components/station-kit'
import type { Board as BoardData } from '@/lib/coord'
import { findPatients } from '../poste/actions'
import { exitCheck, type ExitInfo } from '../poste/liste-actions'
import { cancelBasket } from './actions'

const STATUS: Record<string, string> = { attente_a: 'En attente Zone A', zone_a: 'En Zone A', zone_b: 'En Zone B', termine: 'Parcours terminé', parti: 'A quitté le parcours' }
const REF: Record<string, string> = { a_faire: 'à voir', en_file: 'en file', en_consultation: 'en consultation', fait: 'vu', annule: 'annulé' }
const min = (n: number | null) => (n === null ? '—' : `${n} min`)

export function Board() {
  const { data: b } = useQueue<BoardData>('', '/api/coord')
  if (!b) return <Loading />
  const s = b.stages
  return (
    <div className="space-y-8">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Inscrits" value={s.total} />
        <Tile label="Attente Zone A" value={s.attenteA} sub={s.zoneA ? `+ ${s.zoneA} en Zone A` : undefined} />
        <Tile label="En Zone B" value={s.zoneB} />
        <Tile label="Terminés" value={s.termine} />
        <Tile label="Partis avant la fin" value={s.parti} tone={s.parti ? 'gold' : undefined} />
        <Tile label="Bons remis" value={s.basketsGiven} sub={`sur ${s.basketsList} dans la liste`} />
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-bold">Files d’attente</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-navy-100/50 text-start text-xs uppercase tracking-wide text-ink-600">
              <tr>
                <th className="px-3 py-2 text-start">Salle</th>
                <th className="px-3 py-2 text-end">En attente</th>
                <th className="px-3 py-2 text-end">En cours</th>
                <th className="px-3 py-2 text-end">Vus</th>
                <th className="px-3 py-2 text-end">Attente moy. (1 h)</th>
                <th className="px-3 py-2 text-end">Plus ancien</th>
                <th className="px-3 py-2 text-end">Tél.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {b.rooms.map((r) => (
                <tr key={r.name} className={r.bottleneck ? 'bg-danger/5' : ''}>
                  <td className="px-3 py-2.5">
                    <span className="font-semibold">{r.name}</span>
                    {r.room && <span className="text-ink-600"> · {r.room}</span>}
                    {r.bottleneck && <span className="ms-2 rounded-[4px] bg-danger px-1.5 py-0.5 text-[11px] font-bold uppercase text-white">Goulot</span>}
                  </td>
                  <td className={`px-3 py-2.5 text-end font-heading text-lg font-bold tabular-nums ${r.bottleneck ? 'text-danger' : ''}`}>{r.waiting}</td>
                  <td className="px-3 py-2.5 text-end tabular-nums">{r.inRoom}</td>
                  <td className="px-3 py-2.5 text-end tabular-nums">{r.done}</td>
                  <td className="px-3 py-2.5 text-end tabular-nums">{min(r.avgWait)}</td>
                  <td className={`px-3 py-2.5 text-end tabular-nums ${(r.oldest ?? 0) >= 40 ? 'font-bold text-danger' : ''}`}>{r.waiting ? min(r.oldest) : '—'}</td>
                  <td className={`px-3 py-2.5 text-end tabular-nums ${r.phones === 0 && r.waiting > 0 ? 'font-bold text-danger' : 'text-ink-600'}`}>{r.phones}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-ink-600">« Goulot » : la file la plus longue (5 personnes ou plus), ou quelqu’un attend depuis 40 min. « Tél. » : téléphones connectés sur ce poste.</p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">Attendent depuis longtemps</h2>
          {b.stuck.length === 0 ? (
            <p className="card p-4 text-sm text-ink-600">Personne n’attend plus de 45 min au même endroit.</p>
          ) : (
            <ul className="card divide-y divide-navy-100 p-0">
              {b.stuck.map((x, i) => (
                <li key={`${x.number}-${i}`} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="w-12 text-center font-heading text-lg font-bold text-navy-700">{x.number}</span>
                  <span className="min-w-0 flex-1">{x.where}</span>
                  <span className="font-semibold text-danger tabular-nums">{x.minutes} min</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="font-heading text-xl font-bold">Absents à l’appel</h2>
          {b.absents.length === 0 ? (
            <p className="card p-4 text-sm text-ink-600">Aucun patient absent à l’appel en ce moment.</p>
          ) : (
            <ul className="card divide-y divide-navy-100 p-0">
              {b.absents.map((x) => (
                <li key={`${x.number}-${x.where}`} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <span className="w-12 text-center font-heading text-lg font-bold text-navy-700">{x.number}</span>
                  <span className="min-w-0 flex-1">{x.where}</span>
                  <span className="text-ink-600">
                    {x.absences} appel{x.absences > 1 ? 's' : ''} sans réponse
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="space-y-3">
        <h2 className="font-heading text-xl font-bold">Retrouver un patient</h2>
        <PatientLookup />
      </section>

      <section className="space-y-2">
        <h2 className="font-heading text-xl font-bold">Téléphones connectés</h2>
        <p className="flex flex-wrap gap-2">
          {b.phones.length === 0 && <span className="text-sm text-ink-600">Aucun.</span>}
          {b.phones.map((p) => (
            <span key={p.label} className="rounded-[8px] bg-white px-3 py-1.5 text-sm shadow-sm">
              {p.label} · <b>{p.n}</b>
            </span>
          ))}
        </p>
      </section>
    </div>
  )
}

function Tile({ label, value, sub, tone }: { label: string; value: number; sub?: string; tone?: 'gold' }) {
  return (
    <div className={`card p-4 ${tone === 'gold' ? 'border-s-4 border-gold-500' : ''}`}>
      <p className="text-xs font-semibold text-ink-600">{label}</p>
      <p className="font-heading text-3xl font-bold tabular-nums">{value}</p>
      {sub && <p className="text-xs text-ink-600">{sub}</p>}
    </div>
  )
}

function PatientLookup() {
  const [info, setInfo] = useState<ExitInfo | null>(null)
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const load = async (id: number) => {
    const r = await call(() => exitCheck({ patientId: id }))
    if (r) setInfo(r)
    setAsk(false)
  }
  const p = info?.card.patient
  const d = info?.card.destination
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="card p-4">
        <PatientSearch search={(text) => findPatients({ q: text })} onPick={(x) => void load(x.id)} />
      </div>
      {info && p && (
        <div className="card space-y-3 p-4">
          <PatientHeader p={p} />
          <p className="text-sm">
            <b>{STATUS[p.status]}</b>
            {p.left_reason ? ` · ${p.left_reason}` : ''}
            {d?.kind === 'salle' ? ` · en file : ${d.name} (${d.ahead} avant lui)` : d?.kind === 'consultation' ? ` · en consultation : ${d.name}` : ''}
          </p>
          {info.card.referrals.length > 0 && (
            <ul className="text-sm">
              {info.card.referrals.map((r) => (
                <li key={r.id} className="flex justify-between border-b border-navy-100 py-1">
                  <span>{r.name}</span>
                  <span className="text-ink-600">
                    {REF[r.status]}
                    {r.absences ? ` · ${r.absences} absence${r.absences > 1 ? 's' : ''}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {info.basket ? (
            <div className="space-y-2 rounded-[10px] bg-cream-50 p-3 text-sm">
              <p>
                <b>Bon remis</b> à {new Date(info.basket.given_at!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                {info.basket.given_by ? ` par ${info.basket.given_by}` : ''} · ligne « {info.basket.full_name} »
              </p>
              {!ask ? (
                <Btn variant="dangerQuiet" size="sm" onClick={() => setAsk(true)}>
                  Annuler ce bon (erreur)…
                </Btn>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span>Le bon redevient disponible pour cette ligne de la liste.</span>
                  <Btn variant="quiet" size="sm" onClick={() => setAsk(false)}>
                    Non
                  </Btn>
                  <Btn
                    variant="danger"
                    size="sm"
                    busy={busy}
                    onClick={async () => {
                      setBusy(true)
                      const ok = await call(() => cancelBasket({ eligibilityId: info.basket!.id }))
                      setBusy(false)
                      if (ok) {
                        toast.success('Bon annulé')
                        void load(p.id)
                      }
                    }}
                  >
                    Annuler le bon
                  </Btn>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-ink-600">Pas de bon remis.</p>
          )}
        </div>
      )}
    </div>
  )
}
