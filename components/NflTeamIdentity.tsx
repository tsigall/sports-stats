import type { CSSProperties } from 'react'
import colors from '../data/nfl-colors.json'
import './nfl-team-identity.css'

export default function NflTeamIdentity({ name, abbreviation, rank }: {
  name: string
  abbreviation: string
  rank?: number | null
}) {
  const palette = colors[abbreviation as keyof typeof colors]
  const style = palette ? { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties : undefined
  return <span className="nfl-identity" style={style}>
    <span className="nfl-identity-mark" aria-hidden="true" />
    {rank !== undefined && <span className="nfl-identity-rank" title="Current league rank by net EPA" aria-label={rank === null ? 'EPA rank unavailable' : `EPA rank ${rank}`}>{rank ?? '—'}</span>}
    <span className="nfl-identity-name">
      <span className="nfl-identity-full">{name}</span>
      <abbr className="nfl-identity-short" title={name}>{abbreviation || name}</abbr>
    </span>
  </span>
}
