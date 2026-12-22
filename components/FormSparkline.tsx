import { displayAbbrev } from '../lib/teamConstants'
import type { ScheduleGame } from '@/lib/types'

interface Props {
  games: ScheduleGame[]   // most-recent-first, completed games
  teamId: number
  max?: number            // default 10
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function fmt(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${day}`
}

export default function FormSparkline({ games, teamId, max = 10 }: Props) {
  if (!games.length) return null
  // Oldest → newest reads left-to-right like a timeline
  const recent = games.slice(0, max).slice().reverse()

  let wins = 0
  for (const g of games.slice(0, max)) {
    const myScore = g.homeTeamId === teamId ? g.homeScore ?? 0 : g.awayScore ?? 0
    const theirScore = g.homeTeamId === teamId ? g.awayScore ?? 0 : g.homeScore ?? 0
    if (myScore > theirScore) wins++
  }
  const losses = Math.min(games.length, max) - wins

  return (
    <div className="form-sparkline">
      <div className="form-sparkline-pills">
        {recent.map((g) => {
          const isHome = g.homeTeamId === teamId
          const myScore = isHome ? g.homeScore ?? 0 : g.awayScore ?? 0
          const theirScore = isHome ? g.awayScore ?? 0 : g.homeScore ?? 0
          const won = myScore > theirScore
          const opp = displayAbbrev(isHome ? g.awayTeamAbbreviation : g.homeTeamAbbreviation)
          const tip = `${fmt(g.gameDate)} ${isHome ? 'vs' : '@'} ${opp} · ${myScore}-${theirScore}`
          return (
            <span
              key={g.gameId}
              className={`form-pill ${won ? 'form-pill-w' : 'form-pill-l'}`}
              title={tip}
            >
              {won ? 'W' : 'L'}
            </span>
          )
        })}
      </div>
      <span className="form-sparkline-summary">{wins}-{losses} L{Math.min(games.length, max)}</span>
    </div>
  )
}
