import TableScroll from '@/components/TableScroll'
import Link from 'next/link'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions } from '@/lib/mlb-api'
import { buildTeamMetrics, simulatePostseasonOdds } from '@/lib/metrics'
import { buildProjectionInputs } from '@/lib/projections'
import { DIVISION_LABELS, DIVISION_SLUGS, AL_DIVS, NL_DIVS, DIVISION_ORDER, resolvePlayoffStatus, wildCardOrder } from '@/lib/divisions'
import TeamNameLink from '@/components/TeamNameLink'
import type { TeamMetrics } from '@/lib/types'

export const metadata = { title: 'Divisions' }

interface TeamRow extends TeamMetrics {
  gamesBack: string
  divisionRank?: number
  wildCardRank?: number
  wildCardGamesBack?: string
  divisionLeader?: boolean
  streakCode?: string
  clinchIndicator?: string
  lastTenWins?: number
  lastTenLosses?: number
}

function fmt(val: number): string {
  return (val >= 0 ? '+' : '') + val.toFixed(2)
}

// Whole-percent odds display: clamp extremes, mute long shots
function fmtOdds(pct: number | undefined): { text: string; muted: boolean } {
  if (pct === undefined) return { text: '—', muted: true }
  if (pct >= 99.95) return { text: '100', muted: false }
  if (pct > 99) return { text: '>99', muted: false }
  if (pct === 0) return { text: '0', muted: true }
  if (pct < 1) return { text: '<1', muted: true }
  const r = Math.round(pct)
  return { text: String(r), muted: r < 5 }
}

function OddsCell({ pct }: { pct: number | undefined }) {
  const { text, muted } = fmtOdds(pct)
  return (
    <td style={{
      fontFamily: 'var(--font-mono)',
      fontSize: '12px',
      ...(muted ? { color: 'var(--color-text-muted)' } : {}),
    }}>
      {text}
    </td>
  )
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
    const row: TeamRow = {
      ...metrics,
      gamesBack: record.gamesBack,
      divisionRank: record.divisionRank,
      wildCardRank: record.wildCardRank,
      wildCardGamesBack: record.wildCardGamesBack,
      divisionLeader: record.divisionLeader,
      streakCode: record.streakCode,
      clinchIndicator: record.clinchIndicator,
      lastTenWins: record.lastTenWins,
      lastTenLosses: record.lastTenLosses,
    }
    if (!divisionMap[label]) divisionMap[label] = []
    divisionMap[label].push(row)
  }

  for (const teams of Object.values(divisionMap)) {
    // API divisionRank first (it applies MLB's tiebreakers); record as fallback
    teams.sort((a, b) => (a.divisionRank ?? 99) - (b.divisionRank ?? 99) || b.wins - a.wins || a.losses - b.losses)
  }

  const playoffStatus = resolvePlayoffStatus(divisionMap)

  const allTeams = DIVISION_ORDER.flatMap(d => divisionMap[d] ?? [])
  const overallRanked = [...allTeams].sort((a, b) => b.adjRunMarginPerGame - a.adjRunMarginPerGame)
  const overallRank = new Map(overallRanked.map((t, i) => [t.teamId, i + 1]))

  // Postseason odds: same projection inputs (and seed) as the rankings page
  const { remainingGames, projectionTeams } = await buildProjectionInputs(allTeams)
  const divisionByTeamId = new Map(allTeams.map(t => {
    const div = DIVISION_ORDER.find(d => (divisionMap[d] ?? []).some(x => x.teamId === t.teamId)) ?? ''
    return [t.teamId, div] as const
  }))
  const odds = simulatePostseasonOdds(projectionTeams, divisionByTeamId, remainingGames)

  // Hero callouts: tightest race (min GB between #1/#2) and hottest team (best L10)
  let tightest: { div: string; gb: number } | null = null
  for (const div of DIVISION_ORDER) {
    const second = (divisionMap[div] ?? [])[1]
    if (!second) continue
    const gb = parseFloat(second.gamesBack)
    const gbNum = isNaN(gb) ? 0 : gb
    if (!tightest || gbNum < tightest.gb) tightest = { div, gb: gbNum }
  }
  let hottest: TeamRow | null = null
  for (const t of allTeams) {
    if (t.lastTenWins === undefined) continue
    if (!hottest || t.lastTenWins > (hottest.lastTenWins ?? -1) ||
        (t.lastTenWins === hottest.lastTenWins && t.adjRunMarginPerGame > hottest.adjRunMarginPerGame)) {
      hottest = t
    }
  }

  return (
    <div>
      {/* Hero strip */}
      <div className="hero-strip" style={{
        margin: '0 -12px 16px',
        padding: '20px 24px 18px',
        background: 'var(--color-body-bg)',
        borderBottom: '1px solid var(--color-hero-border)',
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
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
              2026 Division Races
            </h2>
            <p className="hero-subtitle" style={{
              fontSize: '11px',
              lineHeight: 1.45,
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-sans)',
              margin: '6px 0 0',
              maxWidth: '540px',
            }}>
              Six races, two wild-card chases.{' '}
              <strong style={{ fontWeight: 600, color: 'var(--color-hero-text)' }}>Div%</strong>
              {' '}is a team&apos;s share of 10,000 simulated seasons won, from quality blended with recent form.
            </p>
          </div>

          {/* Race callouts — hidden on mobile */}
          {(tightest || hottest) && (
            <div className="hero-callouts" style={{ textAlign: 'right' }}>
              <div className="hero-division-leaders" style={{ gridTemplateColumns: 'repeat(2, auto)' }}>
                {tightest && (
                  <div className="hero-division-card">
                    <span className="hero-division-card-div">Tightest race</span>
                    <span className="hero-division-card-team">{tightest.div}</span>
                    <span className="hero-division-card-record">
                      {tightest.gb === 0 ? 'tied at the top' : `${tightest.gb.toFixed(1)} GB`}
                    </span>
                  </div>
                )}
                {hottest && (
                  <div className="hero-division-card">
                    <span className="hero-division-card-div">Hottest team</span>
                    <span className="hero-division-card-team">{hottest.nickname}</span>
                    <span className="hero-division-card-record">{hottest.lastTenWins}-{hottest.lastTenLosses} L10</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {(['AL', 'NL'] as const).map(league => {
        const leagueDivs = league === 'AL' ? AL_DIVS : NL_DIVS
        const leagueTeams = leagueDivs.flatMap(d => divisionMap[d] ?? [])
        const wcTeams = wildCardOrder(leagueTeams, playoffStatus).slice(0, 5)
        return (
          <div key={league} style={{ marginBottom: '32px' }}>
            <div className="section-label">{league === 'AL' ? 'American League' : 'National League'}</div>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              {leagueDivs.map(divLabel => {
                const teams = divisionMap[divLabel] ?? []
                const slug = DIVISION_SLUGS[divLabel]
                return (
                  <div key={divLabel} style={{ flex: '1', minWidth: '280px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 700, fontSize: '13px' }}>{divLabel}</span>
                      <Link href={`/divisions/${slug}`} style={{ fontSize: '11px', color: 'var(--color-accent)', textDecoration: 'none' }}>Full standings →</Link>
                    </div>
                    <TableScroll>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th className="col-sticky th-left">Team</th>
                          <th>W-L</th>
                          <th>GB</th>
                          <th title="Record over the last 10 games">L10</th>
                          <th title="Adjusted Run Margin per game — park-adjusted runs scored minus runs allowed. Small number is national rank (all 30 teams).">AdjRM/G</th>
                          <th title="Share of 10,000 simulated seasons in which this team wins the division">Div%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {teams.map((team, i) => {
                          const status = playoffStatus.get(team.teamId)
                          let rowClass = i % 2 === 1 ? 'row-odd' : 'row-even'
                          if (i === 0) rowClass += ' playoff-row'
                          return (
                            <tr key={team.teamId} className={rowClass}>
                              <td className="col-sticky td-left td-primary" style={{ fontSize: '12px' }}>
                                <TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} />
                                {team.clinchIndicator && <span title="Clinched" style={{ marginLeft: '4px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)' }}>{team.clinchIndicator}</span>}
                                {status === 'div' && <span style={{ marginLeft: '4px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)' }}>DIV</span>}
                                {status === 'wc'  && <span style={{ marginLeft: '4px', fontSize: '9px', fontWeight: 700, color: 'var(--color-metric-pos)' }}>WC</span>}
                              </td>
                              <td style={{ fontSize: '12px' }}>{team.wins}-{team.losses}</td>
                              <td className="td-muted" style={{ fontSize: '12px' }}>{team.gamesBack}</td>
                              <td className="td-muted" style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                                {team.lastTenWins !== undefined ? `${team.lastTenWins}-${team.lastTenLosses}` : '—'}
                              </td>
                              <td className={team.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'} style={{ fontSize: '12px', whiteSpace: 'nowrap' }}>
                                {fmt(team.adjRunMarginPerGame)}
                                <span className="metric-rank">{overallRank.get(team.teamId)}</span>
                              </td>
                              <OddsCell pct={odds.get(team.teamId)?.divPct} />
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                    </TableScroll>
                  </div>
                )
              })}
            </div>

            {/* Wild-card strip: 3 holders + 2 closest chasers */}
            {wcTeams.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 700, fontSize: '13px' }}>{league} Wild Card</span>
                  <span style={{ fontSize: '10px', color: 'var(--color-text-muted)' }}>division leaders excluded</span>
                </div>
                <TableScroll>
                <table className="data-table" style={{ maxWidth: '480px' }}>
                  <thead>
                    <tr>
                      <th className="col-sticky-rank" style={{ width: '24px' }}></th>
                      <th className="col-sticky-team th-left">Team</th>
                      <th>W-L</th>
                      <th title="Wild-card games back: +x.x = cushion over the cut, — = holding the last spot, x.x = games behind the cut">WCGB</th>
                      <th title="Share of 10,000 simulated seasons in which this team reaches the postseason">PO%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wcTeams.map((team, i) => {
                      let rowClass = i % 2 === 1 ? 'row-odd' : 'row-even'
                      if (i < 3) rowClass += ' playoff-row'
                      if (i === 2) rowClass += ' cutline-row'
                      return (
                        <tr key={team.teamId} className={rowClass}>
                          <td className="col-sticky-rank td-muted">{i + 1}</td>
                          <td className="col-sticky-team td-left td-primary" style={{ fontSize: '12px' }}>
                            <TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} />
                          </td>
                          <td style={{ fontSize: '12px' }}>{team.wins}-{team.losses}</td>
                          <td className="td-muted" style={{ fontSize: '12px' }}>
                            {team.wildCardGamesBack === '-' ? '—' : team.wildCardGamesBack ?? '—'}
                          </td>
                          <OddsCell pct={odds.get(team.teamId)?.playoffPct} />
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                </TableScroll>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
