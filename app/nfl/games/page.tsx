import Link from 'next/link'
import { fetchNflStandings, fetchNflWeek, nflSeason } from '@/lib/nfl-api'
import { mergeNflEpa } from '@/lib/nfl-epa'
import { nflPostgameModel, nflPostgameProbabilities } from '@/lib/nfl-postgame'
import { getNflRanks } from '@/lib/nfl-rankings'
import { readCachedNflPredictions } from '@/lib/nfl-page-cache'
import NflSchedule from '@/components/NflSchedule'
import NflScheduleSort from '@/components/NflScheduleSort'

export const metadata = { title: 'NFL Schedule' }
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
  const rated = teams && slate?.season === currentSeason ? mergeNflEpa(teams, currentSeason) : undefined
  const ranks = rated && getNflRanks(rated)
  const predictions = slate ? await readCachedNflPredictions(slate.games.map(game => game.id)).catch(() => new Map()) : new Map()
  const postgame = slate ? nflPostgameProbabilities(slate.games, slate.season, slate.seasonType, slate.week) : new Map<string, number>()
  const check = nflPostgameModel.check
  const label = slate?.seasonType === 1 ? 'Preseason' : slate?.seasonType === 3 ? 'Postseason' : slate?.seasonType === 4 ? 'Offseason' : 'Regular season'
  const lastWeek = slate?.seasonType === 2 ? 18 : slate?.seasonType === 1 ? 4 : 5
  const href = (week: number) => `/nfl/games?season=${slate?.season}&type=${slate?.seasonType}&week=${week}`
  const nav = slate && <nav className="nfl-week-nav" aria-label="NFL week navigation">
    {slate.week > 1 && slate.seasonType !== 4 && <Link href={href(slate.week - 1)}>← Previous</Link>}
    <Link href="/nfl/games">Current week</Link>
    {slate.week < lastWeek && slate.seasonType !== 4 && <Link href={href(slate.week + 1)}>Next →</Link>}
  </nav>
  const schedule = slate && { games: slate.games, ranks, predictions, postgame: slate.seasonType === 2 ? postgame : undefined }
  const nets = rated && new Map(rated.map(team => [team.id, team.adjNet]))
  return <div className="nfl-page">
    <header className="nfl-hero">{slate && <p className="nfl-eyebrow">{slate.season} {label}</p>}<h1>{slate && slate.seasonType !== 4 ? `Schedule · Week ${slate.week}` : 'Schedule'}</h1></header>
    {!slate ? <div className="nfl-notice" role="status"><h2>The scoreboard is temporarily unavailable</h2><p>Please try again shortly.</p><a href="/nfl/games">Retry scoreboard</a></div> : <>
      {slate.games.length === 0 ? <>{nav}<p className="nfl-notice">No games are scheduled for this week. Check another week or return when the schedule is available.</p></>
        : nets ? <NflScheduleSort nav={nav} byTime={<NflSchedule {...schedule!} />} byQuality={<NflSchedule {...schedule!} qualityNets={nets} />} />
        : <>{nav}<NflSchedule {...schedule!} /></>}
    </>}
    <p className="nfl-method">Source: <a href="https://www.espn.com/nfl/scoreboard">ESPN scoreboard</a>. Scores refresh on reload; cached up to 60 seconds.</p>
    {slate?.seasonType === 2 && <p className="nfl-method">Post %: postgame win expectancy from EPA/play margin and home field, score left out. Logistic fit on {check.fitOn}, checked on {check.heldOut} (log loss {check.logLoss}; home field alone {check.homeFieldOnly.logLoss}), then refit on {nflPostgameModel.trainedOn}. Shaded when the stats favored the loser.</p>}
  </div>
}
