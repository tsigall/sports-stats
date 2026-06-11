import Link from 'next/link'
import { fetchScheduleForDate, fetchAllTeamBattingStats, fetchAllTeamPitchingStats, fetchStandingsWithDivisions, fetchRecentResults, fetchTeamInjuredPlayers } from '@/lib/mlb-api'
import { buildTeamMetrics, calculateRecentRunMargin, blendRunMargin, calculateInjuryDelta, matchupQuality } from '@/lib/metrics'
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
  const overallRank = new Map(
    [...metricsMap.values()]
      .sort((a, b) => b.adjRunMarginPerGame - a.adjRunMarginPerGame)
      .map((t, i) => [t.teamId, i + 1])
  )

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
    const projFavored = projRd >= 0
      ? `${game.homeTeamAbbreviation} +${projRd.toFixed(2)}`
      : `${game.awayTeamAbbreviation} +${Math.abs(projRd).toFixed(2)}`
    const winPct = projRunsToWinPct(Math.abs(projRd))
    const favoredAbbrev = projRd >= 0 ? game.homeTeamAbbreviation : game.awayTeamAbbreviation

    const homeStanding = standings[game.homeTeamId]
    const awayStanding = standings[game.awayTeamId]
    const sameDivision = homeStanding && awayStanding &&
      homeStanding.divisionName && homeStanding.divisionName === awayStanding.divisionName

    const qualityRank = qualityRankByGame.get(game.gameId)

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
      homeRecord: homeStanding ? `${homeStanding.wins}-${homeStanding.losses}` : undefined,
      awayRecord: awayStanding ? `${awayStanding.wins}-${awayStanding.losses}` : undefined,
      homeForm: formArrowFor(game.homeTeamId),
      awayForm: formArrowFor(game.awayTeamId),
      divisionTag: sameDivision ? (DIVISION_TAG[homeStanding.divisionName] ?? undefined) : undefined,
      homeStarter: game.homeProbablePitcher ? lastName(game.homeProbablePitcher.name) : undefined,
      awayStarter: game.awayProbablePitcher ? lastName(game.awayProbablePitcher.name) : undefined,
      currentInning: game.currentInning,
      inningState: game.inningState,
      qualityScore: matchupQuality(homeNet, awayNet),
      qualityRank,
      isBestGame: qualityRank === 1,
      projFavored,
      projWinPct: winPct,
      projFavoredAbbrev: favoredAbbrev,
    }
  })

  const bestGame = rows.find(r => r.isBestGame)
  const liveCount = rows.filter(r => r.status === 'Live').length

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
              Games
            </h2>
            <p className="hero-subtitle" style={{
              fontSize: '11px',
              lineHeight: 1.45,
              color: 'var(--color-text-muted)',
              fontFamily: 'var(--font-sans)',
              margin: '6px 0 0',
              maxWidth: '540px',
            }}>
              {formatDateLabel(date)} — {rows.length === 0 ? 'no games scheduled' : `${rows.length} game${rows.length === 1 ? '' : 's'}`}.{' '}
              <strong style={{ fontWeight: 600, color: 'var(--color-hero-text)' }}>Quality</strong>
              {' '}rates each matchup by how strong and how evenly matched the two teams are.
            </p>
          </div>

          {/* Best Game + Live Now callouts — hidden on mobile */}
          {(bestGame || liveCount > 0) && (
            <div className="hero-callouts" style={{ textAlign: 'right' }}>
              <div style={{ display: 'flex', gap: '26px', alignItems: 'flex-end', justifyContent: 'flex-end' }}>
                {bestGame && (
                  <div className="hero-division-card">
                    <span className="hero-division-card-div">Best Game</span>
                    <Link href={`/matchup/${bestGame.gameId}`} style={{ textDecoration: 'none' }}>
                      <span className="hero-division-card-team">
                        {bestGame.awayRank ? `#${bestGame.awayRank} ` : ''}{bestGame.awayAbbrev}
                        {' @ '}
                        {bestGame.homeRank ? `#${bestGame.homeRank} ` : ''}{bestGame.homeAbbrev}
                      </span>
                    </Link>
                    <span className="hero-division-card-record">
                      {bestGame.status === 'Live' ? 'Live now' : bestGame.gameTime}
                    </span>
                  </div>
                )}
                {liveCount > 0 && (
                  <div className="hero-division-card">
                    <span className="hero-division-card-div">Live Now</span>
                    <span className="hero-division-card-team">{liveCount}</span>
                    <span className="hero-division-card-record">
                      {liveCount === 1 ? 'game in progress' : 'games in progress'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Date navigation */}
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
        {rows.length > 0 && (
          <span style={{ marginLeft: 'auto', fontSize: '11px', color: 'var(--color-text-muted)' }}>
            {rows.length} game{rows.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      {rows.length === 0 ? (
        <p style={{
          fontFamily: 'var(--font-serif)',
          fontSize: '16px',
          color: 'var(--color-text-secondary)',
          textAlign: 'center',
          margin: '36px 0',
        }}>
          No games scheduled for this date.
        </p>
      ) : (
        <GamesTable rows={rows} />
      )}
    </div>
  )
}
