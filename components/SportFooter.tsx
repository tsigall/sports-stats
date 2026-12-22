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
  return <footer className="site-footer nfl-footer">MLB stats, standings and schedules: MLB Stats API. <LastUpdated isoTime={updatedAt} /></footer>
}
