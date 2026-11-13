import { orderNbaGames, type NbaLiveGame } from '../lib/nba-api'
import { nbaProjection, nbaRanks, nbaSnapshotIsCurrent, nbaTeamById } from '../lib/nba-data'
import NbaTeamIdentity from './NbaTeamIdentity'
import './nfl-schedule.css'
import './nba-schedule.css'

export const NBA_PROJECTION_TITLE = 'Projected score and win probability from current AdjO, AdjD and AdjT with home court; ratings are regressed toward average early in the season'

export default function NbaSchedule({ games }: { games: readonly NbaLiveGame[] }) {
  // Ranks from another season's snapshot are hidden rather than shown beside this season's games.
  const current = nbaSnapshotIsCurrent()
  const ranks = nbaRanks('adjEM')
  return <div className="nfl-schedule nba-schedule">
    <div className="nfl-schedule-heading"><span>Matchups</span><span title={NBA_PROJECTION_TITLE}>Projection</span></div>
    <ol className="nfl-schedule-list">
      {orderNbaGames(games).map(game => {
        const home = nbaTeamById(game.homeId), away = nbaTeamById(game.awayId)
        if (!home || !away) return null
        const live = game.state === 'in' && !game.completed
        const showScore = live || game.completed
        const specialStatus = /postpon|cancel|delay|suspend|tbd/i.test(game.status)
        const showStatus = game.state !== 'pre' || specialStatus
        const projectable = !game.completed && (game.state === 'pre' || game.state === 'in') && !/postpon|cancel/i.test(game.status)
        const projection = projectable ? nbaProjection(game.homeId, game.awayId, game.neutral) : null
        let full = '', compact = '', label: string | undefined
        if (projection) {
          const favoredHome = projection.homeWinProb >= 0.5
          const [fav, dog] = favoredHome ? [home, away] : [away, home]
          const favScore0 = Math.round(favoredHome ? projection.homeScore : projection.awayScore)
          const dogScore = Math.round(favoredHome ? projection.awayScore : projection.homeScore)
          const favScore = favScore0 === dogScore ? favScore0 + 1 : favScore0
          const pct = Math.round(100 * (favoredHome ? projection.homeWinProb : 1 - projection.homeWinProb))
          full = `${fav.abbr} ${favScore}–${dogScore} (${pct}%)`
          compact = `${fav.abbr} ${pct}%`
          label = `Projection: ${fav.name} ${favScore}, ${dog.name} ${dogScore}, ${pct}% win probability`
        } else if (projectable) label = 'Projection unavailable'
        const score = (value: number | null) => value ?? '—'
        const side = (team: typeof home, value: number | null) => `${team.name}${showScore ? ` ${value ?? 'score unavailable'}` : ''}`
        return <li key={game.id} className={`nfl-schedule-row${live ? ' nfl-schedule-live' : ''}`}>
          <a className="nfl-schedule-timing" href={`https://www.espn.com/nba/game/_/gameId/${encodeURIComponent(game.id)}`}
            aria-label={`${side(away, game.awayScore)} at ${side(home, game.homeScore)}, game details`}>
            {showStatus
              ? <span className="nfl-schedule-status">{live ? 'Live · ' : ''}{game.status}</span>
              : <time dateTime={game.date}>{new Date(game.date).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' })} ET</time>}
          </a>
          <div className="nfl-schedule-matchup">
            <span className="nfl-schedule-team"><NbaTeamIdentity team={away} rank={current ? ranks.get(game.awayId) ?? null : undefined} />{showScore && <strong className="nfl-schedule-score">{score(game.awayScore)}</strong>}</span>
            <span className="nfl-schedule-at" aria-hidden="true">@</span>
            <span className="nfl-schedule-team"><NbaTeamIdentity team={home} rank={current ? ranks.get(game.homeId) ?? null : undefined} />{showScore && <strong className="nfl-schedule-score">{score(game.homeScore)}</strong>}</span>
          </div>
          {game.note && <span className="nba-schedule-note">{game.note}</span>}
          {game.broadcast && <span className="nfl-schedule-broadcast">{game.broadcast}</span>}
          <span className="nfl-schedule-probability nba-schedule-projection" aria-label={label}>
            {projection
              ? <><span className="nba-projection-full" aria-hidden="true">{full}</span><span className="nba-projection-compact" aria-hidden="true">{compact}</span></>
              : projectable ? '—' : ''}
          </span>
        </li>
      })}
    </ol>
  </div>
}
