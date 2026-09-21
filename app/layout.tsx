import type { Metadata } from 'next'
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
  description: 'MLB and NFL team analytics — rankings, matchups, and weekly scores.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: `
          (function(){
            var saved = localStorage.getItem('theme');
            var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            var theme = saved || (prefersDark ? 'dark' : 'light');
            document.documentElement.setAttribute('data-theme', theme);
          })();
        ` }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Shared App Router root layout loads these fonts for every route. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,500;1,400;1,500&family=Inter:wght@400;500;600&family=Roboto+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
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
