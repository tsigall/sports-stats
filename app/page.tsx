import React from 'react'
import { readFileSync } from 'fs'
import { join } from 'path'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchScheduleForDate } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import SortableTable from '@/components/SortableTable'
import TonightsBanner, { type TonightGame } from '@/components/TonightsBanner'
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
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())

  const [allBatting, allPitching, standings, todayGames] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
    fetchScheduleForDate(today),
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

  // Overall rank by adjusted run margin for tonight's banner
  const overallRank = new Map(
    [...teams].sort((a, b) => b.adjRunMarginPerGame - a.adjRunMarginPerGame).map((t, i) => [t.teamId, i + 1])
  )

  // Tonight's top 3 games by quality score
  const metricsMap = new Map(teams.map(t => [t.teamId, t]))
  const topGamesTonight: TonightGame[] = todayGames
    .filter(g => g.status !== 'Final')
    .map(g => {
      const home = metricsMap.get(g.homeTeamId)
      const away = metricsMap.get(g.awayTeamId)
      const homeNet = home?.adjRunMarginPerGame ?? 0
      const awayNet = away?.adjRunMarginPerGame ?? 0
      const qualityScore = (homeNet + awayNet) / 2 - 0.5 * Math.abs(homeNet - awayNet)
      return {
        gameId: g.gameId,
        homeAbbrev: g.homeTeamAbbreviation,
        awayAbbrev: g.awayTeamAbbreviation,
        homeRank: overallRank.get(g.homeTeamId),
        awayRank: overallRank.get(g.awayTeamId),
        gameTime: g.gameTime,
        qualityScore,
      }
    })
    .sort((a, b) => b.qualityScore - a.qualityScore)
    .slice(0, 3)
    .map(({ qualityScore: _qs, ...rest }) => rest)

  // Division leaders: top team by Net AdjR per division
  const DIVISION_ORDER = ['AL E', 'AL C', 'AL W', 'NL E', 'NL C', 'NL W']
  const divisionLeaderMap: Record<string, TeamMetrics> = {}
  for (const team of teams) {
    const div = divisionMap[team.teamId]
    if (!div) continue
    const cur = divisionLeaderMap[div]
    if (!cur || team.wins > cur.wins || (team.wins === cur.wins && team.losses < cur.losses)) {
      divisionLeaderMap[div] = team
    }
  }
  const divisionLeaders = DIVISION_ORDER
    .map(div => ({ div, team: divisionLeaderMap[div] }))
    .filter((x): x is { div: string; team: TeamMetrics } => Boolean(x.team))

  return (
    <div>
      <TonightsBanner games={topGamesTonight} />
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
            <span style={{
              fontSize: '9px',
              color: 'var(--color-hero-subtext)',
              fontFamily: 'var(--font-sans)',
              textTransform: 'uppercase',
              letterSpacing: '1.2px',
              marginTop: '3px',
              display: 'block',
            }}>
              AdjRM/G = park-adjusted run margin per game — runs better than an average team. Win% vAvg = expected win rate vs. an average team.
            </span>
          </div>

          {/* Division leaders — hidden on mobile */}
          {divisionLeaders.length > 0 && (
            <div className="hero-callouts" style={{ textAlign: 'right' }}>
              <div style={{
                fontSize: '7px',
                fontFamily: 'var(--font-sans)',
                textTransform: 'uppercase',
                letterSpacing: '1.4px',
                color: 'var(--color-hero-subtext)',
                marginBottom: '6px',
              }}>
                Division Leaders
              </div>
              <div className="hero-division-leaders">
                {divisionLeaders.map(({ div, team }) => (
                  <div key={div} className="hero-division-card">
                    <span className="hero-division-card-div">{div}</span>
                    <span className="hero-division-card-team">{team.nickname}</span>
                    <span className="hero-division-card-record">{team.wins}–{team.losses}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <SortableTable teams={teams} previousRanks={previousRanks} />
    </div>
  )
}
