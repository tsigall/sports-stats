import Link from 'next/link'
import NbaSchedule from '@/components/NbaSchedule'
import { fetchNbaScoreboard, isNbaDay, nbaSeason, nbaToday, shiftNbaDay } from '@/lib/nba-api'

export const metadata = { title: 'NBA Games' }
export const dynamic = 'force-dynamic'

export default async function NbaGamesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { date } = await searchParams
  const today = nbaToday()
  const day = isNbaDay(date) ? date : today
  const season = nbaSeason()
  const first = `${season - 1}-10-01`, last = `${season}-06-30`
  const href = (value: string) => value === today ? '/nba/games' : `/nba/games?date=${value}`
  const prev = shiftNbaDay(day, -1), next = shiftNbaDay(day, 1)
  const title = new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
  const games = await fetchNbaScoreboard(day).catch(() => null)
  return <div className="nfl-page">
    <header className="nfl-hero"><h1>Games · {title}</h1></header>
    <nav className="nfl-week-nav" aria-label="NBA date navigation">
      {prev >= first && <Link href={`/nba/games?date=${prev}`}>← Prev</Link>}
      <Link href="/nba/games">Today</Link>
      {next <= last && <Link href={`/nba/games?date=${next}`}>Next →</Link>}
    </nav>
    {!games ? <div className="nfl-notice" role="status">
      <h2>The scoreboard is temporarily unavailable</h2>
      <p>Please try again shortly.</p>
      <a href={href(day)}>Retry scoreboard</a>
    </div> : games.length === 0
      ? <p className="nfl-notice">No games are scheduled for this date.</p>
      : <NbaSchedule games={games} />}
    <p className="nfl-method">Source: <a href="https://www.espn.com/nba/scoreboard">ESPN scoreboard</a> · Projections: current <a href="/nba">ratings</a>, not stored pregame</p>
  </div>
}
