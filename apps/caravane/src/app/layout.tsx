import type { Metadata, Viewport } from 'next'
import { Montserrat, Poppins } from 'next/font/google'
import { Toaster } from 'sonner'
import './globals.css'
import { APP_NAME } from '@/lib/defaults'

// next/font downloads the fonts at build time and serves them from the laptop: no request
// leaves the local network on the caravan day.
const poppins = Poppins({ variable: '--font-poppins', subsets: ['latin'], weight: ['600', '700'] })
const montserrat = Montserrat({ variable: '--font-montserrat', subsets: ['latin'], weight: ['400', '500', '600', '700'] })

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s | ${APP_NAME}` },
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { themeColor: '#1E5470', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${poppins.variable} ${montserrat.variable} h-full antialiased`}>
      <body className="min-h-full bg-cream-50 font-sans text-navy-900">
        {children}
        <Toaster position="top-center" richColors duration={3500} />
      </body>
    </html>
  )
}
