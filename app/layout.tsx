import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import NavBar from '@/components/NavBar'
import SportFooter from '@/components/SportFooter'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Analytics } from '@vercel/analytics/next'

export const metadata: Metadata = {
  title: {
    template: '%s · Sports Stats',
    default: 'Sports Stats',
  },
  description: 'NFL, NBA and MLB team analytics — rankings, matchups, and weekly scores.',
}

// Font files live in app/fonts, so builds need no network request to Google.
// globals.css maps these to --font-serif / --font-sans / --font-mono.
const newsreader = localFont({
  src: [
    { path: './fonts/newsreader-latin-wght-normal.woff2', weight: '200 800', style: 'normal' },
    { path: './fonts/newsreader-latin-wght-italic.woff2', weight: '200 800', style: 'italic' },
  ],
  variable: '--font-newsreader',
})
const inter = localFont({ src: './fonts/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--font-inter' })
const robotoMono = localFont({ src: './fonts/roboto-mono-latin-wght-normal.woff2', weight: '100 700', variable: '--font-roboto-mono' })

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className={`${newsreader.variable} ${inter.variable} ${robotoMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          (function(){
            var saved = localStorage.getItem('theme');
            var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            var theme = saved || (prefersDark ? 'dark' : 'light');
            document.documentElement.setAttribute('data-theme', theme);
          })();
        ` }} />
      </head>
      <body className="site-body">
        <NavBar />
        <main className="site-main">
          {children}
        </main>
        <SportFooter updatedAt={new Date().toISOString()} />
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  )
}
