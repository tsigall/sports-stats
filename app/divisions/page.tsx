import Link from 'next/link'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import type { TeamMetrics } from '@/lib/types'

export const metadata = { title: 'Divisions' }

const DIVISION_LABELS: Record<string, string> = {
  'American League East':    'AL East',
  'American League Central': 'AL Central',
  'American League West':    'AL West',
  'National League East':    'NL East',
  'National League Central': 'NL Central',
  'National League West':    'NL West',
}

const DIVISION_SLUGS: Record<string, string> = {
  'AL East':    'al-east',
  'AL Central': 'al-central',
  'AL West':    'al-west',
  'NL East':    'nl-east',
  'NL Central': 'nl-central',
  'NL West':    'nl-west',
}

const AL_DIVS = ['AL East', 'AL Central', 'AL West']
const NL_DIVS = ['NL East', 'NL Central', 'NL West']
const DIVISION_ORDER = [...AL_DIVS, ...NL_DIVS]

interface TeamRow extends TeamMetrics {
  gamesBack: string
}

type PlayoffStatus = 'div' | 'wc' | null

function computePlayoffStatus(divisionMap: Record<string, TeamRow[]>): Map<number, PlayoffStatus> {
  const result = new Map<number, PlayoffStatus>()
  for (const leagueDivs of [AL_DIVS, NL_DIVS]) {
    const divWinnerIds = new Set<number>()
    for (const div of leagueDivs) {
      const top = (divisionMap[div] ?? [])[0]
      if (top) { divWinnerIds.add(top.teamId); result.set(top.teamId, 'div') }
    }
    const remaining = leagueDivs
      .flatMap(d => divisionMap[d] ?? [])
      .filter(t => !divWinnerIds.has(t.teamId))
      .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
    remaining.slice(0, 3).forEach(t => result.set(t.teamId, 'wc'))
  }
  return result
}

function fmt(val: number): string {
  return (val >= 0 ? '+' : '') + val.toFixed(1)
}

export default async function DivisionsPage() {
  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
  ])

  const divisionMap: Record<string, TeamRow[]> = {}

  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId]
    if (!record) continue

    const label = DIVISION_LABELS[record.divisionName] ?? record.divisionName
    const metrics = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)
    const row: TeamRow = { ...metrics, gamesBack: record.gamesBack }
    if (!divisionMap[label]) divisionMap[label] = []
    divisionMap[label].push(row)
  }

  for (const teams of Object.values(divisionMap)) {
    teams.sort((a, b) => b.wins - a.wins || a.losses - b.losses)
  }

  const playoffStatus = computePlayoffStatus(divisionMap)

  const allTeams = DIVISION_ORDER.flatMap(d => divisionMap[d] ?? [])
  const overallRanked = [...allTeams].sort((a, b) => b.netAdjRPerGame - a.netAdjRPerGame)
  const overallRank = new Map(overallRanked.map((t, i) => [t.teamId, i + 1]))

  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">2026 MLB Divisions</h2>
      </div>

      {(['AL', 'NL'] as const).map(league => {
        const leagueDivs = league === 'AL' ? AL_DIVS : NL_DIVS
        return (
          <div key={league} style={{ marginBottom: '32px' }}>
            <div className="section-label">{league === 'AL' ? 'American League' : 'National League'}</div>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              {leagueDivs.map(divLabel => {
                const teams = divisionMap[divLabel] ?? []
                const slug = DIVISION_SLUGS[divLabel]
                return (
                  <div key={divLabel} style={{ flex: '1', minWidth: '240px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 700, fontSize: '13px' }}>{divLabel}</span>
                      <Link href={`/divisions/${slug}`} style={{ fontSize: '11px', color: 'var(--color-accent)', textDecoration: 'none' }}>Full standings →</Link>
                    </div>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="th-left">Team</th>
                          <th>W-L</th>
                          <th>GB</th>
                          <th colSpan={2}>Net AdjR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teams.map((team, i) => {
                          const status = playoffStatus.get(team.teamId)
                          return (
                            <tr key={team.teamId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
                              <td className="td-left td-primary" style={{ fontSize: '12px' }}>
                                <Link href={`/teams/${team.abbreviation.toLowerCase()}`} className="table-link">
                                  {team.teamName}
                                </Link>
                                {status === 'div' && <span style={{ marginLeft: '4px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)' }}>DIV</span>}
                                {status === 'wc'  && <span style={{ marginLeft: '4px', fontSize: '9px', fontWeight: 700, color: 'var(--color-metric-pos)' }}>WC</span>}
                              </td>
                              <td style={{ fontSize: '12px' }}>{team.wins}-{team.losses}</td>
                              <td className="td-muted" style={{ fontSize: '12px' }}>{team.gamesBack}</td>
                              <td className={`td-metric-value${team.netAdjRPerGame >= 0 ? ' td-metric-pos' : ' td-metric-neg'}`} style={{ fontSize: '12px' }}>{fmt(team.netAdjRPerGame)}</td>
                              <td className="rank-badge">{overallRank.get(team.teamId)}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
