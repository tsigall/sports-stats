// app/layout.tsx
import type { Metadata } from 'next'
import './globals.css'
import NavBar from '@/components/NavBar'

export const metadata: Metadata = {
  title: 'MLB Stats',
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
          Net AdjR/G = (Offensive WAR × 10 − Pitching WAR × 10) / G, park-adjusted.
          Pitching WAR uses FIP. Data: MLB Stats API.
        </footer>
      </body>
    </html>
  )
}
