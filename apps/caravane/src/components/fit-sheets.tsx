'use client'

import { useEffect } from 'react'

const MAX_MM = 275 // A4 (297 mm) minus the 10 mm print margins, with 2 mm of safety
const mm = (px: number) => (px * 25.4) / 96

/**
 * Patient sheets depend on the settings (number of specialties and readings). If one is taller
 * than an A4 page, it is scaled down just enough to fit: one sheet = one page, always.
 * The screen preview has the same content width as the printed page, so the measure holds.
 * (A transform inside a fixed-height box: Chrome paginates it reliably, unlike CSS zoom.)
 */
export function FitSheets() {
  useEffect(() => {
    for (const body of document.querySelectorAll<HTMLElement>('.sheet-fit')) {
      const box = body.parentElement!
      body.style.transform = ''
      body.style.width = ''
      box.style.height = ''
      const h = mm(body.getBoundingClientRect().height)
      if (h <= MAX_MM) continue
      const k = Math.floor((MAX_MM / h) * 1000) / 1000
      body.style.transformOrigin = 'top left'
      body.style.transform = `scale(${k})`
      body.style.width = `${100 / k}%`
      box.style.height = `${MAX_MM}mm`
      box.style.overflow = 'hidden'
    }
    document.body.dataset.fitted = '1'
  }, [])
  return null
}
