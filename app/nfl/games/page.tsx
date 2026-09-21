import Link from 'next/link'
import { fetchNflWeek, nflSeason } from '@/lib/nfl-api'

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
  const slate = await fetchNflWeek(season, week, type).catch(() => null)
  const label = slate?.seasonType === 1 ? 'Preseason' : slate?.seasonType === 3 ? 'Postseason' : slate?.seasonType === 4 ? 'Offseason' : 'Regular season'
  const lastWeek = slate?.seasonType === 2 ? 18 : slate?.seasonType === 1 ? 4 : 5
  const href = (week: number) => `/nfl/games?season=${slate?.season}&type=${slate?.seasonType}&week=${week}`
  return <div className="nfl-page">
    <header className="nfl-hero"><p className="nfl-eyebrow">Football / Weekly scoreboard</p><h1>{slate ? `${slate.season} · ${label}${slate.seasonType === 4 ? '' : ` · Week ${slate.week}`}` : 'NFL Games'}</h1><p>Every matchup on the slate. Kickoff times are Eastern.</p></header>
    {!slate ? <div className="nfl-notice" role="status"><h2>The scoreboard is temporarily unavailable</h2><p>Please try again shortly.</p><a href="/nfl/games">Retry scoreboard</a></div> : <>
      <nav className="nfl-week-nav" aria-label="NFL week navigation">
        {slate.week > 1 && slate.seasonType !== 4 && <Link href={href(slate.week - 1)}>← Previous week</Link>}
        <Link href="/nfl/games">Current week</Link>
        {slate.week < lastWeek && slate.seasonType !== 4 && <Link href={href(slate.week + 1)}>Next week →</Link>}
      </nav>
      {slate.games.length === 0 ? <p className="nfl-notice">No games are scheduled for this week. Check another week or return when the schedule is available.</p> : <div className="nfl-games">
        {slate.games.map(game => <article className="nfl-game" key={game.id}>
          {game.state !== 'pre' && <p className="nfl-game-status">{game.state === 'in' ? 'In progress · ' : ''}{game.status}</p>}
          <div className="nfl-game-team"><span><span className="sr-only">Away: </span>{game.away}</span><strong>{game.awayScore ?? '—'}</strong></div>
          <div className="nfl-game-team"><span><span className="sr-only">Home: </span><span aria-hidden="true">@ </span>{game.home}</span><strong>{game.homeScore ?? '—'}</strong></div>
          <p className="nfl-game-detail">{new Date(game.date).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ET{game.broadcast ? ` · ${game.broadcast}` : ''}</p>
          <a href={`https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(game.id)}`}>Game details ↗</a>
        </article>)}
      </div>}
    </>}
    <p className="nfl-method">Source: <a href="https://www.espn.com/nfl/scoreboard">ESPN scoreboard</a>. Scores are cached for up to 60 seconds; reload for an update. Teams on a bye do not appear.</p>
  </div>
}
