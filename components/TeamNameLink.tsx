import type { CSSProperties } from 'react'
import Link from 'next/link'
import { TEAM_COLORS, TEAM_SECONDARY_COLORS } from '../lib/teamConstants'
import './nfl-team-identity.css'

/** Team-color mark, optional AdjRM/G rank, and a link to the team page. Shares the NFL identity styles. */
export default function TeamNameLink({ abbreviation, nickname, rank }: {
  abbreviation: string
  /** Shown on desktop; phones show the abbreviation. */
  nickname: string
  /** undefined hides the rank; null shows an em dash. */
  rank?: number | null
}) {
  const style = { '--team-primary': TEAM_COLORS[abbreviation], '--team-secondary': TEAM_SECONDARY_COLORS[abbreviation] } as CSSProperties
  return <span className="nfl-identity" style={style}>
    <span className="nfl-identity-mark" aria-hidden="true" />
    {rank !== undefined && <span className="nfl-identity-rank" title="League rank by AdjRM/G" aria-label={rank === null ? 'AdjRM/G rank unavailable' : `AdjRM/G rank ${rank}`}>{rank ?? '—'}</span>}
    <Link href={`/teams/${abbreviation.toLowerCase()}`} prefetch={false} className="nfl-identity-link">
      <span className="nfl-identity-name">
        <span className="nfl-identity-full">{nickname}</span>
        <abbr className="nfl-identity-short" title={nickname}>{abbreviation}</abbr>
      </span>
    </Link>
  </span>
}
