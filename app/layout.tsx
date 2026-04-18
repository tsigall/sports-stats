import type { Metadata } from 'next'
import './globals.css'
import NavBar from '@/components/NavBar'

export const metadata: Metadata = {
  title: {
    template: '%s · MLB Stats',
    default: 'MLB Stats',
  },
  description: 'Advanced MLB team analytics — WAR-based rankings, matchups, and more.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=EB+Garamond:wght@400;500;600&family=Inter:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="site-body">
        <NavBar />
        <main className="site-main">
          {children}
        </main>
        <footer className="site-footer">
          Net AdjR (pace) = park-adjusted offensive + pitching WAR projected to 162 games.{' '}
          Off WAR uses wOBA vs. league average; Pit WAR uses FIP vs. replacement level.{' '}
          Data: MLB Stats API. Updated hourly.
        </footer>
      </body>
    </html>
  )
}
