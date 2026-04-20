import React from 'react'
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

export default async function RankingsPage() {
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
    fontSize: '9px',
    fontFamily: 'var(--font-sans)',
    textTransform: 'uppercase',
    letterSpacing: '1.2px',
    color: 'rgba(200,150,42,0.65)',
    marginTop: '4px',
  }
  const calloutValue: React.CSSProperties = {
    fontFamily: 'Georgia, serif',
    fontSize: '22px',
    fontWeight: 400,
    color: '#ffffff',
    lineHeight: 1,
  }

  return (
    <div>
      {/* Hero strip */}
      <div className="hero-strip" style={{
        position: 'relative',
        margin: '0 -12px 20px',
        padding: '22px 20px 0',
        background: 'linear-gradient(135deg, #1a2236 0%, #0f1822 40%, #1c1408 100%)',
        borderBottom: '1px solid rgba(200,150,42,0.15)',
        overflow: 'hidden',
      }}>
        {/* Amber bloom */}
        <div style={{
          position: 'absolute',
          inset: 0,
          background: 'radial-gradient(ellipse at 100% 0%, rgba(200,150,42,0.08) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />
        {/* Bottom gold fade line */}
        <div style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '1px',
          background: 'linear-gradient(90deg, transparent, rgba(200,150,42,0.3), transparent)',
        }} />

        {/* Content row */}
        <div style={{
          position: 'relative',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          paddingBottom: '20px',
          flexWrap: 'wrap',
          gap: '16px',
        }}>
          {/* Title */}
          <div>
            <h2 className="hero-title" style={{
              fontFamily: 'Georgia, serif',
              fontSize: '22px',
              fontWeight: 400,
              color: '#ffffff',
              margin: '0 0 5px',
              letterSpacing: '0.2px',
            }}>
              2026 MLB Rankings
            </h2>
            <span className="hero-subtitle" style={{
              fontSize: '10px',
              color: 'rgba(255,255,255,0.35)',
              fontFamily: 'var(--font-sans)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
            }}>
              Click any column to sort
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
                <div style={{ fontSize: '9px', color: 'rgba(255,255,255,0.3)', fontFamily: 'var(--font-sans)', marginTop: '2px' }}>
                  {topTeam.nickname}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <SortableTable teams={teams} divisionMap={divisionMap} />
    </div>
  )
}
