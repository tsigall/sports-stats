import type { NflGame } from '../lib/nfl-api'
import './nfl-best-games.css'

function kickoff(game: NflGame) {
  if (game.state === 'in') return 'Live'
  const time = /tbd/i.test(game.status) ? {} : { hour: 'numeric', minute: '2-digit' } as const
  return new Date(game.date).toLocaleString('en-US', { timeZone: 'America/New_York', weekday: 'short', ...time })
}

/** One row only: the rankings page must still fit all 32 teams on one phone screen. */
export default function NflBestGames({ games, ranks }: { games: readonly NflGame[]; ranks: ReadonlyMap<string, number | null> }) {
  if (games.length === 0) return null
  const team = (id: string, abbreviation: string) => <><span className="nfl-best-rank">{ranks.get(id) ?? '—'}</span> {abbreviation}</>
  return <section className="nfl-best" aria-label="Best games this week">
    <span className="nfl-best-label" aria-hidden="true">Best games</span>
    <ul>
      {games.map(game => <li key={game.id}>
        <a href={`https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(game.id)}`}
          aria-label={`${game.away}, EPA rank ${ranks.get(game.awayId) ?? 'unavailable'}, at ${game.home}, EPA rank ${ranks.get(game.homeId) ?? 'unavailable'}, ${kickoff(game)}`}>
          <strong>{team(game.awayId, game.awayAbbreviation)} @ {team(game.homeId, game.homeAbbreviation)}</strong> {kickoff(game)}
        </a>
      </li>)}
    </ul>
  </section>
}
