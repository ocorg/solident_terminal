import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import QRCode from 'qrcode'
import { isLaptop } from '@/lib/auth'
import { db, getCaravan } from '@/lib/db'
import { lanAddresses } from '@/lib/net'
import { AutoRefresh } from './auto-refresh'
import { SetupForm } from './setup-form'
import { APP_NAME } from '@/lib/defaults'

export const metadata: Metadata = { title: 'Accueil' }
export const dynamic = 'force-dynamic'

// Wi-Fi QR format understood by the phones' camera apps (Android and iPhone).
const wifiEsc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1')
const svg = (text: string) => QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#123a4f', light: '#ffffff' } })

/** Laptop screen: first setup, then the address + QR codes for the phones. Laptop only. */
export default async function AccueilPage() {
  if (!(await isLaptop()))
    return (
      <main className="mx-auto max-w-md p-6 text-center">
        <h1 className="font-heading text-2xl font-bold">Écran réservé à l’ordinateur</h1>
        <p className="mt-2 text-ink-600">
          Cet écran s’ouvre sur l’ordinateur de la caravane, avec le fichier « Demarrer-Caravane-Solident » (double-clic). Sur un téléphone, utilisez le code du jour.
        </p>
        <Link href="/connexion" className="btn btn-primary mt-6">
          Se connecter
        </Link>
      </main>
    )

  const caravan = getCaravan()
  if (!caravan)
    return (
      <main className="mx-auto max-w-2xl p-6 sm:p-10">
        <p className="text-sm font-semibold uppercase tracking-wide text-gold-700">Association Solident</p>
        <h1 className="font-heading text-3xl font-bold">Nouvelle Caravane Solident</h1>
        <p className="mt-1 text-ink-600">Créez la caravane. Vous pourrez ensuite régler les spécialités, les salles et les mesures dans « Préparation ».</p>
        <div className="mt-6">
          <SetupForm />
        </div>
      </main>
    )

  const port = (((await headers()).get('host') ?? '').split(':')[1] ?? '80').trim()
  const addresses = lanAddresses()
  const main = addresses[0]?.address
  const url = main ? `http://${main}${port === '80' ? '' : `:${port}`}` : null
  const appQr = url ? await svg(url) : null
  const wifiQr = caravan.wifi_ssid ? await svg(`WIFI:T:${caravan.wifi_password ? 'WPA' : 'nopass'};S:${wifiEsc(caravan.wifi_ssid)};P:${wifiEsc(caravan.wifi_password)};;`) : null
  const connected = (db().prepare("SELECT COUNT(*) n FROM session WHERE last_seen > strftime('%Y-%m-%dT%H:%M:%fZ','now','-30 seconds')").get() as { n: number }).n

  return (
    <main className="mx-auto max-w-6xl p-6 sm:p-10">
      <AutoRefresh seconds={10} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-gold-700">
            Association Solident · {caravan.status === 'cloturee' ? 'caravane clôturée' : `depuis le ${new Date(`${caravan.day_date}T12:00:00`).toLocaleDateString('fr-FR', { dateStyle: 'full' })}`}
          </p>
          <h1 className="font-heading text-4xl font-bold">{APP_NAME}</h1>
          {caravan.place && <p className="text-lg text-ink-600">{caravan.place}</p>}
        </div>
        <div className="flex gap-2">
          <Link href="/connexion" className="btn btn-ghost">
            Ouvrir l’application ici
          </Link>
          <Link href="/test" className="btn btn-ghost">
            Test de connexion
          </Link>
          <Link href="/imprimer" className="btn btn-ghost">
            Kit papier
          </Link>
        </div>
      </div>

      {url ? (
        <section className="card mt-8 p-6 text-center sm:p-10">
          <p className="text-lg font-semibold text-ink-600">Sur les téléphones, ouvrir :</p>
          <p className="mt-2 break-all font-heading text-5xl font-bold tracking-tight text-navy-700 sm:text-7xl">{url.replace('http://', '')}</p>
          <p className="mt-3 text-ink-600">Puis entrer le code du jour.</p>
        </section>
      ) : (
        <section className="card mt-8 border-s-4 border-danger p-6">
          <p className="font-heading text-xl font-bold text-danger">Aucun réseau détecté</p>
          <p className="mt-1 text-ink-600">Connectez l’ordinateur au routeur de la caravane (Wi-Fi ou câble), puis rechargez cette page.</p>
        </section>
      )}

      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <section className="card p-6 text-center">
          <p className="font-heading text-xl font-bold">1. Rejoindre le Wi-Fi</p>
          {wifiQr ? (
            <>
              <div className="mx-auto mt-4 w-64 max-w-full [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: wifiQr }} />
              <p className="mt-3 text-lg">
                Réseau <strong>{caravan.wifi_ssid}</strong>
              </p>
              <p className="text-sm text-ink-600">Scanner avec l’appareil photo du téléphone. Si le téléphone dit « pas d’internet », choisir « rester connecté ».</p>
            </>
          ) : (
            <p className="mt-4 text-ink-600">Renseignez le nom et le mot de passe du Wi-Fi dans Préparation pour afficher ce QR code.</p>
          )}
        </section>
        <section className="card p-6 text-center">
          <p className="font-heading text-xl font-bold">2. Ouvrir l’application</p>
          {appQr ? (
            <>
              <div className="mx-auto mt-4 w-64 max-w-full [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: appQr }} />
              <p className="mt-3 text-sm text-ink-600">Scanner une fois connecté au Wi-Fi de la caravane.</p>
            </>
          ) : (
            <p className="mt-4 text-ink-600">En attente d’un réseau.</p>
          )}
        </section>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card border-s-4 border-navy-700 p-4">
          <p className="text-sm font-semibold text-ink-600">Téléphones connectés</p>
          <p className="font-heading text-3xl font-bold">{connected}</p>
          <p className="text-xs text-ink-600">actifs dans les 30 dernières secondes</p>
        </div>
        <div className="card p-4 sm:col-span-2">
          <p className="text-sm font-semibold text-ink-600">Adresses de cet ordinateur</p>
          <ul className="mt-1 text-sm">
            {addresses.length ? (
              addresses.map((a) => (
                <li key={a.address}>
                  {a.address} <span className="text-ink-600">({a.name})</span>
                </li>
              ))
            ) : (
              <li className="text-ink-600">Aucune</li>
            )}
          </ul>
          <p className="mt-1 text-xs text-ink-600">Si l’adresse change en cours de journée, les QR codes changent aussi : réservez une adresse fixe pour l’ordinateur dans le routeur.</p>
        </div>
      </div>
    </main>
  )
}
