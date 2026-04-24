import React from 'react'
import { readFileSync } from 'fs'
import { join } from 'path'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import SortableTable from '@/components/SortableTable'
import type { TeamMetrics } from '@/lib/types'

export const metadata = { title: 'Rankings' }

const DIVISION_SHORT: Record<string, string> = {
  'American League East':    'AL E',
  'American League Central': 'AL C',
  'American League West':    'AL W',
  'National League East':    'NL E',
  'National League Central': 'NL C',
  'National League West':    'NL W',
}

function loadPreviousRanks(): Record<number, number> {
  try {
    const raw = readFileSync(join(process.cwd(), 'data', 'rank-snapshot.json'), 'utf-8')
    const snapshot = JSON.parse(raw)
    const result: Record<number, number> = {}
    for (const { teamId, rank } of snapshot.rankings ?? []) {
      result[teamId] = rank
    }
    return result
  } catch {
    return {}
  }
}

export default async function RankingsPage() {
  const previousRanks = loadPreviousRanks()

  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
  ])

  const teams: TeamMetrics[] = []
  const divisionMap: Record<number, string> = {}

  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0, divisionName: '', gamesBack: '-', divisionWins: 0, divisionLosses: 0 }
    teams.push(buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage))
    divisionMap[batting.teamId] = DIVISION_SHORT[record.divisionName] ?? ''
  }

  const topTeam = teams.length > 0
    ? teams.reduce((best, t) => t.netAdjRPerGame > best.netAdjRPerGame ? t : best)
    : null
  const gamesPlayed = teams[0]?.gamesPlayed ?? 0

  const calloutLabel: React.CSSProperties = {
    fontSize: '8px',
    fontFamily: 'var(--font-sans)',
    textTransform: 'uppercase',
    letterSpacing: '1.1px',
    color: 'var(--color-hero-text-muted)',
    marginTop: '4px',
  }
  const calloutValue: React.CSSProperties = {
    fontFamily: 'var(--font-serif)',
    fontSize: '21px',
    fontWeight: 400,
    color: 'var(--color-hero-text)',
    lineHeight: 1,
  }

  return (
    <div>
      {/* Hero strip */}
      <div className="hero-strip" style={{
        margin: '0 -12px 20px',
        padding: '20px 24px 18px',
        background: 'var(--color-body-bg)',
        borderBottom: '1px solid var(--color-hero-border)',
      }}>
        {/* Content row */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
          {/* Title */}
          <div>
            <h2 className="hero-title" style={{
              fontFamily: 'var(--font-serif)',
              fontSize: '23px',
              fontWeight: 400,
              color: 'var(--color-hero-text)',
              margin: 0,
              letterSpacing: '-0.2px',
              lineHeight: 1.1,
            }}>
              2026 MLB Rankings
            </h2>
            <span className="hero-subtitle" style={{
              fontSize: '9px',
              color: 'var(--color-hero-subtext)',
              fontFamily: 'var(--font-sans)',
              textTransform: 'uppercase',
              letterSpacing: '1.2px',
              marginTop: '6px',
              display: 'block',
            }}>
              Click any column to sort · Updated hourly · {teams.length} teams
            </span>
          </div>

          {/* Quick-stat callouts — hidden on mobile */}
          <div className="hero-stats hero-callouts">
            <div style={{ textAlign: 'right' }}>
              <div className="hero-stat-value" style={calloutValue}>{gamesPlayed}</div>
              <div className="hero-stat-label" style={calloutLabel}>Games Played</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="hero-stat-value" style={calloutValue}>{teams.length}</div>
              <div className="hero-stat-label" style={calloutLabel}>Teams Ranked</div>
            </div>
            {topTeam && (
              <div style={{ textAlign: 'right' }}>
                <div className="hero-stat-value" style={{ ...calloutValue, color: 'var(--color-accent)' }}>
                  {topTeam.netAdjRPerGame >= 0 ? '+' : ''}{topTeam.netAdjRPerGame.toFixed(1)}
                </div>
                <div className="hero-stat-label" style={calloutLabel}>Top Net AdjR</div>
                <div style={{ fontSize: '8px', color: 'var(--color-hero-subtext)', fontFamily: 'var(--font-sans)', marginTop: '2px' }}>
                  {topTeam.nickname}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <SortableTable teams={teams} divisionMap={divisionMap} previousRanks={previousRanks} />
    </div>
  )
}
