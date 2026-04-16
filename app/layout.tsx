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
      <body style={{ margin: 0, fontFamily: 'Arial, sans-serif', background: '#fff', color: '#000' }}>
        <NavBar />
        <main style={{ padding: '0 12px', maxWidth: '960px', margin: '0 auto' }}>
          {children}
        </main>
        <footer style={{ borderTop: '1px solid #ddd', padding: '8px 12px', fontSize: '10px', color: '#888', marginTop: '24px', maxWidth: '960px', margin: '24px auto 0' }}>
          Net AdjR/G = (Offensive WAR × 10 − Pitching WAR × 10) / G, park-adjusted.
          Pitching WAR uses FIP. Data: MLB Stats API.
        </footer>
      </body>
    </html>
  )
}
