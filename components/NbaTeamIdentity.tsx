import type { CSSProperties } from 'react'
import Link from 'next/link'
import { nbaTeamHref, type NbaTeamInfo } from '../lib/nba-data'
import './nfl-team-identity.css'

/** Team-color mark, optional AdjEM rank, and a link to the team page. Shares the NFL identity styles. */
export default function NbaTeamIdentity({ team, rank, link = true, nickname = false }: {
  team: Pick<NbaTeamInfo, 'name' | 'short' | 'abbr' | 'slug' | 'primary' | 'secondary'>
  /** undefined hides the rank; null shows an em dash. */
  rank?: number | null
  link?: boolean
  /** Desktop shows the nickname ("Timberwolves") where the full name does not fit. */
  nickname?: boolean
}) {
  const style = { '--team-primary': `#${team.primary}`, '--team-secondary': `#${team.secondary}` } as CSSProperties
  const label = <span className="nfl-identity-name">
    <span className="nfl-identity-full">{nickname ? team.short : team.name}</span>
    <abbr className="nfl-identity-short" title={team.name}>{team.abbr}</abbr>
  </span>
  return <span className="nfl-identity" style={style}>
    <span className="nfl-identity-mark" aria-hidden="true" />
    {rank !== undefined && <span className="nfl-identity-rank" title="League rank by AdjEM" aria-label={rank === null ? 'AdjEM rank unavailable' : `AdjEM rank ${rank}`}>{rank ?? '—'}</span>}
    {link ? <Link href={nbaTeamHref(team)} prefetch={false} className="nfl-identity-link">{label}</Link> : label}
  </span>
}
