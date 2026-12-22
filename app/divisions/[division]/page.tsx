import Link from 'next/link'
import { notFound } from 'next/navigation'
import { fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchRecentResults } from '@/lib/mlb-api'
import { buildTeamMetrics, simulatePostseasonOdds, finalizeProjectedRecords, type PostseasonOdds, type RemainingGame } from '@/lib/metrics'
import { buildProjectionInputs } from '@/lib/projections'
import { mlbRanks } from '@/lib/mlb-rankings'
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
  return <td className={muted ? 'mlb-long-shot' : undefined}>{text}</td>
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
  const overallRank = mlbRanks(allTeams, 'adjRunMarginPerGame')
  const offRank     = mlbRanks(allTeams, 'adjRunsScoredPerGame')
  const pitRank     = mlbRanks(allTeams, 'adjRunsAllowedPerGame')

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

  const slugFor = (label: string) => Object.entries(SLUG_TO_LABEL).find(([, v]) => v === label)?.[0] ?? ''
  const divStats = divRankSorted.map(([label, avgNet]) => {
    const teams = divisionMap[label] ?? []
    return {
      label, avgNet, leader: teams[0] as TeamRow | undefined,
      totalW: teams.reduce((s, t) => s + t.wins, 0), totalL: teams.reduce((s, t) => s + t.losses, 0),
    }
  })
  const marginCell = (team: TeamRow) => <td className={team.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>{fmt(team.adjRunMarginPerGame)}<span className="metric-rank">{overallRank.get(team.teamId)}</span></td>

  return <div className="nfl-page">
    <header className="nfl-hero">
      <h1>{divLabel}</h1>
      <span className="nfl-bar-tag">#{divRank.get(divLabel)} of {DIVISION_ORDER.length} divisions by AdjRM/G</span>
    </header>
    <nav className="nfl-week-nav" aria-label="Divisions">
      {DIVISION_ORDER.map(label => <Link key={label} href={`/divisions/${slugFor(label)}`} aria-current={label === divLabel ? 'page' : undefined}>{label}</Link>)}
    </nav>
    {verdict && <p className="mlb-note">{verdict}{schedNote}</p>}

    <section className="mlb-section">
      <table className="data-table nfl-standings-table mlb-table table-sticky">
        <caption className="sr-only">{divLabel} standings, ratings and projections</caption>
        <thead><tr>
          <th scope="col" className="th-left">Team</th>
          <th scope="col">W-L</th>
          <th scope="col" className="mlb-wide" title="Record within this division">Div</th>
          <th scope="col" title="Games behind the division leader">GB</th>
          <th scope="col" className="th-left mlb-wide mlb-form" title="Last 10 games, oldest to newest, then the current streak">L10</th>
          <th scope="col" title="Park-adjusted runs scored minus runs allowed per game, with league rank"><span className="label-full">AdjRM/G</span><span className="label-short" aria-hidden="true">AdjRM</span></th>
          <th scope="col" className="mlb-wide" title="Park-adjusted runs scored per game, with league rank">Off</th>
          <th scope="col" className="mlb-wide" title="Park-adjusted runs allowed per game, with league rank; lower is better">Pit</th>
          <th scope="col" title="Projected final record; matches the rankings page">Proj</th>
          <th scope="col" title="Share of 10,000 simulated seasons in which this team wins the division">Div%</th>
          <th scope="col" title="Share of 10,000 simulated seasons in which this team reaches the postseason">PO%</th>
        </tr></thead>
        <tbody>{thisTeams.map((team, i) => {
          const status = playoffStatus.get(team.teamId)
          const recent = recentByTeam.get(team.teamId) ?? []
          const proj = projRecords.get(team.teamId)
          return <tr key={team.teamId} className={`${status ? 'playoff-row' : ''}${i === 0 ? ' cutline-row' : ''}${i % 2 ? ' row-odd' : ''}`.trim() || undefined}>
            <th scope="row">
              <TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} />
              {team.clinchIndicator && <span className="mlb-berth" title="Clinched">{team.clinchIndicator}</span>}
              {status && <span className="mlb-berth">{status === 'div' ? 'DIV' : 'WC'}</span>}
            </th>
            <td>{team.wins}–{team.losses}</td>
            <td className="mlb-wide">{team.divisionWins}–{team.divisionLosses}</td>
            <td>{team.gamesBack === '-' ? '—' : team.gamesBack}</td>
            <td className="td-left mlb-wide mlb-form">
              {recent.length > 0 ? <FormSparkline games={recent} teamId={team.teamId} max={10} />
                : team.lastTenWins !== undefined ? `${team.lastTenWins}–${team.lastTenLosses}` : '—'}
              {team.streakCode && <span className={`mlb-streak ${team.streakCode.startsWith('W') ? 'form-up' : 'form-down'}`}>{team.streakCode}</span>}
            </td>
            {marginCell(team)}
            <td className="mlb-wide">{fmtRate(team.adjRunsScoredPerGame)}<span className="metric-rank">{offRank.get(team.teamId)}</span></td>
            <td className="mlb-wide">{fmtRate(team.adjRunsAllowedPerGame)}<span className="metric-rank">{pitRank.get(team.teamId)}</span></td>
            <td>{proj ? `${proj.wins}–${proj.losses}` : '—'}</td>
            <OddsCell pct={odds.get(team.teamId)?.divPct} />
            <OddsCell pct={odds.get(team.teamId)?.playoffPct} />
          </tr>
        })}</tbody>
      </table>
    </section>

    <div className="nfl-conferences">
      <section className="mlb-section" aria-labelledby="wild-card">
        <h2 className="page-heading" id="wild-card">{league} Wild Card</h2>
        <table className="data-table nfl-standings-table mlb-table table-sticky">
          <caption className="sr-only">{league} wild-card race, division leaders excluded. The top three hold a playoff spot.</caption>
          <thead><tr>
            <th scope="col" className="mlb-rank" aria-label="Rank">#</th>
            <th scope="col" className="th-left">Team</th>
            <th scope="col" className="th-left">Div</th>
            <th scope="col">W-L</th>
            <th scope="col" className="mlb-wide">Pct</th>
            <th scope="col" title="Wild-card games back: + is the cushion over the cut, — holds the last spot, otherwise games behind the cut">WCGB</th>
            <th scope="col" title="Park-adjusted runs scored minus runs allowed per game, with league rank"><span className="label-full">AdjRM/G</span><span className="label-short" aria-hidden="true">AdjRM</span></th>
            <th scope="col" title="Share of 10,000 simulated seasons in which this team reaches the postseason">PO%</th>
          </tr></thead>
          <tbody>{wcTeams.map((team, i) => {
            const teamDivLabel = DIVISION_ORDER.find(d => (divisionMap[d] ?? []).some(t => t.teamId === team.teamId)) ?? ''
            const inDivision = teamDivLabel === divLabel
            return <tr key={team.teamId} className={`${i < 3 ? 'playoff-row' : ''}${i === 2 ? ' cutline-row' : ''}${i % 2 ? ' row-odd' : ''}${inDivision ? ' mlb-current' : ''}`.trim() || undefined}>
              <td className="mlb-rank">{i + 1}</td>
              <th scope="row"><TeamNameLink abbreviation={team.abbreviation} nickname={team.nickname} /></th>
              <td className="td-left">{teamDivLabel.replace(/^[AN]L /, '')}</td>
              <td>{team.wins}–{team.losses}</td>
              <td className="mlb-wide">{winPct(team.wins, team.losses)}</td>
              <td>{!team.wildCardGamesBack || team.wildCardGamesBack === '-' ? '—' : team.wildCardGamesBack}</td>
              {marginCell(team)}
              <OddsCell pct={odds.get(team.teamId)?.playoffPct} />
            </tr>
          })}</tbody>
        </table>
      </section>
      <section className="mlb-section" aria-labelledby="division-rankings">
        <h2 className="page-heading" id="division-rankings">Division Rankings</h2>
        <table className="data-table nfl-standings-table mlb-table table-sticky">
          <caption className="sr-only">Divisions ranked by average AdjRM/G</caption>
          <thead><tr>
            <th scope="col" className="mlb-rank" aria-label="Rank">#</th>
            <th scope="col" className="th-left">Division</th>
            <th scope="col" title="Combined record of the five teams">W-L</th>
            <th scope="col" title="Average AdjRM/G of the five teams">Avg</th>
            <th scope="col" className="th-left mlb-form">Leader</th>
            <th scope="col" title="The leader's AdjRM/G, with league rank"><span className="label-full">AdjRM/G</span><span className="label-short" aria-hidden="true">AdjRM</span></th>
          </tr></thead>
          <tbody>{divStats.map(({ label, totalW, totalL, avgNet, leader }, i) => <tr key={label} className={`${i % 2 ? 'row-odd' : ''}${label === divLabel ? ' mlb-current' : ''}`.trim() || undefined}>
            <td className="mlb-rank">{i + 1}</td>
            <th scope="row"><Link href={`/divisions/${slugFor(label)}`} className="nfl-identity-link">{label}</Link></th>
            <td>{totalW}–{totalL}</td>
            <td className={avgNet >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>{fmt(avgNet)}</td>
            <td className="td-left mlb-form">{leader ? <TeamNameLink abbreviation={leader.abbreviation} nickname={leader.nickname} /> : '—'}</td>
            {leader ? marginCell(leader) : <td>—</td>}
          </tr>)}</tbody>
        </table>
      </section>
    </div>
    <p className="nfl-method">Proj, Div% and PO% come from 10,000 simulations of the remaining schedule, with each team&apos;s season AdjRM/G blended with its last 15 games · AdjRM/G: <Link href="/mlb">method</Link></p>
  </div>
}
