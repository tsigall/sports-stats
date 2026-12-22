'use client'

import { usePathname } from 'next/navigation'
import LastUpdated from './LastUpdated'

export default function SportFooter({ updatedAt }: { updatedAt: string }) {
  const pathname = usePathname()
  if (pathname === '/nfl' || pathname.startsWith('/nfl/')) {
    return <footer className="site-footer nfl-footer">NFL EPA: nflverse / nflfastR. Records and scoreboard: ESPN. EPA and scoreboard coverage can differ.</footer>
  }
  if (pathname === '/nba' || pathname.startsWith('/nba/')) {
    return <footer className="site-footer nfl-footer">NBA ratings are computed from ESPN box scores. Standings and scores: ESPN.</footer>
  }
  if (pathname === '/mlb') {
    return <footer className="site-footer nfl-footer">MLB rankings are computed from MLB Stats API team stats, standings and schedules.</footer>
  }
  return (
        <footer className="site-footer">
          <div>
            Cell colors show league rank quartile —{' '}
            <span style={{ color: 'var(--color-metric-pos)', fontWeight: 600 }}>green</span> = top 25%,{' '}
            <span style={{ color: 'var(--color-metric-neg)', fontWeight: 600 }}>red</span> = bottom 25% among qualified
            MLB players (100+ PA batters, 20+ IP pitchers). WAR uses fixed thresholds.
          </div>
          <div>
            AdjRM/G = park-adjusted run margin per game. Opponent strength is excluded.
            Off = park-adjusted runs scored per game. Pit = park-adjusted runs allowed per game
            (lower is better). Data: MLB Stats API.
          </div>
          <div><LastUpdated isoTime={updatedAt} /></div>
        </footer>
  )
}
