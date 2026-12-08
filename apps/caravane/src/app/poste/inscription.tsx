'use client'

import { useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { call, newKey, useDraft } from '@/components/station-kit'
import { findPatients, registerPatient, updatePatient, type Duplicate } from './actions'

type Form = { clientKey: string; fullName: string; age: string; sex: '' | 'F' | 'M'; cin: string }
const EMPTY: Form = { clientKey: '', fullName: '', age: '', sex: '', cin: '' }
type Recent = { id?: number; number: number; fullName: string; age: number | null; sex: 'F' | 'M' | null; cin: string | null }

export function Inscription() {
  const [f, setF, clear] = useDraft<Form>('inscription', EMPTY)
  const [busy, setBusy] = useState(false)
  const [dups, setDups] = useState<Duplicate[] | null>(null)
  const [done, setDone] = useState<number | null>(null)
  // Recent registrations of this phone: memory only (names never stay on the phone).
  const [recent, setRecent] = useState<Recent[]>([])

  async function submit(confirmDuplicate = false) {
    const age = f.age === '' ? null : Number(f.age)
    if (f.fullName.trim().length < 3) return void toast.error('Indiquez le nom complet.')
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 120)) return void toast.error('Âge invalide.')
    // The key is created once per person: a retry after a Wi-Fi cut gets the same number back.
    const clientKey = f.clientKey || newKey()
    if (!f.clientKey) setF({ ...f, clientKey })
    setBusy(true)
    const res = await call(() => registerPatient({ clientKey, fullName: f.fullName, age, sex: f.sex || null, cin: f.cin || null, confirmDuplicate }))
    setBusy(false)
    if (!res) return
    if (res.duplicates.length) return setDups(res.duplicates)
    setDups(null)
    setDone(res.number!)
    setRecent((r) => [{ number: res.number!, fullName: f.fullName.trim(), age, sex: f.sex || null, cin: f.cin || null }, ...r].slice(0, 8))
    clear()
  }

  if (done !== null)
    return (
      <div className="space-y-5 text-center">
        <p className="text-lg font-semibold text-ink-600">Écrire sur la carte du patient :</p>
        <p className="font-heading text-[7rem] font-bold leading-none text-navy-700 tabular-nums">{done}</p>
        <Btn variant="primary" size="xl" className="w-full" onClick={() => setDone(null)}>
          Inscription suivante
        </Btn>
        <RecentList items={recent} onFixed={(r) => setRecent((all) => all.map((x) => (x.number === r.number ? r : x)))} />
      </div>
    )

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
        className="card space-y-4 p-4"
      >
        <div>
          <Label htmlFor="i-name">Nom complet</Label>
          <input id="i-name" className="field text-lg" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} autoCapitalize="words" autoComplete="off" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="i-age">Âge</Label>
            <input id="i-age" className="field text-lg" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
          </div>
          <div>
            <Label>Sexe</Label>
            <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-navy-100/60 p-1" role="radiogroup" aria-label="Sexe">
              {(['F', 'M'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={f.sex === s}
                  onClick={() => setF({ ...f, sex: f.sex === s ? '' : s })}
                  className={`min-h-11 rounded-[9px] font-semibold transition ${f.sex === s ? 'bg-white text-navy-900 shadow-sm' : 'text-ink-600'}`}
                >
                  {s === 'F' ? 'Femme' : 'Homme'}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <Label htmlFor="i-cin" hint="Facultatif">
            CIN
          </Label>
          <input id="i-cin" className="field uppercase" value={f.cin} onChange={(e) => setF({ ...f, cin: e.target.value })} autoCapitalize="characters" autoComplete="off" />
        </div>
        {!dups && (
          <Btn type="submit" variant="primary" size="xl" className="w-full" busy={busy}>
            Inscrire
          </Btn>
        )}
      </form>

      {dups && (
        <div className="card space-y-3 border-s-4 border-gold-500 p-4">
          <p className="font-heading text-lg font-bold">Déjà inscrit ?</p>
          <p className="text-sm text-ink-600">Une personne qui ressemble est déjà inscrite :</p>
          <ul className="space-y-2">
            {dups.map((d) => (
              <li key={d.number} className="flex items-center gap-3 rounded-[10px] bg-cream-50 p-2">
                <span className="w-14 text-center font-heading text-2xl font-bold text-navy-700">{d.number}</span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-semibold">{d.fullName}</span>
                  {d.age !== null ? `${d.age} ans` : ''}
                  {d.cin ? ` · ${d.cin}` : ''}
                </span>
                <Btn
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    clear()
                    setDups(null)
                    setDone(d.number)
                    toast.info(`Même personne : n° ${d.number}`)
                  }}
                >
                  C’est elle
                </Btn>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 border-t border-navy-100 pt-3">
            <Btn variant="primary" size="lg" busy={busy} onClick={() => submit(true)}>
              Personne différente : inscrire
            </Btn>
            <Btn variant="quiet" onClick={() => setDups(null)}>
              Corriger la saisie
            </Btn>
          </div>
        </div>
      )}

      <RecentList items={recent} onFixed={(r) => setRecent((all) => all.map((x) => (x.number === r.number ? r : x)))} />
    </div>
  )
}

/** Last registrations of this phone, fixable until the patient reaches Zone A. */
function RecentList({ items, onFixed }: { items: Recent[]; onFixed: (r: Recent) => void }) {
  const [editing, setEditing] = useState<number | null>(null)
  if (!items.length) return null
  return (
    <section className="text-start">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-600">Dernières inscriptions de ce téléphone</p>
      <ul className="card divide-y divide-navy-100 p-0">
        {items.map((r) => (
          <li key={r.number}>
            {editing === r.number ? (
              <FixForm
                r={r}
                onDone={(next) => {
                  setEditing(null)
                  if (next) onFixed(next)
                }}
              />
            ) : (
              <button type="button" className="flex w-full items-center gap-3 px-3 py-2 text-start hover:bg-navy-100/40" onClick={() => setEditing(r.number)}>
                <span className="w-12 text-center font-heading text-lg font-bold text-navy-700">{r.number}</span>
                <span className="min-w-0 flex-1 truncate">{r.fullName}</span>
                <span className="text-xs font-semibold text-navy-700">Corriger</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function FixForm({ r, onDone }: { r: Recent; onDone: (next: Recent | null) => void }) {
  const [f, setF] = useState({ fullName: r.fullName, age: r.age === null ? '' : String(r.age), sex: r.sex ?? '', cin: r.cin ?? '' })
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    // The patient id is looked up by number (this phone only keeps the number and name in memory).
    const found = await call(() => findPatients({ q: String(r.number) }))
    const id = found?.[0]?.id
    if (!id) {
      setBusy(false)
      return
    }
    const age = f.age === '' ? null : Number(f.age)
    const res = await call(() => updatePatient({ id, fullName: f.fullName, age, sex: (f.sex || null) as 'F' | 'M' | null, cin: f.cin || null }))
    setBusy(false)
    if (res === null) return
    toast.success(`N° ${r.number} corrigé`)
    onDone({ ...r, fullName: f.fullName, age, sex: (f.sex || null) as 'F' | 'M' | null, cin: f.cin || null })
  }
  return (
    <div className="space-y-2 bg-cream-50 p-3">
      <input className="field" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} aria-label="Nom complet" />
      <div className="grid grid-cols-3 gap-2">
        <input className="field" inputMode="numeric" value={f.age} onChange={(e) => setF({ ...f, age: e.target.value.replace(/\D/g, '').slice(0, 3) })} aria-label="Âge" placeholder="Âge" />
        <select className="field" value={f.sex} onChange={(e) => setF({ ...f, sex: e.target.value as '' | 'F' | 'M' })} aria-label="Sexe">
          <option value="">Sexe ?</option>
          <option value="F">Femme</option>
          <option value="M">Homme</option>
        </select>
        <input className="field uppercase" value={f.cin} onChange={(e) => setF({ ...f, cin: e.target.value })} aria-label="CIN" placeholder="CIN" />
      </div>
      <div className="flex gap-2">
        <Btn variant="quiet" onClick={() => onDone(null)}>
          Annuler
        </Btn>
        <Btn variant="primary" className="ms-auto" busy={busy} onClick={save}>
          Enregistrer
        </Btn>
      </div>
    </div>
  )
}
