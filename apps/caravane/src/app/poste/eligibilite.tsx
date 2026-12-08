'use client'

import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Btn, Label } from '@/components/ui'
import { call, newKey, useDraft, useQueue } from '@/components/station-kit'
import type { Candidate } from '@/lib/eligibility'
import { addEntry, deleteEntry, importEntries } from './liste-actions'

export type ListeTotals = { total: number; given: number; seul: number; pages: { page: number | null; count: number; maxLine: number | null }[] }
type Form = { clientKey: string; fullName: string; cin: string; page: string; line: string }
const EMPTY: Form = { clientKey: '', fullName: '', cin: '', page: '1', line: '1' }
type Recent = { id: number; fullName: string; cin: string; page: string; line: string }

const num = (s: string) => (s === '' ? null : Number(s))

/** Typing the paper eligibility list, the day before, from several phones at once. */
export function Eligibilite() {
  const { data: q } = useQueue<ListeTotals>('kind=liste')
  const [f, setF, clear] = useDraft<Form>('liste', EMPTY)
  const [busy, setBusy] = useState(false)
  const [dups, setDups] = useState<Candidate[] | null>(null)
  const [recent, setRecent] = useState<Recent[]>([])
  const nameRef = useRef<HTMLInputElement>(null)

  /** Next line on the same page; the name and CIN are emptied, focus back on the name. */
  function next() {
    const line = f.line === '' ? '' : String(Number(f.line) + 1)
    clear()
    setF({ ...EMPTY, page: f.page, line })
    setDups(null)
    nameRef.current?.focus()
  }

  async function submit(force = false) {
    if (f.fullName.trim().length < 3) return void toast.error('Indiquez le nom complet.')
    const clientKey = f.clientKey || newKey()
    if (!f.clientKey) setF({ ...f, clientKey })
    setBusy(true)
    const r = await call(() => addEntry({ clientKey, fullName: f.fullName, cin: f.cin || null, page: num(f.page), line: num(f.line), force }))
    setBusy(false)
    if (!r) return
    if (r.duplicates.length) return setDups(r.duplicates)
    setRecent((x) => [{ id: r.id!, fullName: f.fullName.trim(), cin: f.cin.trim(), page: f.page, line: f.line }, ...x].slice(0, 10))
    next()
  }

  const currentPage = q?.pages.find((p) => String(p.page ?? '') === f.page)

  return (
    <div className="space-y-5">
      <div className="card flex items-baseline justify-between gap-3 p-4">
        <p className="text-sm font-semibold text-ink-600">Lignes saisies (tous les téléphones)</p>
        <p className="font-heading text-4xl font-bold tabular-nums">{q?.total ?? '…'}</p>
      </div>

      <form
        className="card space-y-4 p-4"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="l-page">Page</Label>
            <input id="l-page" className="field text-center text-lg" inputMode="numeric" value={f.page} onChange={(e) => setF({ ...f, page: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
          </div>
          <div>
            <Label htmlFor="l-line">Ligne</Label>
            <input id="l-line" className="field text-center text-lg" inputMode="numeric" value={f.line} onChange={(e) => setF({ ...f, line: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
          </div>
        </div>
        {currentPage && (
          <p className="-mt-2 text-xs text-ink-600">
            Page {f.page} : {currentPage.count} ligne{currentPage.count > 1 ? 's' : ''} déjà saisie{currentPage.count > 1 ? 's' : ''}
            {currentPage.maxLine ? ` (jusqu’à la ligne ${currentPage.maxLine})` : ''}
          </p>
        )}
        <div>
          <Label htmlFor="l-name">Nom complet</Label>
          <input ref={nameRef} id="l-name" className="field text-lg" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} autoCapitalize="words" autoComplete="off" enterKeyHint="next" />
        </div>
        <div>
          <Label htmlFor="l-cin" hint="Facultatif">
            CIN
          </Label>
          <input id="l-cin" className="field text-lg uppercase" value={f.cin} onChange={(e) => setF({ ...f, cin: e.target.value.slice(0, 20) })} autoCapitalize="characters" autoComplete="off" enterKeyHint="done" />
        </div>
        {!dups && (
          <Btn type="submit" variant="primary" size="xl" className="w-full" busy={busy}>
            Ajouter à la liste
          </Btn>
        )}
      </form>

      {dups && (
        <div className="card space-y-3 border-s-4 border-gold-500 p-4">
          <p className="font-heading text-lg font-bold">Déjà dans la liste ?</p>
          <ul className="space-y-2">
            {dups.map((d) => (
              <li key={d.id} className="rounded-[10px] bg-cream-50 p-3 text-sm">
                <p className="font-semibold">{d.full_name}</p>
                <p className="text-ink-600">
                  {d.cin ? `CIN ${d.cin}` : 'Sans CIN'}
                  {d.page !== null ? ` · p. ${d.page}` : ''}
                  {d.line !== null ? `, l. ${d.line}` : ''}
                  {d.entered_by ? ` · saisi par ${d.entered_by}` : ''}
                </p>
                {d.match === 'cin' && <p className="mt-1 font-semibold text-danger">Même CIN</p>}
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 border-t border-navy-100 pt-3">
            <Btn variant="primary" size="lg" onClick={next}>
              C’est un doublon : ne pas ajouter
            </Btn>
            <Btn variant="secondary" busy={busy} onClick={() => submit(true)}>
              Personne différente : ajouter
            </Btn>
            <Btn variant="quiet" onClick={() => setDups(null)}>
              Corriger la saisie
            </Btn>
          </div>
        </div>
      )}

      {recent.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Mes dernières saisies</p>
          <ul className="card divide-y divide-navy-100 p-0">
            {recent.map((r) => (
              <RecentRow key={r.id} r={r} onDeleted={() => setRecent((x) => x.filter((y) => y.id !== r.id))} />
            ))}
          </ul>
        </section>
      )}

      {q && q.pages.length > 0 && (
        <section className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-ink-600">Par page</p>
          <div className="flex flex-wrap gap-2">
            {q.pages.map((p) => (
              <span key={String(p.page)} className="rounded-[8px] bg-white px-3 py-1.5 text-sm shadow-sm">
                {p.page === null ? 'Sans page' : `p. ${p.page}`} · <b>{p.count}</b>
              </span>
            ))}
          </div>
        </section>
      )}

      <CsvImport />
    </div>
  )
}

function RecentRow({ r, onDeleted }: { r: Recent; onDeleted: () => void }) {
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{r.fullName}</span>
        <span className="block text-xs text-ink-600">
          {r.cin ? `CIN ${r.cin.toUpperCase()} · ` : ''}p. {r.page || '?'}, l. {r.line || '?'}
        </span>
      </span>
      {ask ? (
        <>
          <Btn variant="quiet" size="sm" onClick={() => setAsk(false)}>
            Non
          </Btn>
          <Btn
            variant="danger"
            size="sm"
            busy={busy}
            onClick={async () => {
              setBusy(true)
              const ok = await call(() => deleteEntry({ id: r.id }))
              setBusy(false)
              if (ok) {
                toast.success('Ligne supprimée')
                onDeleted()
              }
            }}
          >
            Supprimer
          </Btn>
        </>
      ) : (
        <Btn variant="dangerQuiet" size="sm" onClick={() => setAsk(true)}>
          Supprimer…
        </Btn>
      )}
    </li>
  )
}

// ───────── CSV import (list typed in Excel) ─────────
type Row = { fullName: string; cin: string | null; page: number | null; line: number | null }

/** Excel "CSV (séparateur : point-virgule)" is often Windows-1252: try UTF-8 first. */
function decode(buf: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}

export function parseCsv(text: string): Row[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return []
  const sep = [';', '\t', ','].map((c) => [c, lines[0]!.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0]
  const cells = (l: string) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1').trim())
  const head = cells(lines[0]!).map((h) => h.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, ''))
  const find = (re: RegExp) => head.findIndex((h) => re.test(h))
  let col = { name: 0, cin: 1, page: 2, line: 3 }
  let body = lines
  if (head.some((h) => /nom|name/.test(h))) {
    col = { name: find(/nom|name/), cin: find(/cin|carte/), page: find(/page/), line: find(/ligne|line|n°|num/) }
    body = lines.slice(1)
  }
  const n = (v: string | undefined) => (v && /^\d+$/.test(v) ? Number(v) : null)
  return body
    .map(cells)
    .map((c) => ({ fullName: c[col.name] ?? '', cin: (col.cin >= 0 && c[col.cin]) || null, page: col.page >= 0 ? n(c[col.page]) : null, line: col.line >= 0 ? n(c[col.line]) : null }))
    .filter((r) => r.fullName.length >= 3)
}

function CsvImport() {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  if (!open)
    return (
      <button type="button" className="w-full py-2 text-sm font-semibold text-ink-600 underline-offset-2 hover:underline" onClick={() => setOpen(true)}>
        La liste a été tapée dans Excel ? Importer un fichier CSV
      </button>
    )
  return (
    <section className="card space-y-3 p-4">
      <p className="font-heading text-lg font-bold">Importer un fichier CSV</p>
      <p className="text-sm text-ink-600">Dans Excel : Fichier → Enregistrer sous → « CSV (séparateur : point-virgule) ». Colonnes : Nom, CIN, Page, Ligne (CIN, page et ligne facultatifs).</p>
      <input
        type="file"
        accept=".csv,text/csv,text/plain"
        className="block w-full text-sm"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const parsed = parseCsv(decode(await file.arrayBuffer()))
          setRows(parsed)
          if (!parsed.length) toast.error('Aucune ligne lisible dans ce fichier.')
        }}
      />
      {rows && rows.length > 0 && (
        <>
          <p className="text-sm">
            <b>{rows.length}</b> lignes lues. Exemple : {rows[0]!.fullName}
            {rows[0]!.cin ? ` · ${rows[0]!.cin}` : ''}
          </p>
          <Btn
            variant="primary"
            size="lg"
            className="w-full"
            busy={busy}
            onClick={async () => {
              setBusy(true)
              let added = 0
              let skipped = 0
              for (let i = 0; i < rows.length; i += 500) {
                const r = await call(() => importEntries({ rows: rows.slice(i, i + 500) }))
                if (!r) break
                added += r.added
                skipped += r.skipped
              }
              setBusy(false)
              toast.success(`${added} ajoutée${added > 1 ? 's' : ''}, ${skipped} déjà dans la liste`)
              setRows(null)
              setOpen(false)
            }}
          >
            Importer {rows.length} lignes
          </Btn>
        </>
      )}
      <Btn variant="quiet" onClick={() => (setOpen(false), setRows(null))}>
        Fermer
      </Btn>
    </section>
  )
}
