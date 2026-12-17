import TableScroll from '@/components/TableScroll'
import Link from 'next/link'
import { Suspense, type ComponentProps } from 'react'
import { notFound } from 'next/navigation'
import {
  fetchGameById,
  isUnplayedGame,
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandings,
  fetchProbablePitchers,
  fetchLinescore,
  fetchGameLineups,
  fetchTeamBatters,
  fetchTeamPitchers,
  fetchRecentResults,
  fetchLeaguePlayerRanks,
  fetchTeamHittingSplits,
  fetchTeamInjuredPlayers,
} from '@/lib/mlb-api'
import type { Linescore, BatterStats, StarterStats, ScheduleGame, TeamMetrics, InjuredPlayer } from '@/lib/types'
import { buildTeamMetrics, calculateRecentRunMargin, blendRunMargin, calculateInjuryDelta } from '@/lib/metrics'
import { HOME_FIELD_ADVANTAGE_RUNS_PER_GAME, WIN_PROB_LOGISTIC_K } from '@/lib/constants'
import BatterTable from '@/components/BatterTable'
import KeyPlayers from '@/components/KeyPlayers'
import WhatToWatch from '@/components/WhatToWatch'
import { generateGameNarrative } from '@/lib/groq'

// Matchup page makes ~30+ parallel player API calls in the worst case.
// Give Vercel a larger timeout budget to be safe.
export const maxDuration = 30

interface Props {
  params: Promise<{ gameId: string }>
}

export async function generateMetadata({ params }: Props) {
  const { gameId: gameIdStr } = await params
  const gameId = parseInt(gameIdStr, 10)
  if (isNaN(gameId)) return { title: 'Matchup' }
  const game = await fetchGameById(gameId)
  if (!game) return { title: 'Matchup' }
  return { title: `${game.awayTeamAbbreviation} vs ${game.homeTeamAbbreviation}` }
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatGameDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${day}`
}

// Baseball convention: 66.667 innings displays as "66.2" (66 innings + 2 outs)
function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

// Current streak from most-recent-first results, e.g. { type: 'W', n: 3 } → "W3"
function computeStreak(results: ScheduleGame[], teamId: number): { type: 'W' | 'L'; n: number } | null {
  if (results.length === 0) return null
  const isWin = (g: ScheduleGame) =>
    g.homeTeamId === teamId
      ? (g.homeScore ?? 0) > (g.awayScore ?? 0)
      : (g.awayScore ?? 0) > (g.homeScore ?? 0)
  const type = isWin(results[0]) ? 'W' : 'L'
  let n = 0
  for (const g of results) {
    if ((isWin(g) ? 'W' : 'L') === type) n++
    else break
  }
  return { type, n }
}

function FormCell({ results, teamId }: { results: ScheduleGame[]; teamId: number }) {
  const last5 = results.slice(0, 5)
  if (last5.length === 0) return <span style={{ color: 'var(--color-text-muted)' }}>—</span>
  const isWin = (g: ScheduleGame) =>
    g.homeTeamId === teamId
      ? (g.homeScore ?? 0) > (g.awayScore ?? 0)
      : (g.awayScore ?? 0) > (g.homeScore ?? 0)
  const wins = last5.filter(isWin).length
  const streak = computeStreak(last5, teamId)!
  const streakColor = streak.type === 'W' ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)'
  return (
    <span style={{ whiteSpace: 'nowrap', fontSize: '11px' }}>
      {wins}-{last5.length - wins}{' '}
      <span style={{ color: streakColor, fontWeight: 600 }}>{streak.type}{streak.n}</span>
    </span>
  )
}

// One team's compact IL-impact summary for the head-to-head footnote, e.g.
// "LAD −0.61 R/G (out: Blake Snell, Tyler Glasnow, Tommy Edman +9 more)".
// Returns null when the IL has no measurable impact on the projection.
function injuryNote(abbrev: string, injured: InjuredPlayer[], delta: number): string | null {
  if (Math.abs(delta) < 0.005) return null
  const out = [...injured].filter(p => p.war > 0).sort((a, b) => b.war - a.war)
  if (out.length === 0) return null
  const names = out.slice(0, 3).map(p => p.playerName)
  const more = out.length - names.length
  const sign = delta < 0 ? '−' : '+'
  return `${abbrev} ${sign}${Math.abs(delta).toFixed(2)} R/G (out: ${names.join(', ')}${more > 0 ? ` +${more} more` : ''})`
}

function splitPitchers(pitchers: StarterStats[]) {
  const rotation = pitchers.filter(p => (p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3)
  const bullpen = [...pitchers
    .filter(p => !((p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3) && (p.gamesPlayed ?? 0) >= 1)]
    .sort((a, b) => b.war - a.war)
    .filter(p => (p.gamesPlayed ?? 0) >= 5)
    .slice(0, 4)
  return { rotation, bullpen }
}

function LinescoreTable({ linescore, awayAbbrev, homeAbbrev }: {
  linescore: Linescore
  awayAbbrev: string
  homeAbbrev: string
}) {
  // Always show at least 9 innings; pad with empty entries for innings not yet played
  const maxInning = Math.max(9, ...linescore.innings.map(i => i.num))
  const byNum = new Map(linescore.innings.map(i => [i.num, i]))
  const innings = Array.from({ length: maxInning }, (_, idx) => {
    const num = idx + 1
    return byNum.get(num) ?? { num, home: {}, away: {} }
  })

  return (
    <div style={{ marginBottom: '16px', overflowX: 'auto' }}>
      <table className="data-table" style={{ width: 'auto' }}>
        <thead>
          <tr>
            <th className="th-left" style={{ minWidth: '40px' }}></th>
            {innings.map(inn => (
              <th key={inn.num} style={{ minWidth: '22px' }}>{inn.num}</th>
            ))}
            <th style={{ borderLeft: '2px solid var(--color-border)' }}>R</th>
            <th>H</th>
            <th>E</th>
          </tr>
        </thead>
        <tbody>
          {[
            { label: awayAbbrev, side: 'away' as const, total: linescore.awayTotal },
            { label: homeAbbrev, side: 'home' as const, total: linescore.homeTotal },
          ].map(({ label, side, total }, i) => (
            <tr key={label} className={i % 2 === 0 ? '' : 'row-alt'}>
              <td className="td-left" style={{ fontWeight: 700, paddingLeft: '8px' }}>{label}</td>
              {innings.map(inn => (
                <td key={inn.num}>
                  {inn[side].runs !== undefined ? inn[side].runs : <span style={{ color: 'var(--color-text-muted)' }}>–</span>}
                </td>
              ))}
              <td style={{ fontWeight: 700, borderLeft: '2px solid var(--color-border)' }}>{total.runs}</td>
              <td style={{ fontWeight: 700 }}>{total.hits}</td>
              <td style={{ fontWeight: 700 }}>{total.errors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Streams the Groq narrative behind a Suspense boundary so the LLM round-trip
// never blocks the rest of the page. The fallback renders the same component
// with narrative=null (instant rule-based bullets), and the AI text swaps in.
async function WhatToWatchSection({ gameId, gameDate, isFutureGame, ctx, watch }: {
  gameId: number
  gameDate: string
  isFutureGame: boolean
  ctx: Parameters<typeof generateGameNarrative>[1]
  watch: Omit<ComponentProps<typeof WhatToWatch>, 'narrative'>
}) {
  const narrative = isFutureGame ? null : await generateGameNarrative(gameId, ctx, gameDate)
  return <WhatToWatch {...watch} narrative={narrative} />
}

export default async function MatchupPage({ params }: Props) {
  const { gameId: gameIdStr } = await params
  const gameId = parseInt(gameIdStr, 10)
  if (isNaN(gameId)) notFound()

  const [game, allBatting, allPitching, standings] = await Promise.all([
    fetchGameById(gameId),
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandings(),
  ])

  if (!game) notFound()
  if (isUnplayedGame(game)) {
    return (
      <div className="page-heading-row">
        <h1 className="page-heading">{game.awayTeamName} @ {game.homeTeamName}</h1>
        <span className="page-heading-hint">{formatGameDate(game.gameDate)} · {game.detailedState}</span>
      </div>
    )
  }

  const homeBatting = allBatting.find(b => b.teamId === game.homeTeamId)
  const awayBatting = allBatting.find(b => b.teamId === game.awayTeamId)
  const homePitching = allPitching.find(p => p.teamId === game.homeTeamId)
  const awayPitching = allPitching.find(p => p.teamId === game.awayTeamId)

  if (!homeBatting || !awayBatting || !homePitching || !awayPitching) notFound()

  const homeRecord = standings[game.homeTeamId] ?? { wins: 0, losses: 0 }
  const awayRecord = standings[game.awayTeamId] ?? { wins: 0, losses: 0 }

  // buildTeamMetrics is synchronous — call it directly, then fetch probable pitchers + linescore in parallel
  const homeMetrics = buildTeamMetrics(homeBatting, homePitching, homeRecord.wins, homeRecord.losses, homePitching.earnedRunAverage)
  const awayMetrics = buildTeamMetrics(awayBatting, awayPitching, awayRecord.wins, awayRecord.losses, awayPitching.earnedRunAverage)

  const isStarted = game.status === 'Final' || game.status === 'Live'
  const [
    probablePitchers, linescore, lineups,
    homeBatters, awayBatters,
    homePitcherList, awayPitcherList,
    homeRecentResults, awayRecentResults,
    leagueRanks, homeHittingSplits, awayHittingSplits,
    homeInjured, awayInjured,
  ] = await Promise.all([
    fetchProbablePitchers(gameId),
    isStarted ? fetchLinescore(gameId) : Promise.resolve(null),
    fetchGameLineups(gameId),
    fetchTeamBatters(game.homeTeamId, game.homeTeamAbbreviation),
    fetchTeamBatters(game.awayTeamId, game.awayTeamAbbreviation),
    fetchTeamPitchers(game.homeTeamId),
    fetchTeamPitchers(game.awayTeamId),
    fetchRecentResults(game.homeTeamId, 15),
    fetchRecentResults(game.awayTeamId, 15),
    fetchLeaguePlayerRanks(),
    fetchTeamHittingSplits(game.homeTeamId),
    fetchTeamHittingSplits(game.awayTeamId),
    fetchTeamInjuredPlayers(game.homeTeamId).catch((): InjuredPlayer[] => []),
    fetchTeamInjuredPlayers(game.awayTeamId).catch((): InjuredPlayer[] => []),
  ])
  const homeStarter = probablePitchers.home
  const awayStarter = probablePitchers.away

  // Pitcher splits for KeyPlayers
  const homeSplit = splitPitchers(homePitcherList)
  const awaySplit = splitPitchers(awayPitcherList)

  // League-wide team rankings
  const allMetricsList: TeamMetrics[] = []
  for (const b of allBatting) {
    const p = allPitching.find(x => x.teamId === b.teamId)
    if (!p) continue
    const r = standings[b.teamId]
    allMetricsList.push(buildTeamMetrics(b, p, r?.wins ?? 0, r?.losses ?? 0, p.earnedRunAverage))
  }
  function rankTeam(
    teamId: number,
    key: 'adjRunMarginPerGame' | 'adjRunsScoredPerGame' | 'adjRunsAllowedPerGame',
    lowerBetter = false,
  ): number {
    return [...allMetricsList]
      .sort((a, b) => lowerBetter ? a[key] - b[key] : b[key] - a[key])
      .findIndex(m => m.teamId === teamId) + 1
  }
  const homeNetRank = rankTeam(game.homeTeamId, 'adjRunMarginPerGame')
  const homeOffRank = rankTeam(game.homeTeamId, 'adjRunsScoredPerGame')
  const homePitRank = rankTeam(game.homeTeamId, 'adjRunsAllowedPerGame', true)
  const awayNetRank = rankTeam(game.awayTeamId, 'adjRunMarginPerGame')
  const awayOffRank = rankTeam(game.awayTeamId, 'adjRunsScoredPerGame')
  const awayPitRank = rankTeam(game.awayTeamId, 'adjRunsAllowedPerGame', true)

  const todayET = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const isFutureGame = game.gameDate > todayET

  // Build each team's displayed lineup.
  // Prefer the actual posted order from /boxscore; otherwise fall back to top-9-by-PA
  // using the same sort rule as the team page.
  function buildLineup(
    lineupEntries: typeof lineups.home,
    batters: BatterStats[],
  ): { players: BatterStats[]; posted: boolean } {
    const byId = new Map(batters.map(b => [b.batterId, b]))
    if (lineupEntries.length >= 9) {
      const resolved: BatterStats[] = []
      for (const entry of lineupEntries.slice(0, 9)) {
        const stats = byId.get(entry.batterId)
        if (stats) {
          // Override position with the lineup's defensive assignment for this game.
          resolved.push({ ...stats, position: entry.position || stats.position, batHand: entry.batHand ?? stats.batHand })
        }
      }
      if (resolved.length === 9) return { players: resolved, posted: true }
    }
    const topNine = [...batters]
      .sort((a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed)
      .slice(0, 9)
    return { players: topNine, posted: false }
  }

  const awayLineup = buildLineup(lineups.away, awayBatters)
  const homeLineup = buildLineup(lineups.home, homeBatters)

  // Narrative context is fully resolved here; the Groq call itself is deferred
  // to <WhatToWatchSection> behind Suspense so it streams in without blocking.
  const narrativeCtx = {
    awayName: game.awayTeamName,
    homeName: game.homeTeamName,
    awayAbbrev: game.awayTeamAbbreviation,
    homeAbbrev: game.homeTeamAbbreviation,
    awayTeamId: game.awayTeamId,
    homeTeamId: game.homeTeamId,
    awayWins: awayRecord.wins,
    awayLosses: awayRecord.losses,
    homeWins: homeRecord.wins,
    homeLosses: homeRecord.losses,
    awayNetRank,
    homeNetRank,
    awayOffRank,
    homeOffRank,
    awayPitRank,
    homePitRank,
    awayStarter,
    homeStarter,
    pitcherRanks: leagueRanks.pitchers,
    batterRanks: leagueRanks.batters,
    homeRecentResults,
    awayRecentResults,
    homeBullpen: homeSplit.bullpen.slice(0, 2),
    awayBullpen: awaySplit.bullpen.slice(0, 2),
    homeHittingSplits,
    awayHittingSplits,
    homeLineupOrdered: homeLineup.players,
    awayLineupOrdered: awayLineup.players,
  }

  // Current-state strength: season AdjRM/G blended with recent-form run margin,
  // minus the established production currently sitting on each team's IL
  const homeInjuryDelta = calculateInjuryDelta(homeInjured, homeMetrics.gamesPlayed)
  const awayInjuryDelta = calculateInjuryDelta(awayInjured, awayMetrics.gamesPlayed)
  const homeCurrentMargin = blendRunMargin(
    homeMetrics.adjRunMarginPerGame,
    calculateRecentRunMargin(homeRecentResults, game.homeTeamId)?.margin ?? null,
  ) + homeInjuryDelta
  const awayCurrentMargin = blendRunMargin(
    awayMetrics.adjRunMarginPerGame,
    calculateRecentRunMargin(awayRecentResults, game.awayTeamId)?.margin ?? null,
  ) + awayInjuryDelta
  const projRdPerGame = (homeCurrentMargin + HOME_FIELD_ADVANTAGE_RUNS_PER_GAME) - awayCurrentMargin
  // Display only — same logistic the games page uses (app/games/page.tsx)
  const favoredAbbrev = projRdPerGame >= 0 ? game.homeTeamAbbreviation : game.awayTeamAbbreviation
  const favoredWinPct = 1 / (1 + Math.exp(-WIN_PROB_LOGISTIC_K * Math.abs(projRdPerGame)))

  // Score line for live/final verdicts, leader first
  const homeRuns = linescore?.homeTotal.runs ?? game.homeScore ?? 0
  const awayRuns = linescore?.awayTotal.runs ?? game.awayScore ?? 0
  const scoreLine = homeRuns >= awayRuns
    ? `${game.homeTeamAbbreviation} ${homeRuns}, ${game.awayTeamAbbreviation} ${awayRuns}`
    : `${game.awayTeamAbbreviation} ${awayRuns}, ${game.homeTeamAbbreviation} ${homeRuns}`

  const awayStreak = computeStreak(awayRecentResults, game.awayTeamId)
  const homeStreak = computeStreak(homeRecentResults, game.homeTeamId)

  const injuryNotes = [
    injuryNote(game.awayTeamAbbreviation, awayInjured, awayInjuryDelta),
    injuryNote(game.homeTeamAbbreviation, homeInjured, homeInjuryDelta),
  ].filter((n): n is string => n !== null)

  // Shared per-team data for the content-grouped sections (away first, home second)
  const teamBlocks = [
    { name: game.awayTeamName, abbrev: game.awayTeamAbbreviation, batters: awayBatters, split: awaySplit, lineup: awayLineup, starter: awayStarter },
    { name: game.homeTeamName, abbrev: game.homeTeamAbbreviation, batters: homeBatters, split: homeSplit, lineup: homeLineup, starter: homeStarter },
  ]

  const watchProps: Omit<ComponentProps<typeof WhatToWatch>, 'narrative'> = {
    homeTeamId: game.homeTeamId,
    awayTeamId: game.awayTeamId,
    homeName: game.homeTeamName,
    awayName: game.awayTeamName,
    homeAbbrev: game.homeTeamAbbreviation,
    awayAbbrev: game.awayTeamAbbreviation,
    homeNetRank,
    awayNetRank,
    homeOffRank,
    awayOffRank,
    homePitRank,
    awayPitRank,
    homeStarter,
    awayStarter,
    pitcherRanks: leagueRanks.pitchers,
    homeBatters,
    awayBatters,
    batterRanks: leagueRanks.batters,
    homeRecentResults,
    awayRecentResults,
    upcomingGame: isFutureGame,
  }

  return (
    <div>
      {/* Matchup hero: ranked heading, records + streaks, then the verdict strip */}
      <div className="page-heading-row">
        <h2 className="page-heading">
          <span className="matchup-rank">#{awayNetRank}</span>
          <Link href={`/teams/${game.awayTeamAbbreviation}`} className="table-link">
            {game.awayTeamName}
          </Link>
          <span className="matchup-at">@</span>
          <span className="matchup-rank">#{homeNetRank}</span>
          <Link href={`/teams/${game.homeTeamAbbreviation}`} className="table-link">
            {game.homeTeamName}
          </Link>
        </h2>
        <span className="page-heading-hint" style={{ whiteSpace: 'nowrap', alignSelf: 'center' }}>
          {formatGameDate(game.gameDate)} · {game.status === 'Final' ? 'Final' : game.status === 'Live' ? 'Live' : game.gameTime}
        </span>
      </div>
      <div className="team-meta">
        {[
          { abbrev: game.awayTeamAbbreviation, record: awayRecord, streak: awayStreak },
          { abbrev: game.homeTeamAbbreviation, record: homeRecord, streak: homeStreak },
        ].map(({ abbrev, record, streak }) => (
          <span key={abbrev}>
            <span className="matchup-meta-team">{abbrev}</span>
            {' '}{record.wins}-{record.losses}
            {streak && (
              <>
                {' · '}
                <span className={streak.type === 'W' ? 'matchup-streak-w' : 'matchup-streak-l'}>
                  {streak.type}{streak.n}
                </span>
              </>
            )}
          </span>
        ))}
      </div>
      <div className="matchup-verdict">
        {game.status === 'Final' ? (
          <>
            <span className="matchup-verdict-strong">Final</span>
            {' — '}{scoreLine}
          </>
        ) : game.status === 'Live' ? (
          <>
            <span className="matchup-verdict-strong">Live</span>
            {' — '}{linescore?.inningState ?? ''} {linescore?.currentInning ?? ''}
            {' · '}{scoreLine}
          </>
        ) : (
          <>
            <span className="matchup-verdict-strong">{favoredAbbrev} favored</span>
            {' · '}
            <span className="matchup-verdict-prob">{Math.round(favoredWinPct * 100)}%</span>
            {' · '}
            <span className="matchup-verdict-detail">+{Math.abs(projRdPerGame).toFixed(2)} R/G edge</span>
          </>
        )}
      </div>

      {linescore && <LinescoreTable linescore={linescore} awayAbbrev={game.awayTeamAbbreviation} homeAbbrev={game.homeTeamAbbreviation} />}

      {/* Head-to-head table with rank badges and form */}
      <TableScroll>
      <table className="data-table" style={{ marginBottom: '12px' }}>
        <thead>
          <tr>
            <th className="col-sticky th-left"></th>
            <th title="Park-adjusted run margin per game">AdjRM/G</th>
            <th title="Offense rating: park-adjusted runs scored per game">Off</th>
            <th title="Pitching rating: park-adjusted runs allowed per game (lower is better)">Pit</th>
            <th>W-L</th>
            <th>Form</th>
            <th>Proj Adv</th>
          </tr>
        </thead>
        <tbody>
          {[
            { m: awayMetrics, abbrev: game.awayTeamAbbreviation, proj: -projRdPerGame, netRank: awayNetRank, offRank: awayOffRank, pitRank: awayPitRank, recent: awayRecentResults, teamId: game.awayTeamId },
            { m: homeMetrics, abbrev: game.homeTeamAbbreviation, proj: projRdPerGame, netRank: homeNetRank, offRank: homeOffRank, pitRank: homePitRank, recent: homeRecentResults, teamId: game.homeTeamId },
          ].map(({ m, abbrev, proj, netRank, offRank, pitRank, recent, teamId }, i) => (
            <tr key={m.teamId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
              <td className="col-sticky td-left" style={{ fontWeight: 700 }}>
                <Link href={`/teams/${abbrev}`} className="table-link">
                  {m.teamName}
                </Link>
                {i === 1 && <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', marginLeft: '4px' }}>(home)</span>}
              </td>
              <td className={m.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'} style={{ whiteSpace: 'nowrap' }}>
                {(m.adjRunMarginPerGame >= 0 ? '+' : '')}{m.adjRunMarginPerGame.toFixed(2)}
                <span className="rank-inline">#{netRank}</span>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {m.adjRunsScoredPerGame.toFixed(2)}
                <span className="rank-inline">#{offRank}</span>
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {m.adjRunsAllowedPerGame.toFixed(2)}
                <span className="rank-inline">#{pitRank}</span>
              </td>
              <td>{m.wins}-{m.losses}</td>
              <td><FormCell results={recent} teamId={teamId} /></td>
              <td className={proj >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>
                {(proj >= 0 ? '+' : '')}{proj.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </TableScroll>

      {injuryNotes.length > 0 && (
        <p style={{ fontSize: '10px', fontStyle: 'italic', color: 'var(--color-text-muted)', margin: '-6px 0 12px' }}>
          Proj Adv reflects current IL: {injuryNotes.join(' · ')}
        </p>
      )}

      <div className="section-group">Probable Starters</div>
      {!homeStarter && !awayStarter ? (
        <p style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>No probable pitchers announced yet.</p>
      ) : (
        <TableScroll>
        <table className="data-table">
          <thead>
            <tr>
              <th className="col-sticky th-left">Pitcher</th>
              <th>Team</th>
              <th title="Throwing hand">T</th>
              <th>WAR</th>
              <th>FIP</th>
              <th>IP</th>
              <th>K/9</th>
              <th>BB/9</th>
              <th>ERA</th>
            </tr>
          </thead>
          <tbody>
            {[
              { starter: awayStarter, abbrev: game.awayTeamAbbreviation },
              { starter: homeStarter, abbrev: game.homeTeamAbbreviation },
            ].map(({ starter: s, abbrev }, i) => {
              const eraRank = s ? leagueRanks.pitchers[s.pitcherId]?.era : undefined
              const k9Rank = s ? leagueRanks.pitchers[s.pitcherId]?.k9 : undefined
              return (
                <tr key={abbrev} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
                  <td className="col-sticky td-left td-primary">{s ? s.pitcherName : <span style={{ color: 'var(--color-text-muted)' }}>TBD</span>}</td>
                  <td>{abbrev}</td>
                  <td className="td-muted">{s?.pitchHand ?? '—'}</td>
                  <td className={s && s.war >= 1 ? 'td-metric-pos' : s && s.war < 0.3 ? 'td-metric-neg' : ''}>
                    {s ? s.war.toFixed(1) : '—'}
                  </td>
                  <td>{s ? s.fip.toFixed(2) : '—'}</td>
                  <td>{s ? formatIP(s.inningsPitched) : '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {s ? s.strikeoutsPer9.toFixed(1) : '—'}
                    {k9Rank && <span className="rank-inline" style={k9Rank <= 10 ? { color: 'var(--color-metric-pos)' } : undefined}>#{k9Rank}</span>}
                  </td>
                  <td>{s ? s.walksPer9.toFixed(1) : '—'}</td>
                  <td className="td-muted" style={{ whiteSpace: 'nowrap' }}>
                    {s?.era !== undefined ? s.era.toFixed(2) : '—'}
                    {eraRank && <span className="rank-inline" style={eraRank <= 10 ? { color: 'var(--color-metric-pos)' } : undefined}>#{eraRank}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </TableScroll>
      )}

      <div style={{ marginTop: '20px' }}>
        {/* The Groq call streams in behind Suspense; the fallback shows the
            rule-based bullets instantly so the page never waits on the LLM. */}
        <Suspense fallback={<WhatToWatch {...watchProps} narrative={null} />}>
          <WhatToWatchSection
            gameId={gameId}
            gameDate={game.gameDate}
            isFutureGame={isFutureGame}
            ctx={narrativeCtx}
            watch={watchProps}
          />
        </Suspense>
      </div>

      {/* Players to Know — the watchable players on each side */}
      <div className="section-group">Players to Know</div>
      {teamBlocks.map(({ name, abbrev, batters, split, starter }) => (
        <div key={abbrev}>
          <div className="section-label">{name}</div>
          <KeyPlayers
            batters={batters}
            rotation={split.rotation}
            bullpen={split.bullpen}
            batterRanks={leagueRanks.batters}
            pitcherRanks={leagueRanks.pitchers}
            starter={starter ?? undefined}
          />
        </div>
      ))}

      {/* Lineups — both batting orders adjacent for comparison */}
      <div className="section-group">Lineups</div>
      {teamBlocks.map(({ name, abbrev, lineup }) => (
        <div key={abbrev}>
          <div className="section-label">
            {name} · {lineup.posted ? 'Posted' : 'Likely — top 9 by PA'}
          </div>
          <BatterTable batters={lineup.players} variant="lineup" leagueRanks={leagueRanks.batters} />
        </div>
      ))}

      {/* Bullpens — late-game arms, both teams adjacent */}
      {teamBlocks.some(t => t.split.bullpen.length > 0) && (
        <>
          <div className="section-group">Bullpens</div>
          {teamBlocks.filter(t => t.split.bullpen.length > 0).map(({ name, abbrev, split }) => (
            <div key={abbrev}>
              <div className="section-label">{name}</div>
              <TableScroll>
              <table className="data-table">
                <thead>
                  <tr>
                    <th className="col-sticky th-left">Pitcher</th>
                    <th>L/R</th>
                    <th>G</th>
                    <th>IP</th>
                    <th>ERA</th>
                    <th>FIP</th>
                    <th>K/9</th>
                    <th>WAR</th>
                  </tr>
                </thead>
                <tbody>
                  {split.bullpen.map((p, i) => {
                    const eraRank = leagueRanks.pitchers[p.pitcherId]?.era
                    return (
                      <tr key={p.pitcherId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
                        <td className="col-sticky td-left td-primary">{p.pitcherName}</td>
                        <td className="td-muted">{p.pitchHand ?? '—'}</td>
                        <td>{p.gamesPlayed ?? '—'}</td>
                        <td>{formatIP(p.inningsPitched)}</td>
                        <td className="td-muted" style={{ whiteSpace: 'nowrap' }}>
                          {p.era !== undefined ? p.era.toFixed(2) : '—'}
                          {eraRank && <span className="rank-inline" style={eraRank <= 10 ? { color: 'var(--color-metric-pos)' } : undefined}>#{eraRank}</span>}
                        </td>
                        <td>{p.fip.toFixed(2)}</td>
                        <td>{p.strikeoutsPer9.toFixed(1)}</td>
                        <td className={p.war >= 0.3 ? 'td-metric-pos' : p.war < 0.0 ? 'td-metric-neg' : ''}>
                          {p.war.toFixed(1)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              </TableScroll>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
