import Link from 'next/link'
import './nfl-best-games.css'

export interface TonightGame {
  gameId: number
  homeAbbrev: string
  awayAbbrev: string
  homeRank: number | undefined
  awayRank: number | undefined
  gameTime: string
}

/** One row only, shared with the NFL "Best games" row, so the table keeps its place on phones. */
export default function TonightsBanner({ games }: { games: TonightGame[] }) {
  if (games.length === 0) return null
  const team = (rank: number | undefined, abbreviation: string) => <><span className="nfl-best-rank">{rank ?? '—'}</span> {abbreviation}</>
  return <section className="nfl-best" aria-label="Best games today">
    <span className="nfl-best-label" aria-hidden="true">Best games</span>
    <ul>
      {games.map(game => <li key={game.gameId}>
        <Link href={`/matchup/${game.gameId}`}
          aria-label={`${game.awayAbbrev}, AdjRM/G rank ${game.awayRank ?? 'unavailable'}, at ${game.homeAbbrev}, AdjRM/G rank ${game.homeRank ?? 'unavailable'}, ${game.gameTime}`}>
          <strong>{team(game.awayRank, game.awayAbbrev)} @ {team(game.homeRank, game.homeAbbrev)}</strong> {game.gameTime}
        </Link>
      </li>)}
    </ul>
  </section>
}
