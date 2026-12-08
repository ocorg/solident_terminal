'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/** Refreshes a server page every few seconds (laptop Accueil: connected phones, address changes). */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter()
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000)
    return () => clearInterval(id)
  }, [router, seconds])
  return null
}
