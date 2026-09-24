import Link from 'next/link'
import { fetchNflStandings, fetchNflWeek, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa } from '@/lib/nfl-epa'
import { getNflRanks } from '@/lib/nfl-rankings'
import { readNflPredictions } from '@/lib/nfl-prediction-store'
import NflSchedule from '@/components/NflSchedule'

export const metadata = { title: 'NFL Weekly Games' }
export const dynamic = 'force-dynamic'

export default async function NflGamesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams
  const currentSeason = nflSeason()
  const requestedSeason = Number(query.season)
  const season = Number.isInteger(requestedSeason) && requestedSeason >= 2020 && requestedSeason <= currentSeason ? requestedSeason : currentSeason
  const type = ['1', '2', '3'].includes(String(query.type)) ? Number(query.type) : 2
  const maxWeek = type === 2 ? 18 : type === 1 ? 4 : 5
  const requestedWeek = Number(query.week)
  const week = Number.isInteger(requestedWeek) && requestedWeek >= 1 && requestedWeek <= maxWeek ? requestedWeek : undefined
  const [slate, teams] = await Promise.all([
    fetchNflWeek(season, week, type).catch(() => null),
    season === currentSeason ? fetchNflStandings(currentSeason).catch(() => null) : Promise.resolve(null),
  ])
  const ranks = teams && slate?.season === currentSeason ? getNflRanks(mergeNflEpa(teams, currentSeason)) : undefined
  const predictions = slate ? await readNflPredictions(slate.games.map(game => game.id)).catch(() => new Map()) : new Map()
  const label = slate?.seasonType === 1 ? 'Preseason' : slate?.seasonType === 3 ? 'Postseason' : slate?.seasonType === 4 ? 'Offseason' : 'Regular season'
  const lastWeek = slate?.seasonType === 2 ? 18 : slate?.seasonType === 1 ? 4 : 5
  const href = (week: number) => `/nfl/games?season=${slate?.season}&type=${slate?.seasonType}&week=${week}`
  return <div className="nfl-page">
    <header className="nfl-hero"><p className="nfl-eyebrow">{slate ? `${slate.season} / ${label}` : 'Football / Weekly scoreboard'}</p><h1>{slate && slate.seasonType !== 4 ? `NFL Games · Week ${slate.week}` : 'NFL Games'}</h1></header>
    {!slate ? <div className="nfl-notice" role="status"><h2>The scoreboard is temporarily unavailable</h2><p>Please try again shortly.</p><a href="/nfl/games">Retry scoreboard</a></div> : <>
      <nav className="nfl-week-nav" aria-label="NFL week navigation">
        {slate.week > 1 && slate.seasonType !== 4 && <Link href={href(slate.week - 1)}>← Previous</Link>}
        <Link href="/nfl/games">Current week</Link>
        {slate.week < lastWeek && slate.seasonType !== 4 && <Link href={href(slate.week + 1)}>Next →</Link>}
      </nav>
      {slate.games.length === 0 ? <p className="nfl-notice">No games are scheduled for this week. Check another week or return when the schedule is available.</p> : <NflSchedule games={slate.games} ranks={ranks} predictions={predictions} />}
    </>}
    <p className="nfl-method">Source: <a href="https://www.espn.com/nfl/scoreboard">ESPN scoreboard</a>. Scores refresh on reload; cached up to 60 seconds.</p>
  </div>
}
