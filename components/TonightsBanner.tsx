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
    <div style={{
      background: 'var(--color-tonight-bg)',
      borderBottom: '1px solid var(--color-tonight-border)',
      borderTop: '1px solid var(--color-tonight-border)',
      margin: '0 -12px 16px',
      padding: '8px 24px',
      display: 'flex',
      alignItems: 'baseline',
      flexWrap: 'wrap',
      gap: '4px 20px',
    }}>
      <span style={{
        fontSize: '9px',
        fontFamily: 'var(--font-sans)',
        fontWeight: 700,
        textTransform: 'uppercase',
        letterSpacing: '1px',
        color: 'var(--color-text-muted)',
        flexShrink: 0,
        marginRight: '4px',
      }}>
        Top Games Tonight
      </span>
      {games.map(game => (
        <Link
          key={game.gameId}
          href={`/matchup/${game.gameId}`}
          aria-label={`${game.awayAbbrev} vs ${game.homeAbbrev} matchup`}
          style={{ textDecoration: 'none' }}
        >
          <span style={{
            fontSize: '11px',
            fontFamily: 'var(--font-sans)',
            color: 'var(--color-text-secondary)',
            whiteSpace: 'nowrap',
            transition: 'color 0.15s ease',
          }}
          className="tonight-game-row"
          >
            {game.awayRank ? <strong style={{ color: 'var(--color-text-primary)', fontWeight: 600 }}>#{game.awayRank}</strong> : null}
            {game.awayRank ? ' ' : ''}{game.awayAbbrev}
            {' '}
            <span style={{ color: 'var(--color-text-muted)' }}>@</span>
            {' '}
            {game.homeRank ? <strong style={{ color: 'var(--color-text-primary)', fontWeight: 600 }}>#{game.homeRank}</strong> : null}
            {game.homeRank ? ' ' : ''}{game.homeAbbrev}
            <span style={{ color: 'var(--color-text-muted)', marginLeft: '5px', fontSize: '10px' }}>
              {game.gameTime}
            </span>
          </span>
        </Link>
      ))}
    </div>
  )
}
