import { redirect } from 'next/navigation'
import { getSession, isLaptop } from '@/lib/auth'
import { getCaravan } from '@/lib/db'

export const dynamic = 'force-dynamic'

// Entry point: the laptop goes to its Accueil screen; phones to the PIN, then their station.
export default async function Home() {
  if (!getCaravan()) redirect((await isLaptop()) ? '/accueil' : '/connexion')
  const s = await getSession()
  if (!s) redirect((await isLaptop()) ? '/accueil' : '/connexion')
  if (!s.station) redirect('/station')
  redirect(s.station === 'preparation' ? '/preparation' : s.station === 'coordination' ? '/coordination' : '/poste')
}
