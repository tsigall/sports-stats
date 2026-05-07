import type { Metadata } from 'next'
import './globals.css'
import NavBar from '@/components/NavBar'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Analytics } from '@vercel/analytics/next'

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
        <footer className="site-footer">
          <div>
            Cell colors show league rank quartile —{' '}
            <span style={{ color: 'var(--color-metric-pos)', fontWeight: 600 }}>green</span> = top 25%,{' '}
            <span style={{ color: 'var(--color-metric-neg)', fontWeight: 600 }}>red</span> = bottom 25% among ranked MLB players.
          </div>
          <div>
            Net AdjR (pace) = park-adjusted offensive + pitching WAR projected to 162 games.{' '}
            Off WAR uses wOBA vs. league average; Pit WAR uses FIP vs. replacement level.{' '}
            Data: MLB Stats API. Updated hourly.
          </div>
        </footer>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  )
}
