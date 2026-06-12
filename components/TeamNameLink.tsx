import Link from 'next/link'
import { TEAM_COLORS } from '@/lib/teamConstants'

// Team-color pip + serif nickname link — the SortableTable team-cell pattern,
// shared by the divisions index and detail pages.
export default function TeamNameLink({ abbreviation, nickname }: { abbreviation: string; nickname: string }) {
  const pipColor = TEAM_COLORS[abbreviation] ?? '#888888'
  return (
    <Link href={`/teams/${abbreviation.toLowerCase()}`} style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '7px',
      textDecoration: 'none',
    }}>
      <span style={{
        display: 'inline-block',
        width: '3px',
        height: '15px',
        borderRadius: '2px',
        background: pipColor,
        opacity: 0.75,
        flexShrink: 0,
      }} />
      <span className="team-name-link" style={{
        fontFamily: 'var(--font-serif)',
        fontSize: '14px',
        fontWeight: 500,
        color: 'var(--color-text-primary)',
        letterSpacing: '-0.1px',
        whiteSpace: 'nowrap',
      }}>
        {nickname}
      </span>
    </Link>
  )
}
