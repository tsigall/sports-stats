import Link from 'next/link'

export interface TonightGame {
  gameId: number
  homeAbbrev: string
  awayAbbrev: string
  homeRank: number | undefined
  awayRank: number | undefined
  gameTime: string
}

interface Props {
  games: TonightGame[]
}

export default function TonightsBanner({ games }: Props) {
  if (games.length === 0) return null

  return (
    <div className="tonight-strip">
      <span className="tonight-label">Top Games Tonight</span>
      <div className="tonight-games">
        {games.map(game => (
          <Link
            key={game.gameId}
            href={`/matchup/${game.gameId}`}
            aria-label={`${game.awayAbbrev} vs ${game.homeAbbrev} matchup`}
            className="tonight-game"
          >
            <span className="tonight-matchup">
              {game.awayRank ? <span className="tonight-rank">#{game.awayRank}</span> : null}
              {game.awayAbbrev}
              <span className="tonight-at">@</span>
              {game.homeRank ? <span className="tonight-rank">#{game.homeRank}</span> : null}
              {game.homeAbbrev}
            </span>
            <span className="tonight-time">{game.gameTime}</span>
          </Link>
        ))}
      </div>
    </div>
  )
}
