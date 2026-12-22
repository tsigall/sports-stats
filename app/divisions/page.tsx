import Link from 'next/link'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions } from '@/lib/mlb-api'
import { buildTeamMetrics, simulatePostseasonOdds } from '@/lib/metrics'
import { buildProjectionInputs } from '@/lib/projections'
import { mlbRanks } from '@/lib/mlb-rankings'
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
  return <td className={muted ? 'mlb-long-shot' : undefined}>{text}</td>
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
  const overallRank = mlbRanks(allTeams, 'adjRunMarginPerGame')

  // Postseason odds: same projection inputs (and seed) as the rankings page
  const { remainingGames, projectionTeams } = await buildProjectionInputs(allTeams)
  const divisionByTeamId = new Map(allTeams.map(t => {
    const div = DIVISION_ORDER.find(d => (divisionMap[d] ?? []).some(x => x.teamId === t.teamId)) ?? ''
    return [t.teamId, div] as const
  }))
  const odds = simulatePostseasonOdds(projectionTeams, divisionByTeamId, remainingGames)

  // Header notes: tightest race (min GB between #1/#2) and hottest team (best L10)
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

  return <div className="nfl-page">
    <header className="nfl-hero">
      <h1>2026 MLB Divisions</h1>
      {tightest && <span className="nfl-bar-tag">Tightest race: {tightest.div}, {tightest.gb === 0 ? 'tied' : `${tightest.gb.toFixed(1)} GB`}</span>}
      {hottest && <span className="nfl-bar-tag">Hottest: {hottest.nickname}, {hottest.lastTenWins}–{hottest.lastTenLosses} L10</span>}
    </header>
    <div className="nfl-conferences">
      {(['AL', 'NL'] as const).map(league => {
        const leagueDivs = league === 'AL' ? AL_DIVS : NL_DIVS
        const leagueTeams = leagueDivs.flatMap(d => divisionMap[d] ?? [])
        const wcTeams = wildCardOrder(leagueTeams, playoffStatus).slice(0, 5)
        return <div key={league}>
          {leagueDivs.map(divLabel => {
            const slug = DIVISION_SLUGS[divLabel]
            return <section key={divLabel} className="mlb-section" aria-labelledby={slug}>
              <h2 className="page-heading" id={slug}>{divLabel} <Link href={`/divisions/${slug}`} aria-label={`${divLabel} full standings`}>Full standings</Link></h2>
              <table className="data-table nfl-standings-table mlb-table table-sticky">
                <caption className="sr-only">{divLabel} standings</caption>
                <thead><tr>
                  <th scope="col" className="th-left">Team</th>
                  <th scope="col">W-L</th>
                  <th scope="col">GB</th>
                  <th scope="col" title="Record over the last 10 games">L10</th>
                  <th scope="col" title="Park-adjusted runs scored minus runs allowed per game, with league rank">AdjRM/G</th>
                  <th scope="col" title="Share of 10,000 simulated seasons in which this team wins the division">Div%</th>
                </tr></thead>
                <tbody>{(divisionMap[divLabel] ?? []).map((team, i) => {
                  const status = playoffStatus.get(team.teamId)
                  return <tr key={team.teamId} className={`${i === 0 ? 'playoff-row' : ''}${i % 2 ? ' row-odd' : ''}`.trim() || undefined}>
                    <th scope="row">
                      <TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} />
                      {team.clinchIndicator && <span className="mlb-berth" title="Clinched">{team.clinchIndicator}</span>}
                      {status && <span className="mlb-berth">{status === 'div' ? 'DIV' : 'WC'}</span>}
                    </th>
                    <td>{team.wins}–{team.losses}</td>
                    <td>{team.gamesBack === '-' ? '—' : team.gamesBack}</td>
                    <td>{team.lastTenWins !== undefined ? `${team.lastTenWins}–${team.lastTenLosses}` : '—'}</td>
                    <td className={team.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>{fmt(team.adjRunMarginPerGame)}<span className="metric-rank">{overallRank.get(team.teamId)}</span></td>
                    <OddsCell pct={odds.get(team.teamId)?.divPct} />
                  </tr>
                })}</tbody>
              </table>
            </section>
          })}
          {wcTeams.length > 0 && <section className="mlb-section" aria-labelledby={`${league}-wild-card`}>
            <h2 className="page-heading" id={`${league}-wild-card`}>{league} Wild Card</h2>
            <table className="data-table nfl-standings-table mlb-table table-sticky">
              <caption className="sr-only">{league} wild-card race, division leaders excluded. The top three hold a playoff spot.</caption>
              <thead><tr>
                <th scope="col" className="mlb-rank" aria-label="Rank">#</th>
                <th scope="col" className="th-left">Team</th>
                <th scope="col">W-L</th>
                <th scope="col" title="Wild-card games back: + is the cushion over the cut, — holds the last spot, otherwise games behind the cut">WCGB</th>
                <th scope="col" title="Share of 10,000 simulated seasons in which this team reaches the postseason">PO%</th>
              </tr></thead>
              <tbody>{wcTeams.map((team, i) => <tr key={team.teamId} className={`${i < 3 ? 'playoff-row' : ''}${i === 2 ? ' cutline-row' : ''}${i % 2 ? ' row-odd' : ''}`.trim() || undefined}>
                <td className="mlb-rank">{i + 1}</td>
                <th scope="row"><TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} /></th>
                <td>{team.wins}–{team.losses}</td>
                <td>{!team.wildCardGamesBack || team.wildCardGamesBack === '-' ? '—' : team.wildCardGamesBack}</td>
                <OddsCell pct={odds.get(team.teamId)?.playoffPct} />
              </tr>)}</tbody>
            </table>
          </section>}
        </div>
      })}
    </div>
    <p className="nfl-method">Div% and PO% come from 10,000 simulations of the remaining schedule · AdjRM/G: <Link href="/mlb">method</Link></p>
  </div>
}
