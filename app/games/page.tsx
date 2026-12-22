import { displayAbbrev } from '@/lib/teamConstants'
import Link from 'next/link'
import { fetchScheduleForDate, fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchRecentResults, fetchTeamInjuredPlayers } from '@/lib/mlb-api'
import { buildTeamMetrics, calculateRecentRunMargin, blendRunMargin, calculateInjuryDelta, matchupQuality } from '@/lib/metrics'
import { mlbRanks } from '@/lib/mlb-rankings'
import { HOME_FIELD_ADVANTAGE_RUNS_PER_GAME, WIN_PROB_LOGISTIC_K, FORM_ARROW_THRESHOLD } from '@/lib/constants'
import { todayEastern, shiftDate, formatDateLabel } from '@/lib/dates'
import type { TeamMetrics, ScheduleGame, InjuredPlayer } from '@/lib/types'
import GamesTable, { type GameRow } from '@/components/GamesTable'

// Short tag shown on same-division matchups, e.g. "AL East"
const DIVISION_TAG: Record<string, string> = {
  'American League East':    'AL East',
  'American League Central': 'AL Central',
  'American League West':    'AL West',
  'National League East':    'NL East',
  'National League Central': 'NL Central',
  'National League West':    'NL West',
}

// "Gerrit Cole" -> "Cole" for the compact Starters column
function lastName(fullName: string): string {
  const parts = fullName.trim().split(' ')
  return parts.length > 1 ? parts.slice(1).join(' ') : fullName
}

interface Props {
  searchParams: Promise<{ date?: string }>
}

export async function generateMetadata({ searchParams }: Props) {
  const { date: dateParam } = await searchParams
  const date = dateParam ?? todayEastern()
  const [y, m, d] = date.split('-').map(Number)
  const label = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return { title: `Games · ${label}` }
}

export default async function GamesPage({ searchParams }: Props) {
  const { date: dateParam } = await searchParams
  const today = todayEastern()
  const date = dateParam ?? today
  const prevDay = shiftDate(date, -1)
  const nextDay = shiftDate(date, +1)
  const isToday = date === today

  const [games, allBatting, allPitching, standings] = await Promise.all([
    fetchScheduleForDate(date),
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
  ])

  // Build metrics map: teamId -> TeamMetrics
  const metricsMap = new Map<number, TeamMetrics>()
  for (const batting of allBatting) {
    const pitching = allPitching.find(p => p.teamId === batting.teamId)
    if (!pitching) continue
    const record = standings[batting.teamId] ?? { wins: 0, losses: 0 }
    metricsMap.set(batting.teamId, buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage))
  }

  // Recent results + current IL players for every team playing on this date,
  // for the current-state projection
  const slateTeamIds = [...new Set(games.flatMap(g => [g.homeTeamId, g.awayTeamId]))]
  const recentByTeam = new Map<number, ScheduleGame[]>()
  const injuredByTeam = new Map<number, InjuredPlayer[]>()
  await Promise.all(
    slateTeamIds.flatMap(id => [
      fetchRecentResults(id, 15).then(r => { recentByTeam.set(id, r) }),
      fetchTeamInjuredPlayers(id).then(p => { injuredByTeam.set(id, p) }).catch(() => { injuredByTeam.set(id, []) }),
    ])
  )

  // Current-state run margin = season AdjRM/G blended with recent-form run margin,
  // minus the established production currently sitting on the IL
  function currentStateMargin(teamId: number): number {
    const season = metricsMap.get(teamId)?.adjRunMarginPerGame ?? 0
    const recent = calculateRecentRunMargin(recentByTeam.get(teamId) ?? [], teamId)
    const blended = blendRunMargin(season, recent?.margin ?? null)
    const gamesPlayed = metricsMap.get(teamId)?.gamesPlayed ?? 0
    return blended + calculateInjuryDelta(injuredByTeam.get(teamId) ?? [], gamesPlayed)
  }

  // Hot/cold arrow when a team's last-15 form is well above/below its season level
  // (same threshold convention as the rankings page)
  function formArrowFor(teamId: number): 'up' | 'down' | undefined {
    const season = metricsMap.get(teamId)?.adjRunMarginPerGame
    const recent = calculateRecentRunMargin(recentByTeam.get(teamId) ?? [], teamId)
    if (season === undefined || !recent) return undefined
    const diff = recent.margin - season
    if (Math.abs(diff) < FORM_ARROW_THRESHOLD) return undefined
    return diff > 0 ? 'up' : 'down'
  }

  // Overall rank by season AdjRM/G (matches the main rankings page)
  const overallRank = mlbRanks([...metricsMap.values()], 'adjRunMarginPerGame')

  // Single-game win probability from an expected per-game run margin
  function projRunsToWinPct(margin: number): number {
    return 1 / (1 + Math.exp(-WIN_PROB_LOGISTIC_K * margin))
  }

  // Slate quality ranks among games you can still watch (non-final), 1 = best
  const qualityOf = (g: ScheduleGame) => matchupQuality(
    metricsMap.get(g.homeTeamId)?.adjRunMarginPerGame ?? 0,
    metricsMap.get(g.awayTeamId)?.adjRunMarginPerGame ?? 0,
  )
  const qualityRankByGame = new Map(
    games
      .filter(g => g.status !== 'Final')
      .sort((a, b) => qualityOf(b) - qualityOf(a))
      .map((g, i) => [g.gameId, i + 1])
  )

  // Build serializable rows for the client component (already in API time order)
  const rows: GameRow[] = games.map(game => {
    const home = metricsMap.get(game.homeTeamId)
    const away = metricsMap.get(game.awayTeamId)
    // Season strength drives the quality-of-matchup score and rank badges
    const homeNet = home?.adjRunMarginPerGame ?? 0
    const awayNet = away?.adjRunMarginPerGame ?? 0
    // Current-state strength (season blended with recent form) drives tonight's projection
    const homeCur = currentStateMargin(game.homeTeamId)
    const awayCur = currentStateMargin(game.awayTeamId)
    const projRd = (homeCur + HOME_FIELD_ADVANTAGE_RUNS_PER_GAME) - awayCur
    const winPct = projRunsToWinPct(Math.abs(projRd))
    const favoredAbbrev = displayAbbrev(projRd >= 0 ? game.homeTeamAbbreviation : game.awayTeamAbbreviation)

    const homeStanding = standings[game.homeTeamId]
    const awayStanding = standings[game.awayTeamId]
    const sameDivision = homeStanding && awayStanding &&
      homeStanding.divisionName && homeStanding.divisionName === awayStanding.divisionName

    const qualityRank = qualityRankByGame.get(game.gameId)

    return {
      gameId: game.gameId,
      gameTime: game.gameTime,
      status: game.status,
      homeAbbrev: displayAbbrev(game.homeTeamAbbreviation),
      awayAbbrev: displayAbbrev(game.awayTeamAbbreviation),
      homeName: home?.nickname ?? game.homeTeamName,
      awayName: away?.nickname ?? game.awayTeamName,
      homeScore: game.homeScore,
      awayScore: game.awayScore,
      homeRank: overallRank.get(game.homeTeamId),
      awayRank: overallRank.get(game.awayTeamId),
      homeRecord: homeStanding ? `${homeStanding.wins}–${homeStanding.losses}` : undefined,
      awayRecord: awayStanding ? `${awayStanding.wins}–${awayStanding.losses}` : undefined,
      homeForm: formArrowFor(game.homeTeamId),
      awayForm: formArrowFor(game.awayTeamId),
      divisionTag: sameDivision ? (DIVISION_TAG[homeStanding.divisionName] ?? undefined) : undefined,
      homeStarter: game.homeProbablePitcher ? lastName(game.homeProbablePitcher.name) : undefined,
      awayStarter: game.awayProbablePitcher ? lastName(game.awayProbablePitcher.name) : undefined,
      currentInning: game.currentInning,
      inningState: game.inningState,
      qualityScore: matchupQuality(homeNet, awayNet),
      qualityRank,
      projWinPct: winPct,
      projFavoredAbbrev: favoredAbbrev,
    }
  })

  const day = formatDateLabel(date).replace(/, \d{4}$/, '')
  const nav = <nav key="nav" className="nfl-week-nav" aria-label="MLB date navigation">
    <Link href={`/games?date=${prevDay}`}>← Prev</Link>
    <Link href="/games" aria-current={isToday ? 'page' : undefined}>Today</Link>
    <Link href={`/games?date=${nextDay}`}>Next →</Link>
  </nav>

  return <div className="nfl-page">
    <header className="nfl-hero">
      <h1>Games · {day}</h1>
      {rows.length > 0 && <span className="nfl-bar-tag">{rows.length} game{rows.length === 1 ? '' : 's'}</span>}
    </header>
    {rows.length === 0
      ? <>{nav}<p className="nfl-notice">No games are scheduled for this date.</p></>
      : <GamesTable rows={rows} nav={nav} />}
    <p className="nfl-method">Team ranks: <Link href="/mlb">AdjRM/G</Link> · Quality favors two strong, even teams · Win % uses current strength: season AdjRM/G, last-15 form, injuries and home field</p>
  </div>
}
