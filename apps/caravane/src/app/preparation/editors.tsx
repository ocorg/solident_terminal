'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import type { ReadingDef, Specialty } from '@/lib/db'
import { FORM_TYPE_LABEL, READING_KIND_LABEL } from '@/lib/defaults'
import { changePin, deleteReading, deleteSpecialty, move, saveInfo, saveReading, saveSpecialty } from './actions'

const STATUS_LABEL = { preparation: 'En préparation', en_cours: 'En cours (jour J)', cloturee: 'Clôturée' } as const

// ───────── caravan info ─────────
export function InfoForm({ initial }: { initial: { name: string; dayDate: string; place: string; status: keyof typeof STATUS_LABEL; wifiSsid: string; wifiPassword: string } }) {
  const router = useRouter()
  const [f, setF] = useState(initial)
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value })
  const dirty = JSON.stringify(f) !== JSON.stringify(initial)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await saveInfo(f)
    setBusy(false)
    if (res.status === 'error') return void toast.error(res.message)
    toast.success('Informations enregistrées')
    router.refresh()
  }
  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <div>
        <Label htmlFor="i-name">Nom</Label>
        <input id="i-name" className="field" value={f.name} onChange={set('name')} required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="i-date">Date</Label>
          <input id="i-date" type="date" className="field" value={f.dayDate} onChange={set('dayDate')} required />
        </div>
        <div>
          <Label htmlFor="i-status">État</Label>
          <select id="i-status" className="field" value={f.status} onChange={set('status')}>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <Label htmlFor="i-place">Lieu</Label>
        <input id="i-place" className="field" value={f.place} onChange={set('place')} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="i-ssid">Nom du Wi-Fi</Label>
          <input id="i-ssid" className="field" value={f.wifiSsid} onChange={set('wifiSsid')} autoComplete="off" />
        </div>
        <div>
          <Label htmlFor="i-wifi">Mot de passe du Wi-Fi</Label>
          <input id="i-wifi" className="field" value={f.wifiPassword} onChange={set('wifiPassword')} autoComplete="off" />
        </div>
      </div>
      <div className="flex justify-end border-t border-navy-100 pt-4">
        <Btn type="submit" variant="primary" size="lg" busy={busy} disabled={!dirty}>
          Enregistrer
        </Btn>
      </div>
    </form>
  )
}

// ───────── PINs ─────────
export function PinForm() {
  const [which, setWhich] = useState<'day' | 'coord'>('day')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await changePin({ which, pin })
    setBusy(false)
    if (res.status === 'error') return void toast.error(res.message)
    setPin('')
    toast.success(which === 'day' ? 'Code du jour changé : les téléphones de l’équipe doivent se reconnecter' : 'Code coordinateur changé')
  }
  return (
    <form onSubmit={save} className="card space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="p-which">Code à changer</Label>
          <select id="p-which" className="field" value={which} onChange={(e) => setWhich(e.target.value as 'day' | 'coord')}>
            <option value="day">Code du jour (équipe)</option>
            <option value="coord">Code coordinateur</option>
          </select>
        </div>
        <div>
          <Label htmlFor="p-pin" hint={which === 'day' ? '4 à 8 chiffres' : '6 à 8 chiffres'}>
            Nouveau code
          </Label>
          <input id="p-pin" className="field" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
        </div>
      </div>
      <div className="flex justify-end border-t border-navy-100 pt-4">
        <Btn type="submit" variant="primary" busy={busy} disabled={pin.length < (which === 'day' ? 4 : 6)}>
          Changer le code
        </Btn>
      </div>
    </form>
  )
}

// ───────── order buttons ─────────
function MoveButtons({ table, id, first, last }: { table: 'specialty' | 'reading_def'; id: number; first: boolean; last: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function go(dir: -1 | 1) {
    setBusy(true)
    const res = await move({ table, id, dir })
    setBusy(false)
    if (res.status === 'error') return void toast.error(res.message)
    router.refresh()
  }
  const b = 'flex size-10 items-center justify-center rounded-[8px] text-navy-700 transition hover:bg-navy-100 disabled:opacity-30'
  return (
    <div className="flex flex-col">
      <button type="button" className={b} disabled={busy || first} onClick={() => go(-1)} aria-label="Monter">
        ▲
      </button>
      <button type="button" className={b} disabled={busy || last} onClick={() => go(1)} aria-label="Descendre">
        ▼
      </button>
    </div>
  )
}

// ───────── specialties ─────────
export function SpecialtyList({ items }: { items: Specialty[] }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  return (
    <div className="space-y-2">
      <ul className="card divide-y divide-navy-100 p-0">
        {items.map((s, i) => (
          <li key={s.id} className={s.active ? '' : 'opacity-60'}>
            {editing === s.id ? (
              <SpecialtyForm initial={s} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex items-center gap-2 px-3 py-2">
                <MoveButtons table="specialty" id={s.id} first={i === 0} last={i === items.length - 1} />
                <button type="button" onClick={() => setEditing(s.id)} className="min-w-0 flex-1 rounded-[8px] px-2 py-2 text-start hover:bg-navy-100/40">
                  <span className="block font-semibold">
                    {s.name} {s.room && <span className="font-normal text-ink-600">· {s.room}</span>}
                  </span>
                  <span className="block text-xs text-ink-600">
                    {FORM_TYPE_LABEL[s.form_type]}
                    {s.always_last ? ' · toujours en dernier' : ''}
                    {s.active ? '' : ' · désactivée'}
                  </span>
                </button>
              </div>
            )}
          </li>
        ))}
        {editing === 'new' && (
          <li>
            <SpecialtyForm onDone={() => setEditing(null)} />
          </li>
        )}
      </ul>
      {editing !== 'new' && (
        <Btn variant="secondary" onClick={() => setEditing('new')}>
          + Ajouter une spécialité
        </Btn>
      )}
    </div>
  )
}

function SpecialtyForm({ initial, onDone }: { initial?: Specialty; onDone: () => void }) {
  const router = useRouter()
  const [f, setF] = useState({
    name: initial?.name ?? '',
    room: initial?.room ?? '',
    formType: initial?.form_type ?? ('simple' as Specialty['form_type']),
    alwaysLast: !!initial?.always_last,
    active: initial ? !!initial.active : true,
  })
  const [busy, setBusy] = useState<string | null>(null)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy('save')
    const res = await saveSpecialty({ id: initial?.id, ...f })
    setBusy(null)
    if (res.status === 'error') return void toast.error(res.message)
    toast.success('Spécialité enregistrée')
    router.refresh()
    onDone()
  }
  async function remove() {
    if (!initial) return
    setBusy('del')
    const res = await deleteSpecialty({ id: initial.id })
    setBusy(null)
    if (res.status === 'error') return void toast.error(res.message)
    toast.success('Spécialité supprimée')
    router.refresh()
    onDone()
  }
  return (
    <form onSubmit={save} className="space-y-3 bg-cream-50 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="sp-name">Nom</Label>
          <input id="sp-name" className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus />
        </div>
        <div>
          <Label htmlFor="sp-room">Salle</Label>
          <input id="sp-room" className="field" value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} placeholder="Ex. Salle 4, Classe 2B" />
        </div>
      </div>
      <div>
        <Label htmlFor="sp-form">Fiche</Label>
        <select id="sp-form" className="field" value={f.formType} onChange={(e) => setF({ ...f, formType: e.target.value as Specialty['form_type'] })}>
          {Object.entries(FORM_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={f.alwaysLast} onChange={(e) => setF({ ...f, alwaysLast: e.target.checked })} /> Toujours en dernier
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active ce jour-là
      </label>
      <div className="flex flex-wrap items-center gap-2 border-t border-navy-100 pt-3">
        {initial && (
          <Btn variant="dangerQuiet" busy={busy === 'del'} disabled={!!busy} onClick={remove}>
            Supprimer
          </Btn>
        )}
        <Btn variant="quiet" className="ms-auto" onClick={onDone}>
          Annuler
        </Btn>
        <Btn type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy || f.name.trim().length < 2}>
          Enregistrer
        </Btn>
      </div>
    </form>
  )
}

// ───────── Zone A readings ─────────
export function ReadingList({ items }: { items: ReadingDef[] }) {
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  return (
    <div className="space-y-2">
      <ul className="card divide-y divide-navy-100 p-0">
        {items.map((r, i) => (
          <li key={r.id} className={r.active ? '' : 'opacity-60'}>
            {editing === r.id ? (
              <ReadingForm initial={r} onDone={() => setEditing(null)} />
            ) : (
              <div className="flex items-center gap-2 px-3 py-2">
                <MoveButtons table="reading_def" id={r.id} first={i === 0} last={i === items.length - 1} />
                <button type="button" onClick={() => setEditing(r.id)} className="min-w-0 flex-1 rounded-[8px] px-2 py-2 text-start hover:bg-navy-100/40">
                  <span className="block font-semibold">
                    {r.label} {r.unit && <span className="font-normal text-ink-600">({r.unit})</span>}
                  </span>
                  <span className="block text-xs text-ink-600">
                    {READING_KIND_LABEL[r.kind]}
                    {r.active ? '' : ' · désactivée'}
                  </span>
                </button>
              </div>
            )}
          </li>
        ))}
        {editing === 'new' && (
          <li>
            <ReadingForm onDone={() => setEditing(null)} />
          </li>
        )}
      </ul>
      {editing !== 'new' && (
        <Btn variant="secondary" onClick={() => setEditing('new')}>
          + Ajouter une mesure
        </Btn>
      )}
    </div>
  )
}

function ReadingForm({ initial, onDone }: { initial?: ReadingDef; onDone: () => void }) {
  const router = useRouter()
  const [f, setF] = useState({ label: initial?.label ?? '', unit: initial?.unit ?? '', kind: initial?.kind ?? ('number' as ReadingDef['kind']), active: initial ? !!initial.active : true })
  const [busy, setBusy] = useState<string | null>(null)
  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy('save')
    const res = await saveReading({ id: initial?.id, ...f })
    setBusy(null)
    if (res.status === 'error') return void toast.error(res.message)
    toast.success('Mesure enregistrée')
    router.refresh()
    onDone()
  }
  async function remove() {
    if (!initial) return
    setBusy('del')
    const res = await deleteReading({ id: initial.id })
    setBusy(null)
    if (res.status === 'error') return void toast.error(res.message)
    toast.success('Mesure supprimée')
    router.refresh()
    onDone()
  }
  return (
    <form onSubmit={save} className="space-y-3 bg-cream-50 p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Label htmlFor="r-label">Mesure</Label>
          <input id="r-label" className="field" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} required autoFocus />
        </div>
        <div>
          <Label htmlFor="r-unit">Unité</Label>
          <input id="r-unit" className="field" value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="Ex. kg" />
        </div>
      </div>
      <div>
        <Label htmlFor="r-kind">Type</Label>
        <select id="r-kind" className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as ReadingDef['kind'] })}>
          {Object.entries(READING_KIND_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Proposée en Zone A
      </label>
      <div className="flex flex-wrap items-center gap-2 border-t border-navy-100 pt-3">
        {initial && (
          <Btn variant="dangerQuiet" busy={busy === 'del'} disabled={!!busy} onClick={remove}>
            Supprimer
          </Btn>
        )}
        <Btn variant="quiet" className="ms-auto" onClick={onDone}>
          Annuler
        </Btn>
        <Btn type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy || f.label.trim().length < 2}>
          Enregistrer
        </Btn>
      </div>
    </form>
  )
}
