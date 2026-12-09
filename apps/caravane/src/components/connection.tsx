'use client'

import { useEffect, useState } from 'react'

// Every phone screen: checks the laptop every 3 s. If Wi-Fi drops, a clear banner says that
// what was typed is kept on the phone and will be sent when the connection returns.
// After a wipe, the server's "day id" changes: the phone then erases its saved drafts.

const DAY_KEY = 'caravane:day'
const DRAFT_PREFIX = 'caravane:draft:'

function purgeDrafts() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(DRAFT_PREFIX)) localStorage.removeItem(k)
  } catch {}
}

export function ConnectionBanner() {
  const [online, setOnline] = useState(true)

  useEffect(() => {
    let stop = false
    let failures = 0
    async function ping() {
      if (document.visibilityState === 'hidden') return // screen off: save the battery
      try {
        const ctrl = new AbortController()
        const t = setTimeout(() => ctrl.abort(), 4000)
        const res = await fetch('/api/ping', { cache: 'no-store', signal: ctrl.signal })
        clearTimeout(t)
        const data = (await res.json()) as { dayId: string }
        if (stop) return
        failures = 0
        setOnline(true)
        try {
          const known = localStorage.getItem(DAY_KEY)
          if (known && known !== data.dayId) purgeDrafts()
          localStorage.setItem(DAY_KEY, data.dayId)
        } catch {}
      } catch {
        if (stop) return
        failures++
        if (failures >= 2) setOnline(false) // one miss can be a blip; two is a real cut
      }
    }
    void ping()
    const id = setInterval(ping, 3000)
    const wake = () => document.visibilityState === 'visible' && void ping()
    document.addEventListener('visibilitychange', wake)
    return () => {
      stop = true
      clearInterval(id)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  if (online) return null
  return (
    <div role="alert" className="sticky top-0 z-50 bg-danger px-4 py-3 text-center text-sm font-semibold text-white">
      Connexion au Wi-Fi de la caravane perdue. Ce qui est saisi reste sur ce téléphone : quand ce bandeau disparaît, appuyez de nouveau sur le bouton.
    </div>
  )
}
