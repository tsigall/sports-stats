import type { CSSProperties } from 'react'
import Link from 'next/link'
import colors from '../data/nfl-colors.json'
import './nfl-team-identity.css'

export default function NflTeamIdentity({ name, abbreviation, rank, href }: {
  name: string
  abbreviation: string
  rank?: number | null
  href?: string
}) {
  const palette = colors[abbreviation as keyof typeof colors]
  const style = palette ? { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties : undefined
  const label = <span className="nfl-identity-name">
    <span className="nfl-identity-full">{name}</span>
    <abbr className="nfl-identity-short" title={name}>{abbreviation || name}</abbr>
  </span>
  return <span className="nfl-identity" style={style}>
    <span className="nfl-identity-mark" aria-hidden="true" />
    {rank !== undefined && <span className="nfl-identity-rank" title="Current league rank by opponent-adjusted net EPA" aria-label={rank === null ? 'EPA rank unavailable' : `EPA rank ${rank}`}>{rank ?? '—'}</span>}
    {href ? <Link href={href} prefetch={false} className="nfl-identity-link">{label}</Link> : label}
  </span>
}
