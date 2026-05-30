import Link from 'next/link'
import { notFound } from 'next/navigation'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchScheduleForDate } from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import type { TeamMetrics } from '@/lib/types'

const SLUG_TO_LABEL: Record<string, string> = {
  'al-east':    'AL East',
  'al-central': 'AL Central',
  'al-west':    'AL West',
  'nl-east':    'NL East',
  'nl-central': 'NL Central',
  'nl-west':    'NL West',
}

const DIVISION_LABELS: Record<string, string> = {
  'American League East':    'AL East',
  'American League Central': 'AL Central',
  'American League West':    'AL West',
  'National League East':    'NL East',
  'National League Central': 'NL Central',
  'National League West':    'NL West',
}

const AL_DIVS = ['AL East', 'AL Central', 'AL West']
const NL_DIVS = ['NL East', 'NL Central', 'NL West']

const DIVISION_ORDER = ['AL East', 'AL Central', 'AL West', 'NL East', 'NL Central', 'NL West']


interface TeamRow extends TeamMetrics {
  gamesBack: string
  divisionWins: number
  divisionLosses: number
  nextOpponent: string | null
}

type PlayoffStatus = 'div' | 'wc' | null

export async function generateStaticParams() {
  return Object.keys(SLUG_TO_LABEL).map(division => ({ division }))
}

export async function generateMetadata({ params }: { params: Promise<{ division: string }> }) {
  const { division: slug } = await params
  const label = SLUG_TO_LABEL[slug]
  return { title: label ?? 'Division' }
}

function fmt(val: number): string {
  return (val >= 0 ? '+' : '') + val.toFixed(2)
}

function fmtRate(val: number): string {
  return val.toFixed(2)
}

function winPct(w: number, l: number): string {
  const g = w + l
  if (g === 0) return '.000'
  return (w / g).toFixed(3).replace(/^0/, '')
}

function computePlayoffStatus(
  divisionMap: Record<string, TeamRow[]>
): Map<number, PlayoffStatus> {
  const result = new Map<number, PlayoffStatus>()

  for (const leagueDivs of [AL_DIVS, NL_DIVS]) {
    const divWinnerIds = new Set<number>()

    for (const div of leagueDivs) {
      const teams = divisionMap[div] ?? []
      if (teams[0]) {
        divWinnerIds.add(teams[0].teamId)
        result.set(teams[0].teamId, 'div')
      }
    }

    // Remaining league teams sorted by record
    const remaining = leagueDivs
      .flatMap(div => divisionMap[div] ?? [])
      .filter(t => !divWinnerIds.has(t.teamId))
      .sort((a, b) => b.wins - a.wins || a.losses - b.losses)

    remaining.slice(0, 3).forEach(t => result.set(t.teamId, 'wc'))
  }

  return result
}

interface Props {
  params: Promise<{ division: string }>
}

export default async function DivisionPage({ params }: Props) {
  const { division: slug } = await params
  const divLabel = SLUG_TO_LABEL[slug]
  if (!divLabel) notFound()

  const today = new Date().toISOString().slice(0, 10)
  const league = AL_DIVS.includes(divLabel) ? 'AL' : 'NL'
  const leagueDivs = league === 'AL' ? AL_DIVS : NL_DIVS

  const [allBatting, allPitching, standings, todayGames] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
    fetchScheduleForDate(today),
  ])

  const nextOpponentMap = new Map<number, string>()
  for (const game of todayGames) {
    nextOpponentMap.set(game.homeTeamId, game.awayTeamAbbreviation)
    nextOpponentMap.set(game.awayTeamId, `@${game.homeTeamAbbreviation}`)
  }

  // Build divisionMap for all 6 divisions (needed for WC calc)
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
      divisionWins: record.divisionWins,
      divisionLosses: record.divisionLosses,
      nextOpponent: nextOpponentMap.get(batting.teamId) ?? null,
    }
    if (!divisionMap[label]) divisionMap[label] = []
    divisionMap[label].push(row)
  }

  for (const teams of Object.values(divisionMap)) {
    teams.sort((a, b) => b.wins - a.wins || a.losses - b.losses)
  }

  const playoffStatus = computePlayoffStatus(divisionMap)

  // Overall rank (all 30 teams) for all 4 metric columns
  const allTeams = DIVISION_ORDER.flatMap(d => divisionMap[d] ?? [])
  function nationalRankMap(key: keyof TeamRow, lowerBetter = false): Map<number, number> {
    const sorted = [...allTeams].sort((a, b) =>
      lowerBetter ? (a[key] as number) - (b[key] as number) : (b[key] as number) - (a[key] as number)
    )
    return new Map(sorted.map((t, i) => [t.teamId, i + 1]))
  }
  const overallRank = nationalRankMap('adjRunMarginPerGame')
  const offRank     = nationalRankMap('adjRunsScoredPerGame')
  const pitRank     = nationalRankMap('adjRunsAllowedPerGame', true)
  const rdRank      = nationalRankMap('actualRdPerGame')

  // Division strength rank
  const divAvgMap = new Map(
    DIVISION_ORDER.map(label => {
      const teams = divisionMap[label] ?? []
      const avg = teams.length ? teams.reduce((s, t) => s + t.adjRunMarginPerGame, 0) / teams.length : 0
      return [label, avg]
    })
  )
  const divRankSorted = [...divAvgMap.entries()].sort((a, b) => b[1] - a[1])
  const divRank = new Map(divRankSorted.map(([label], i) => [label, i + 1]))

  const thisTeams = divisionMap[divLabel] ?? []

  // Wild card standings for the league (all 15 teams, used in WC section)
  const leagueTeams = leagueDivs.flatMap(d => divisionMap[d] ?? [])
  const leagueByRecord = [...leagueTeams].sort((a, b) => b.wins - a.wins || a.losses - b.losses)

  // Last cutline: 6th place team's record (for GB-from-WC calc)
  const wcCutTeam = leagueByRecord[5]

  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">{divLabel}</h2>
        <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
          #{divRank.get(divLabel)} division · {league}
        </span>
      </div>

      {/* Division nav */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {DIVISION_ORDER.map(label => {
          const divSlug = Object.entries(SLUG_TO_LABEL).find(([, v]) => v === label)?.[0]
          const isActive = label === divLabel
          return (
            <Link
              key={label}
              href={`/divisions/${divSlug}`}
              style={{
                fontSize: '11px',
                padding: '3px 8px',
                borderRadius: '3px',
                background: isActive ? 'var(--color-accent)' : 'var(--color-row-alt)',
                color: isActive ? '#fff' : 'var(--color-text-muted)',
                textDecoration: 'none',
                fontWeight: isActive ? 600 : 400,
              }}
            >
              {label}
            </Link>
          )
        })}
      </div>

      {/* Main standings table */}
      <div className="table-scroll">
      <table className="data-table" style={{ marginBottom: '20px' }}>
        <thead>
          <tr>
            <th colSpan={1} style={{ borderBottom: 'none', paddingBottom: 0 }} />
            <th colSpan={3} style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--color-text-muted)', borderBottom: 'none', paddingBottom: 0, textAlign: 'center' }}>Record</th>
            <th colSpan={8} style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--color-text-muted)', borderBottom: 'none', paddingBottom: 0, textAlign: 'center' }}>Performance (national rank)</th>
            <th style={{ borderBottom: 'none' }} />
          </tr>
          <tr>
            <th className="col-sticky th-left">Team</th>
            <th title="Overall win-loss record">W-L</th>
            <th title="Win-loss within this division">Div</th>
            <th title="Games behind division leader">GB</th>
            <th colSpan={2} title="Adjusted Run Margin per game — park-adjusted runs scored minus runs allowed. Rank is national (all 30 teams).">AdjRM/G</th>
            <th colSpan={2} title="Park-adjusted runs scored per game (higher is better). Rank is national (all 30 teams).">Off</th>
            <th colSpan={2} title="Park-adjusted runs allowed per game (lower is better). Rank is national (all 30 teams).">Pit</th>
            <th colSpan={2} title="Actual run differential per game. Rank is national (all 30 teams).">RD/G</th>
            <th title="Today's opponent">Today</th>
          </tr>
        </thead>
        <tbody>
          {thisTeams.map((team, i) => {
            const status = playoffStatus.get(team.teamId)
            const isCutline = i === 0 // line below division leader
            let rowClass = i % 2 === 1 ? 'row-odd' : 'row-even'
            if (status) rowClass += ' playoff-row'
            if (isCutline) rowClass += ' cutline-row'

            return (
              <tr key={team.teamId} className={rowClass}>
                <td className="col-sticky td-left td-primary">
                  <Link href={`/teams/${team.abbreviation.toLowerCase()}`} className="table-link">
                    {team.teamName}
                  </Link>
                  {status === 'div' && <span style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)', textTransform: 'uppercase' }}>DIV</span>}
                  {status === 'wc'  && <span style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-metric-pos)', textTransform: 'uppercase' }}>WC</span>}
                </td>
                <td>{team.wins}-{team.losses}</td>
                <td className="td-muted">{team.divisionWins}-{team.divisionLosses}</td>
                <td className="td-muted">{team.gamesBack}</td>
                <td className={`td-metric-value${team.adjRunMarginPerGame >= 0 ? ' td-metric-pos' : ' td-metric-neg'}`}>{fmt(team.adjRunMarginPerGame)}</td>
                <td className="rank-badge">{overallRank.get(team.teamId)}</td>
                <td className="td-metric-value">{fmtRate(team.adjRunsScoredPerGame)}</td>
                <td className="rank-badge">{offRank.get(team.teamId)}</td>
                <td className="td-metric-value">{fmtRate(team.adjRunsAllowedPerGame)}</td>
                <td className="rank-badge">{pitRank.get(team.teamId)}</td>
                <td className={`td-metric-value${team.actualRdPerGame >= 0 ? ' td-metric-pos' : ' td-metric-neg'}`}>{fmt(team.actualRdPerGame)}</td>
                <td className="rank-badge">{rdRank.get(team.teamId)}</td>
                <td className="td-muted">{team.nextOpponent ?? '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>

      {/* Wild card standings */}
      <div className="section-label" style={{ marginTop: '24px' }}>{league} Wild Card Standings</div>
      <div className="table-scroll">
      <table className="data-table" style={{ marginBottom: '20px' }}>
        <thead>
          <tr>
            <th className="col-sticky-rank" style={{ width: '24px' }}></th>
            <th className="col-sticky-team th-left">Team</th>
            <th>Div</th>
            <th>W-L</th>
            <th title="Win percentage">.PCT</th>
            <th title="Games behind 6th place (last playoff spot)">GB</th>
            <th colSpan={2} title="Adjusted Run Margin per game — park-adjusted runs scored minus runs allowed.">AdjRM/G</th>
          </tr>
        </thead>
        <tbody>
          {leagueByRecord.map((team, i) => {
            const status = playoffStatus.get(team.teamId)
            const isInDiv = thisTeams.some(t => t.teamId === team.teamId)
            const isCutline = i === 5
            const gbFromCut = wcCutTeam
              ? ((wcCutTeam.wins - team.wins) + (team.losses - wcCutTeam.losses)) / 2
              : 0
            const gbStr = i <= 5 ? (i === 0 && team.teamId === leagueByRecord[0].teamId ? '-' : `+${Math.max(0, (team.wins - wcCutTeam!.wins + wcCutTeam!.losses - team.losses) / 2).toFixed(1)}`) : gbFromCut.toFixed(1)

            let rowClass = i % 2 === 1 ? 'row-odd' : 'row-even'
            if (status) rowClass += ' playoff-row'
            if (isCutline) rowClass += ' cutline-row'

            // Find the division label for this team
            const teamDivLabel = DIVISION_ORDER.find(d =>
              (divisionMap[d] ?? []).some(t => t.teamId === team.teamId)
            ) ?? ''
            const divShort = teamDivLabel.replace('AL ', '').replace('NL ', '')

            return (
              <tr key={team.teamId} className={rowClass} style={isInDiv ? { fontWeight: 600 } : {}}>
                <td className="col-sticky-rank td-muted">{i + 1}</td>
                <td className="col-sticky-team td-left td-primary">
                  <Link href={`/teams/${team.abbreviation.toLowerCase()}`} className="table-link" style={isInDiv ? { fontWeight: 700 } : {}}>
                    {team.teamName}
                  </Link>
                  {status === 'div' && <span style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)' }}>DIV</span>}
                  {status === 'wc'  && <span style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-metric-pos)' }}>WC</span>}
                </td>
                <td className="td-muted">{divShort}</td>
                <td>{team.wins}-{team.losses}</td>
                <td className="td-muted">{winPct(team.wins, team.losses)}</td>
                <td className="td-muted">{i < 6 ? '—' : gbStr}</td>
                <td className={`td-metric-value${team.adjRunMarginPerGame >= 0 ? ' td-metric-pos' : ' td-metric-neg'}`}>{fmt(team.adjRunMarginPerGame)}</td>
                <td className="rank-badge">{overallRank.get(team.teamId)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      </div>

      {/* All-division comparison */}
      {(() => {
        const divStats = DIVISION_ORDER.map(label => {
          const teams = divisionMap[label] ?? []
          const slug = Object.entries(SLUG_TO_LABEL).find(([, v]) => v === label)?.[0] ?? ''
          const totalW = teams.reduce((s, t) => s + t.wins, 0)
          const totalL = teams.reduce((s, t) => s + t.losses, 0)
          const avgNet = teams.length ? teams.reduce((s, t) => s + t.adjRunMarginPerGame, 0) / teams.length : 0
          const leader = teams[0]
          const divLeague = AL_DIVS.includes(label) ? 'AL' : 'NL'
          return { label, slug, totalW, totalL, avgNet, leader, divLeague }
        }).sort((a, b) => b.avgNet - a.avgNet)

        return (
          <>
            <div className="section-label" style={{ marginTop: '28px' }}>Division Rankings</div>
            <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th className="col-sticky-rank" style={{ width: '24px' }}></th>
                  <th className="col-sticky-team th-left">Division</th>
                  <th>Lg</th>
                  <th title="Combined record across all 5 teams">W-L</th>
                  <th title="Average AdjRM/G across all teams in division">Avg AdjRM/G</th>
                  <th className="th-left" title="Division leader">Leader</th>
                  <th title="Leader's AdjRM/G">AdjRM/G</th>
                </tr>
              </thead>
              <tbody>
                {divStats.map(({ label, slug, totalW, totalL, avgNet, leader, divLeague }, i) => {
                  const isCurrent = label === divLabel
                  return (
                    <tr key={label} className={`${i % 2 === 1 ? 'row-odd' : 'row-even'}${isCurrent ? ' playoff-row' : ''}`}>
                      <td className="col-sticky-rank td-muted">{i + 1}</td>
                      <td className="col-sticky-team td-left td-primary" style={isCurrent ? { fontWeight: 700 } : {}}>
                        <Link href={`/divisions/${slug}`} className="table-link">{label}</Link>
                      </td>
                      <td className="td-muted">{divLeague}</td>
                      <td>{totalW}-{totalL}</td>
                      <td className={avgNet >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>{fmt(avgNet)}</td>
                      <td className="td-left td-muted">
                        {leader
                          ? <Link href={`/teams/${leader.abbreviation.toLowerCase()}`} className="table-link">{leader.teamName}</Link>
                          : '—'}
                      </td>
                      <td className={leader && leader.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                        {leader ? fmt(leader.adjRunMarginPerGame) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          </>
        )
      })()}
    </div>
  )
}
