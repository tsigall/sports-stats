import { nflTeamHref, orderNflGames, type NflGame } from '../lib/nfl-api'
import type { NflGamePrediction } from '../lib/nfl-predictions'
import { orderNflGamesByQuality, type NflNetRatings } from '../lib/nfl-watch'
import NflTeamIdentity from './NflTeamIdentity'
import './nfl-schedule.css'

/** Consecutive games that share a kickoff date, in display order. */
function groupByDay(games: readonly NflGame[]) {
  const days: { day: string; games: NflGame[] }[] = []
  for (const game of games) {
    const day = new Date(game.date).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' })
    if (days.at(-1)?.day === day) days.at(-1)!.games.push(game)
    else days.push({ day, games: [game] })
  }
  return days
}

const PREGAME_TITLE = 'Pregame win probability from team power ratings (scores and point spreads), backtested on 2019–2025'
const POSTGAME_TITLE = 'Postgame win expectancy: each team\'s chance of winning given its EPA/play margin, score left out. Highlighted when the stats favored the loser'

/** The favored side of a home win probability, as `ABBR 61%`; whole percents capped at 99. */
function favored(game: NflGame, homeProbability: number) {
  const home = homeProbability >= 0.5
  return { team: home ? game.homeAbbreviation : game.awayAbbreviation, home,
    percent: Math.min(99, Math.round(100 * (home ? homeProbability : 1 - homeProbability))) }
}

export default function NflSchedule({ games, ranks, predictions, postgame, qualityNets }: { games: readonly NflGame[]; ranks?: ReadonlyMap<string, number | null>; predictions?: ReadonlyMap<string, NflGamePrediction>; postgame?: ReadonlyMap<string, number>; /** Set to list the best matchups first instead of by kickoff. */ qualityNets?: NflNetRatings }) {
  const showPostgame = postgame !== undefined && games.some(game => game.completed)
  const days = qualityNets ? [{ day: null, games: orderNflGamesByQuality(games, qualityNets) }] : groupByDay(orderNflGames(games))
  return <div className={`nfl-schedule${predictions ? ' nfl-schedule-has-predictions' : ''}${showPostgame ? ' nfl-schedule-has-postgame' : ''}`}>
    <div className="nfl-schedule-heading"><span>Matchups</span>{ranks && <span>Current EPA rank</span>}{showPostgame
      ? <span className="nfl-schedule-heading-win">{predictions && <span title={PREGAME_TITLE}>Pre %</span>}<span title={POSTGAME_TITLE}>Post %</span></span>
      : predictions && <span title={PREGAME_TITLE}>Win %</span>}</div>
    {days.map(({ day, games: dayGames }, index) => <section key={`${day}-${index}`}>
      {day && <h3 className="nfl-schedule-day">{day}</h3>}
      <ol className="nfl-schedule-list">
      {dayGames.map(game => {
        const live = game.state === 'in' && !game.completed
        const showScore = live || game.completed
        const specialStatus = /postpon|cancel|delay|suspend|tbd/i.test(game.status)
        const prediction = predictions?.get(game.id)
        const upcoming = game.state === 'pre' && !game.completed && !specialStatus
        const homeProbability = prediction?.homeTeamId === game.homeId && prediction.awayTeamId === game.awayId
          ? prediction.homeWinProbability : null
        const favoredHome = homeProbability !== null && homeProbability >= 0.5
        const favoredTeam = favoredHome ? game.homeAbbreviation : game.awayAbbreviation
        const favoredProbability = homeProbability === null ? null : Math.round(100 * (favoredHome ? homeProbability : 1 - homeProbability))
        const postProbability = game.completed ? postgame?.get(game.id) : undefined
        const post = postProbability === undefined ? null : favored(game, postProbability)
        const homeScore = Number(game.homeScore), awayScore = Number(game.awayScore)
        const decided = game.homeScore !== null && game.awayScore !== null && homeScore !== awayScore
        const statsLoser = post !== null && decided && post.home !== homeScore > awayScore
        const gameHref = `https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(game.id)}`
        const teamLabel = (name: string, id: string, score: string | null) =>
          `${name}${ranks ? `, EPA rank ${ranks.get(id) ?? 'unavailable'}` : ''}${showScore ? `, score ${score ?? 'unavailable'}` : ''}`
        return <li key={game.id} className={`nfl-schedule-row${live ? ' nfl-schedule-live' : ''}`}>
          <a className="nfl-schedule-timing" href={gameHref} aria-label={`${teamLabel(game.away, game.awayId, game.awayScore)} at ${teamLabel(game.home, game.homeId, game.homeScore)} game details`}>
            {(game.state !== 'pre' || specialStatus) && <span className="nfl-schedule-status">{live ? 'Live · ' : ''}{game.status}</span>}
            <time dateTime={game.date}>{qualityNets
              ? new Date(game.date).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: '2-digit' })
              : `${new Date(game.date).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET`}</time>
          </a>
          <div className="nfl-schedule-matchup">
            <span className="nfl-schedule-team"><NflTeamIdentity name={game.away} abbreviation={game.awayAbbreviation} rank={ranks ? ranks.get(game.awayId) ?? null : undefined} href={nflTeamHref(game.awayAbbreviation)} />{showScore && <strong className="nfl-schedule-score">{game.awayScore ?? '—'}</strong>}</span>
            <span className="nfl-schedule-at" aria-hidden="true">@</span>
            <span className="nfl-schedule-team"><NflTeamIdentity name={game.home} abbreviation={game.homeAbbreviation} rank={ranks ? ranks.get(game.homeId) ?? null : undefined} href={nflTeamHref(game.homeAbbreviation)} />{showScore && <strong className="nfl-schedule-score">{game.homeScore ?? '—'}</strong>}</span>
          </div>
          {game.broadcast && <span className="nfl-schedule-broadcast">{game.broadcast}</span>}
          {predictions && <span className="nfl-schedule-probability" aria-label={favoredProbability === null ? upcoming ? 'Win probability unavailable' : undefined : `${upcoming ? '' : 'Pregame '}${favoredTeam} win probability ${favoredProbability}%`}>
            {favoredProbability === null ? upcoming ? '—' : '' : `${favoredTeam} ${favoredProbability}%`}
          </span>}
          {showPostgame && <span className={`nfl-schedule-postgame${statsLoser ? ' nfl-schedule-postgame-upset' : ''}`}
            title={statsLoser ? `${post.team} lost despite the better stats` : undefined}
            aria-label={!game.completed ? undefined : post === null ? 'Postgame win expectancy unavailable'
              : `Postgame ${post.team} win expectancy ${post.percent}%${statsLoser ? `, ${post.team} lost` : ''}`}>
            {!game.completed ? '' : post === null ? '—' : `${post.team} ${post.percent}%`}
          </span>}
        </li>
      })}
      </ol>
    </section>)}
  </div>
}
