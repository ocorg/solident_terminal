'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Btn } from '@/components/ui'

type Result = { ok: number; fail: number; times: number[] }

export function ConnectionTest() {
  const [running, setRunning] = useState(false)
  const [r, setR] = useState<Result | null>(null)
  const [storage, setStorage] = useState<boolean | null>(null)

  async function start() {
    setRunning(true)
    const res: Result = { ok: 0, fail: 0, times: [] }
    setR({ ...res })
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now()
      try {
        const ctrl = new AbortController()
        const timer = setTimeout(() => ctrl.abort(), 4000)
        const x = await fetch(`/api/ping?i=${i}`, { cache: 'no-store', signal: ctrl.signal })
        clearTimeout(timer)
        if (!x.ok) throw new Error()
        res.ok++
        res.times.push(Math.round(performance.now() - t0))
      } catch {
        res.fail++
      }
      setR({ ...res, times: [...res.times] })
      await new Promise((ok) => setTimeout(ok, 250))
    }
    // Drafts are kept on the phone when Wi-Fi drops: check that this browser allows it.
    try {
      localStorage.setItem('caravane:test', '1')
      setStorage(localStorage.getItem('caravane:test') === '1')
      localStorage.removeItem('caravane:test')
    } catch {
      setStorage(false)
    }
    setRunning(false)
  }

  const avg = r && r.times.length ? Math.round(r.times.reduce((a, b) => a + b, 0) / r.times.length) : null
  const verdict = !r || running ? null : r.fail === 0 && (avg ?? 999) < 500 ? 'ok' : r.ok > 15 ? 'moyen' : 'ko'

  return (
    <div className="space-y-4">
      <Btn variant="primary" size="xl" className="w-full" busy={running} onClick={start}>
        {r ? 'Relancer le test' : 'Lancer le test'}
      </Btn>
      {r && (
        <div className="card grid grid-cols-3 gap-2 p-4 text-center">
          <div>
            <p className="font-heading text-3xl font-bold text-success">{r.ok}</p>
            <p className="text-xs text-ink-600">réussis</p>
          </div>
          <div>
            <p className={`font-heading text-3xl font-bold ${r.fail ? 'text-danger' : ''}`}>{r.fail}</p>
            <p className="text-xs text-ink-600">échecs</p>
          </div>
          <div>
            <p className="font-heading text-3xl font-bold">{avg ?? '—'}</p>
            <p className="text-xs text-ink-600">ms en moyenne</p>
          </div>
        </div>
      )}
      {verdict && (
        <p
          className={`rounded-[12px] border-s-4 p-4 font-semibold ${verdict === 'ok' ? 'border-success bg-success/10 text-success' : verdict === 'moyen' ? 'border-gold-500 bg-gold-100 text-gold-700' : 'border-danger bg-danger/10 text-danger'}`}
        >
          {verdict === 'ok'
            ? 'Connexion bonne. Ce téléphone est prêt.'
            : verdict === 'moyen'
              ? 'Connexion instable : rapprochez-vous du routeur, ou vérifiez que le téléphone reste sur le Wi-Fi de la caravane (pas les données mobiles).'
              : 'Pas de connexion à l’ordinateur. Vérifiez le Wi-Fi (réseau de la caravane, « rester connecté » si le téléphone dit « pas d’internet ») et l’adresse.'}
        </p>
      )}
      {storage === false && <p className="rounded-[12px] border-s-4 border-danger bg-danger/10 p-4 text-sm text-danger">Ce navigateur bloque l’enregistrement local (navigation privée ?). Ouvrez l’adresse dans un onglet normal.</p>}
      <Link href="/" className="block text-center text-sm font-semibold text-navy-700 underline">
        Retour
      </Link>
    </div>
  )
}
