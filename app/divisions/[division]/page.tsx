import TableScroll from '@/components/TableScroll'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchRecentResults } from '@/lib/mlb-api'
import { buildTeamMetrics, simulatePostseasonOdds, finalizeProjectedRecords, type PostseasonOdds, type RemainingGame } from '@/lib/metrics'
import { buildProjectionInputs } from '@/lib/projections'
import { SLUG_TO_LABEL, DIVISION_LABELS, AL_DIVS, NL_DIVS, DIVISION_ORDER, resolvePlayoffStatus, wildCardOrder, type PlayoffStatus } from '@/lib/divisions'
import TeamNameLink from '@/components/TeamNameLink'
import FormSparkline from '@/components/FormSparkline'
import type { TeamMetrics, ScheduleGame } from '@/lib/types'

interface TeamRow extends TeamMetrics {
  gamesBack: string
  divisionWins: number
  divisionLosses: number
  divisionRank?: number
  wildCardRank?: number
  wildCardGamesBack?: string
  divisionLeader?: boolean
  streakCode?: string
  clinchIndicator?: string
  lastTenWins?: number
  lastTenLosses?: number
}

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
      ...(muted ? { color: 'var(--color-text-muted)' } : {}),
    }}>
      {text}
    </td>
  )
}

const NUM_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

// Deterministic race verdict line — the team page's teamIdentityLine pattern.
// e.g. "Yankees lead by 2.5 with 68 to play — 71% to win it; three teams are
// live for a wild card."
function raceVerdict(
  teams: TeamRow[],
  odds: Map<number, PostseasonOdds>,
  wcLiveCount: number,
): string | null {
  const leader = teams[0]
  const second = teams[1]
  if (!leader || !second) return null
  const remaining = Math.max(0, 162 - leader.wins - leader.losses)
  const leaderPct = Math.round(odds.get(leader.teamId)?.divPct ?? 0)
  const gbRaw = parseFloat(second.gamesBack)
  const gb = isNaN(gbRaw) ? 0 : gbRaw

  let race: string
  if (leaderPct >= 97) {
    race = `Race effectively over — ${leaderPct}% ${leader.nickname}.`
  } else if (gb === 0) {
    const secondPct = Math.round(odds.get(second.teamId)?.divPct ?? 0)
    race = `${leader.nickname} and ${second.nickname} are tied with ${remaining} to play — ${leaderPct}% vs ${secondPct}% to win it.`
  } else {
    race = `${leader.nickname} lead by ${gb.toFixed(1)} with ${remaining} to play — ${leaderPct}% to win it.`
  }
  if (wcLiveCount > 0) {
    const word = NUM_WORDS[wcLiveCount] ?? String(wcLiveCount)
    race = race.replace(/\.$/, `; ${word} ${wcLiveCount === 1 ? 'team is' : 'teams are'} live for a wild card.`)
  }
  return race
}

interface Props {
  params: Promise<{ division: string }>
}

export default async function DivisionPage({ params }: Props) {
  const { division: slug } = await params
  const divLabel = SLUG_TO_LABEL[slug]
  if (!divLabel) notFound()

  const league = AL_DIVS.includes(divLabel) ? 'AL' : 'NL'
  const leagueDivs = league === 'AL' ? AL_DIVS : NL_DIVS

  const [allBatting, allPitching, standings] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
  ])

  // Build divisionMap for all 6 divisions (needed for WC + division rankings)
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

  const playoffStatus: Map<number, PlayoffStatus> = resolvePlayoffStatus(divisionMap)

  // Overall rank (all 30 teams) for the metric columns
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

  // Postseason odds + projected records: same inputs (and seed) as the rankings
  // page, so Proj W–L here matches the home page exactly.
  const { remainingGames, projectionTeams } = await buildProjectionInputs(allTeams)
  const divisionByTeamId = new Map(allTeams.map(t => {
    const div = DIVISION_ORDER.find(d => (divisionMap[d] ?? []).some(x => x.teamId === t.teamId)) ?? ''
    return [t.teamId, div] as const
  }))
  const odds = simulatePostseasonOdds(projectionTeams, divisionByTeamId, remainingGames)
  const projRecords = finalizeProjectedRecords(odds)

  // Last-10 game results for the division's teams (sparkline) — non-essential,
  // soft-failed so a schedule hiccup can't take down the standings.
  const recentByTeam = new Map<number, ScheduleGame[]>(
    await Promise.all(
      thisTeams.map(async t =>
        [t.teamId, await fetchRecentResults(t.teamId, 10).catch(() => [] as ScheduleGame[])] as const
      )
    )
  )

  // Remaining-schedule signal: average opponent season AdjRM/G over each
  // division team's remaining games (KenPom's remaining-SOS analog).
  const qualityById = new Map(allTeams.map(t => [t.teamId, t.adjRunMarginPerGame]))
  function avgRemainingOpp(teamId: number, games: RemainingGame[]): number | null {
    let sum = 0
    let count = 0
    for (const g of games) {
      const oppId = g.homeTeamId === teamId ? g.awayTeamId : g.awayTeamId === teamId ? g.homeTeamId : null
      if (oppId === null) continue
      sum += qualityById.get(oppId) ?? 0
      count++
    }
    return count > 0 ? sum / count : null
  }
  const remOpp = thisTeams
    .map(t => ({ team: t, avg: avgRemainingOpp(t.teamId, remainingGames) }))
    .filter((x): x is { team: TeamRow; avg: number } => x.avg !== null)
    .sort((a, b) => a.avg - b.avg)
  const easiest = remOpp[0]
  const hardest = remOpp[remOpp.length - 1]
  const schedNote = remOpp.length >= 2 && easiest.team.teamId !== hardest.team.teamId
    ? ` Remaining schedule: ${easiest.team.nickname} have the easiest path (avg opp ${fmt(easiest.avg)} AdjRM/G), ${hardest.team.nickname} the hardest (${fmt(hardest.avg)}).`
    : ''

  // Wild-card standings: division leaders excluded, ordered by wildCardRank
  const leagueTeams = leagueDivs.flatMap(d => divisionMap[d] ?? [])
  const wcTeams = wildCardOrder(leagueTeams, playoffStatus)
  const wcLiveCount = wcTeams.filter(t => (odds.get(t.teamId)?.playoffPct ?? 0) >= 10).length
  const verdict = raceVerdict(thisTeams, odds, wcLiveCount)

  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">{divLabel}</h2>
        <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
          #{divRank.get(divLabel)} division · {league}
        </span>
      </div>

      {/* Race verdict */}
      {verdict && (
        <p style={{
          fontFamily: 'var(--font-serif)',
          fontSize: '14px',
          color: 'var(--color-text-secondary)',
          margin: '0 0 12px',
          lineHeight: 1.4,
        }}>
          {verdict}
        </p>
      )}

      {/* Division nav */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {DIVISION_ORDER.map(label => {
          const divSlug = Object.entries(SLUG_TO_LABEL).find(([, v]) => v === label)?.[0]
          const isActive = label === divLabel
          return (
            <Link
              key={label}
              href={`/divisions/${divSlug}`}
              className={`division-pill${isActive ? ' division-pill-active' : ''}`}
            >
              {label}
            </Link>
          )
        })}
      </div>

      {/* Main standings table */}
      <TableScroll>
      <table className="data-table" style={{ marginBottom: '20px' }}>
        <thead>
          <tr>
            <th colSpan={1} style={{ borderBottom: 'none', paddingBottom: 0 }} />
            <th colSpan={3} style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--color-text-muted)', borderBottom: 'none', paddingBottom: 0, textAlign: 'center' }}>Record</th>
            <th colSpan={4} style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--color-text-muted)', borderBottom: 'none', paddingBottom: 0, textAlign: 'center' }}>Performance (national rank)</th>
            <th colSpan={3} style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--color-text-muted)', borderBottom: 'none', paddingBottom: 0, textAlign: 'center' }}>Outlook</th>
          </tr>
          <tr>
            <th className="col-sticky th-left">Team</th>
            <th title="Overall win-loss record">W-L</th>
            <th title="Win-loss within this division">Div</th>
            <th title="Games behind division leader">GB</th>
            <th className="th-left" title="Last 10 games, oldest to newest; current streak at right">L10</th>
            <th title="Adjusted Run Margin per game — park-adjusted runs scored minus runs allowed. Small number is national rank (all 30 teams).">AdjRM/G</th>
            <th title="Park-adjusted runs scored per game (higher is better). Small number is national rank.">Off</th>
            <th title="Park-adjusted runs allowed per game (lower is better). Small number is national rank.">Pit</th>
            <th className="th-divide" title="Projected final record — Monte Carlo simulation of every remaining game (10,000 seasons); matches the rankings page Proj column.">Proj</th>
            <th title="Share of 10,000 simulated seasons in which this team wins the division">Div%</th>
            <th title="Share of 10,000 simulated seasons in which this team reaches the postseason (division title or wild card)">PO%</th>
          </tr>
        </thead>
        <tbody>
          {thisTeams.map((team, i) => {
            const status = playoffStatus.get(team.teamId)
            const isCutline = i === 0 // line below division leader
            let rowClass = i % 2 === 1 ? 'row-odd' : 'row-even'
            if (status) rowClass += ' playoff-row'
            if (isCutline) rowClass += ' cutline-row'
            const recent = recentByTeam.get(team.teamId) ?? []
            const proj = projRecords.get(team.teamId)
            const streakPositive = team.streakCode?.startsWith('W')

            return (
              <tr key={team.teamId} className={rowClass}>
                <td className="col-sticky td-left td-primary">
                  <TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} />
                  {team.clinchIndicator && <span title="Clinched" style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)' }}>{team.clinchIndicator}</span>}
                  {status === 'div' && <span style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-accent)', textTransform: 'uppercase' }}>DIV</span>}
                  {status === 'wc'  && <span style={{ marginLeft: '5px', fontSize: '9px', fontWeight: 700, color: 'var(--color-metric-pos)', textTransform: 'uppercase' }}>WC</span>}
                </td>
                <td>{team.wins}-{team.losses}</td>
                <td className="td-muted">{team.divisionWins}-{team.divisionLosses}</td>
                <td className="td-muted">{team.gamesBack}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', justifyContent: 'flex-start' }}>
                    {recent.length > 0 ? (
                      <FormSparkline games={recent} teamId={team.teamId} max={10} />
                    ) : (
                      <span className="td-muted">
                        {team.lastTenWins !== undefined ? `${team.lastTenWins}-${team.lastTenLosses}` : '—'}
                      </span>
                    )}
                    {team.streakCode && (
                      <span style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '9px',
                        fontWeight: 700,
                        color: streakPositive ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)',
                      }}>
                        {team.streakCode}
                      </span>
                    )}
                  </div>
                </td>
                <td className={team.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'} style={{ whiteSpace: 'nowrap' }}>
                  {fmt(team.adjRunMarginPerGame)}
                  <span className="metric-rank">{overallRank.get(team.teamId)}</span>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {fmtRate(team.adjRunsScoredPerGame)}
                  <span className="metric-rank">{offRank.get(team.teamId)}</span>
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {fmtRate(team.adjRunsAllowedPerGame)}
                  <span className="metric-rank">{pitRank.get(team.teamId)}</span>
                </td>
                <td className="td-divide" style={{ fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                  {proj ? `${proj.wins}-${proj.losses}` : '—'}
                </td>
                <OddsCell pct={odds.get(team.teamId)?.divPct} />
                <OddsCell pct={odds.get(team.teamId)?.playoffPct} />
              </tr>
            )
          })}
          <tr>
            <td colSpan={11} className="table-footnote">
              Proj, Div% and PO% from a Monte Carlo simulation of every remaining game (10,000 seasons), using each team&apos;s quality blended with recent form and the actual remaining schedule.{schedNote}
            </td>
          </tr>
        </tbody>
      </table>
      </TableScroll>

      {/* Wild card standings */}
      <div className="section-label" style={{ marginTop: '24px' }}>
        {league} Wild Card Standings
        <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 'normal', marginLeft: '8px' }}>division leaders excluded</span>
      </div>
      <TableScroll>
      <table className="data-table" style={{ marginBottom: '20px' }}>
        <thead>
          <tr>
            <th className="col-sticky-rank" style={{ width: '24px' }}></th>
            <th className="col-sticky-team th-left">Team</th>
            <th>Div</th>
            <th>W-L</th>
            <th title="Win percentage">.PCT</th>
            <th title="Wild-card games back: +x.x = cushion over the cut, — = holding the last spot, x.x = games behind the cut">WCGB</th>
            <th title="Adjusted Run Margin per game — park-adjusted runs scored minus runs allowed. Small number is national rank.">AdjRM/G</th>
            <th title="Share of 10,000 simulated seasons in which this team reaches the postseason">PO%</th>
          </tr>
        </thead>
        <tbody>
          {wcTeams.map((team, i) => {
            const isInDiv = thisTeams.some(t => t.teamId === team.teamId)
            const isCutline = i === 2 // line below WC3, the last playoff spot
            let rowClass = i % 2 === 1 ? 'row-odd' : 'row-even'
            if (i < 3) rowClass += ' playoff-row'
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
                  <TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} />
                </td>
                <td className="td-muted">{divShort}</td>
                <td>{team.wins}-{team.losses}</td>
                <td className="td-muted">{winPct(team.wins, team.losses)}</td>
                <td className="td-muted">{team.wildCardGamesBack === '-' ? '—' : team.wildCardGamesBack ?? '—'}</td>
                <td className={team.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'} style={{ whiteSpace: 'nowrap' }}>
                  {fmt(team.adjRunMarginPerGame)}
                  <span className="metric-rank">{overallRank.get(team.teamId)}</span>
                </td>
                <OddsCell pct={odds.get(team.teamId)?.playoffPct} />
              </tr>
            )
          })}
        </tbody>
      </table>
      </TableScroll>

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
            <TableScroll>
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
            </TableScroll>
          </>
        )
      })()}
    </div>
  )
}
