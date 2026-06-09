import Link from 'next/link'
import { fetchScheduleForDate, fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandings, fetchRecentResults, fetchTeamInjuredPlayers } from '@/lib/mlb-api'
import { buildTeamMetrics, calculateRecentRunMargin, blendRunMargin, calculateInjuryDelta } from '@/lib/metrics'
import { HOME_FIELD_ADVANTAGE_RUNS_PER_GAME, WIN_PROB_LOGISTIC_K } from '@/lib/constants'
import type { TeamMetrics, ScheduleGame, InjuredPlayer } from '@/lib/types'
import GamesTable, { type GameRow } from '@/components/GamesTable'

// Shift a YYYY-MM-DD date string by +/- days without timezone issues
function shiftDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + days)
  return [
    dt.getFullYear(),
    String(dt.getMonth() + 1).padStart(2, '0'),
    String(dt.getDate()).padStart(2, '0'),
  ].join('-')
}

function formatDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  })
}

interface Props {
  searchParams: Promise<{ date?: string }>
}

export async function generateMetadata({ searchParams }: Props) {
  const { date: dateParam } = await searchParams
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  const date = dateParam ?? today
  const [y, m, d] = date.split('-').map(Number)
  const label = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return { title: `Games · ${label}` }
}

export default async function GamesPage({ searchParams }: Props) {
  const { date: dateParam } = await searchParams
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
  const date = dateParam ?? today
  const prevDay = shiftDate(date, -1)
  const nextDay = shiftDate(date, +1)
  const isToday = date === today

  const [games, allBatting, allPitching, standings] = await Promise.all([
    fetchScheduleForDate(date),
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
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

  // Overall rank by season AdjRM/G (matches the main rankings page)
  const overallRank = new Map(
    [...metricsMap.values()]
      .sort((a, b) => b.adjRunMarginPerGame - a.adjRunMarginPerGame)
      .map((t, i) => [t.teamId, i + 1])
  )

  // Single-game win probability from an expected per-game run margin
  function projRunsToWinPct(margin: number): number {
    return 1 / (1 + Math.exp(-WIN_PROB_LOGISTIC_K * margin))
  }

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
    const projFavored = projRd >= 0
      ? `${game.homeTeamAbbreviation} +${projRd.toFixed(2)}`
      : `${game.awayTeamAbbreviation} +${Math.abs(projRd).toFixed(2)}`
    const winPct = projRunsToWinPct(Math.abs(projRd))
    const favoredAbbrev = projRd >= 0 ? game.homeTeamAbbreviation : game.awayTeamAbbreviation

    return {
      gameId: game.gameId,
      gameTime: game.gameTime,
      status: game.status,
      homeAbbrev: game.homeTeamAbbreviation,
      awayAbbrev: game.awayTeamAbbreviation,
      homeScore: game.homeScore,
      awayScore: game.awayScore,
      homeNet,
      awayNet,
      homeRank: overallRank.get(game.homeTeamId),
      awayRank: overallRank.get(game.awayTeamId),
      qualityScore: (homeNet + awayNet) / 2 - 0.5 * Math.abs(homeNet - awayNet),
      projFavored,
      projWinPct: winPct,
      projFavoredAbbrev: favoredAbbrev,
    }
  })

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '14px 0 12px' }}>
        <Link href={`/games?date=${prevDay}`} className="date-nav-link">← Prev</Link>
        <h2 className="page-heading" style={{ margin: 0 }}>
          {isToday ? 'Today — ' : ''}{formatDateLabel(date)}
        </h2>
        <Link href={`/games?date=${nextDay}`} className="date-nav-link">Next →</Link>
        {!isToday && (
          <Link href="/games" className="date-nav-today">
            Back to today
          </Link>
        )}
      </div>

      {rows.length === 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No games scheduled for this date.</p>
      ) : (
        <>
          <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: '0 0 8px' }}>
            Click <strong>Quality ↕</strong> to sort by best matchup — rewards two strong teams, penalizes mismatches. Default sort is by game time.
          </p>
          <GamesTable rows={rows} />
        </>
      )}
    </div>
  )
}
