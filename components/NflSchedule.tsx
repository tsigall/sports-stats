import { orderNflGames, type NflGame } from '../lib/nfl-api'
import type { NflGamePrediction } from '../lib/nfl-predictions'
import NflTeamIdentity from './NflTeamIdentity'
import './nfl-schedule.css'

export default function NflSchedule({ games, ranks, predictions }: { games: readonly NflGame[]; ranks?: ReadonlyMap<string, number | null>; predictions?: ReadonlyMap<string, NflGamePrediction> }) {
  return <div className={`nfl-schedule${predictions ? ' nfl-schedule-has-predictions' : ''}`}>
    <div className="nfl-schedule-heading"><span>Matchups</span>{ranks && <span>Current EPA rank</span>}{predictions && <span>Win %</span>}</div>
    <ol className="nfl-schedule-list">
      {orderNflGames(games).map(game => {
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
        const teamLabel = (name: string, id: string, score: string | null) =>
          `${name}${ranks ? `, EPA rank ${ranks.get(id) ?? 'unavailable'}` : ''}${showScore ? `, score ${score ?? 'unavailable'}` : ''}`
        return <li key={game.id} className={`nfl-schedule-row${live ? ' nfl-schedule-live' : ''}`}>
          <div className="nfl-schedule-timing">
            {(game.state !== 'pre' || specialStatus) && <span className="nfl-schedule-status">{live ? 'Live · ' : ''}{game.status}</span>}
            <time dateTime={game.date}>{new Date(game.date).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} ET</time>
          </div>
          <a className="nfl-schedule-matchup" href={`https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(game.id)}`} aria-label={`${teamLabel(game.away, game.awayId, game.awayScore)} at ${teamLabel(game.home, game.homeId, game.homeScore)} game details`}>
            <span className="nfl-schedule-team"><NflTeamIdentity name={game.away} abbreviation={game.awayAbbreviation} rank={ranks ? ranks.get(game.awayId) ?? null : undefined} />{showScore && <strong className="nfl-schedule-score">{game.awayScore ?? '—'}</strong>}</span>
            <span className="nfl-schedule-at" aria-hidden="true">@</span>
            <span className="nfl-schedule-team"><NflTeamIdentity name={game.home} abbreviation={game.homeAbbreviation} rank={ranks ? ranks.get(game.homeId) ?? null : undefined} />{showScore && <strong className="nfl-schedule-score">{game.homeScore ?? '—'}</strong>}</span>
          </a>
          {game.broadcast && <span className="nfl-schedule-broadcast">{game.broadcast}</span>}
          {predictions && <span className="nfl-schedule-probability" aria-label={upcoming ? favoredProbability === null ? 'Win probability unavailable' : `${favoredTeam} win probability ${favoredProbability}%` : undefined}>
            {upcoming ? favoredProbability === null ? '—' : `${favoredTeam} ${favoredProbability}%` : ''}
          </span>}
        </li>
      })}
    </ol>
  </div>
}
