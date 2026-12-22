import { displayAbbrev } from '@/lib/teamConstants'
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
import { mlbRanks } from '@/lib/mlb-rankings'
import { HOME_FIELD_ADVANTAGE_RUNS_PER_GAME, WIN_PROB_LOGISTIC_K } from '@/lib/constants'
import BatterTable from '@/components/BatterTable'
import TeamNameLink from '@/components/TeamNameLink'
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
  return { title: `${displayAbbrev(game.awayTeamAbbreviation)} vs ${displayAbbrev(game.homeTeamAbbreviation)}` }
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

function FormCell({ results, streak, teamId }: { results: ScheduleGame[]; streak: ReturnType<typeof computeStreak>; teamId: number }) {
  const last5 = results.slice(0, 5)
  if (last5.length === 0) return <>—</>
  const isWin = (g: ScheduleGame) =>
    g.homeTeamId === teamId
      ? (g.homeScore ?? 0) > (g.awayScore ?? 0)
      : (g.awayScore ?? 0) > (g.homeScore ?? 0)
  const wins = last5.filter(isWin).length
  return <>{wins}–{last5.length - wins} {streak && <span className={streak.type === 'W' ? 'form-up' : 'form-down'}>{streak.type}{streak.n}</span>}</>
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

  return <TableScroll className="mlb-linescore">
    <table className="data-table nfl-table mlb-table">
      <caption className="sr-only">Line score</caption>
      <thead><tr>
        <th scope="col" className="th-left">Team</th>
        {innings.map(inn => <th key={inn.num} scope="col">{inn.num}</th>)}
        <th scope="col" className="th-divide">R</th><th scope="col">H</th><th scope="col">E</th>
      </tr></thead>
      <tbody>{[
        { label: awayAbbrev, side: 'away' as const, total: linescore.awayTotal },
        { label: homeAbbrev, side: 'home' as const, total: linescore.homeTotal },
      ].map(({ label, side, total }, i) => <tr key={label} className={i % 2 ? 'row-odd' : undefined}>
        <th scope="row">{label}</th>
        {innings.map(inn => <td key={inn.num}>{inn[side].runs ?? '–'}</td>)}
        <td className="td-divide mlb-total">{total.runs}</td><td>{total.hits}</td><td>{total.errors}</td>
      </tr>)}</tbody>
    </table>
  </TableScroll>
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
      <header className="nfl-hero">
        <h1>{game.awayTeamName} @ {game.homeTeamName}</h1>
        <span className="nfl-bar-tag">{formatGameDate(game.gameDate)} · {game.detailedState}</span>
      </header>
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
  const homeAbbrev = displayAbbrev(game.homeTeamAbbreviation)
  const awayAbbrev = displayAbbrev(game.awayTeamAbbreviation)
  const netRanks = mlbRanks(allMetricsList, 'adjRunMarginPerGame')
  const offRanks = mlbRanks(allMetricsList, 'adjRunsScoredPerGame')
  const pitRanks = mlbRanks(allMetricsList, 'adjRunsAllowedPerGame')
  const homeNetRank = netRanks.get(game.homeTeamId)!
  const homeOffRank = offRanks.get(game.homeTeamId)!
  const homePitRank = pitRanks.get(game.homeTeamId)!
  const awayNetRank = netRanks.get(game.awayTeamId)!
  const awayOffRank = offRanks.get(game.awayTeamId)!
  const awayPitRank = pitRanks.get(game.awayTeamId)!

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
    awayAbbrev,
    homeAbbrev,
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
  const favoredAbbrev = projRdPerGame >= 0 ? homeAbbrev : awayAbbrev
  const favoredWinPct = 1 / (1 + Math.exp(-WIN_PROB_LOGISTIC_K * Math.abs(projRdPerGame)))

  // Score line for live/final verdicts, leader first
  const homeRuns = linescore?.homeTotal.runs ?? game.homeScore ?? 0
  const awayRuns = linescore?.awayTotal.runs ?? game.awayScore ?? 0
  const scoreLine = homeRuns >= awayRuns
    ? `${homeAbbrev} ${homeRuns}, ${awayAbbrev} ${awayRuns}`
    : `${awayAbbrev} ${awayRuns}, ${homeAbbrev} ${homeRuns}`

  const awayStreak = computeStreak(awayRecentResults, game.awayTeamId)
  const homeStreak = computeStreak(homeRecentResults, game.homeTeamId)

  const injuryNotes = [
    injuryNote(awayAbbrev, awayInjured, awayInjuryDelta),
    injuryNote(homeAbbrev, homeInjured, homeInjuryDelta),
  ].filter((n): n is string => n !== null)

  // Shared per-team data for the content-grouped sections (away first, home second)
  const teamBlocks = [
    { name: game.awayTeamName, abbrev: awayAbbrev, batters: awayBatters, split: awaySplit, lineup: awayLineup, starter: awayStarter },
    { name: game.homeTeamName, abbrev: homeAbbrev, batters: homeBatters, split: homeSplit, lineup: homeLineup, starter: homeStarter },
  ]

  const watchProps: Omit<ComponentProps<typeof WhatToWatch>, 'narrative'> = {
    homeTeamId: game.homeTeamId,
    awayTeamId: game.awayTeamId,
    homeName: game.homeTeamName,
    awayName: game.awayTeamName,
    homeAbbrev,
    awayAbbrev,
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

  const rankSuffix = (rank: number | undefined) => <span className="metric-rank" aria-label={rank ? `League rank ${rank}` : undefined}>{rank}</span>
  const pitcherRank = (pitcher: StarterStats | null, key: 'era' | 'k9') => rankSuffix(pitcher ? leagueRanks.pitchers[pitcher.pitcherId]?.[key] : undefined)

  return <div className="nfl-page mlb-player-page">
    <header className="nfl-hero">
      <h1><Link href={`/teams/${awayAbbrev}`} className="nfl-identity-link">{game.awayTeamName}</Link> @ <Link href={`/teams/${homeAbbrev}`} className="nfl-identity-link">{game.homeTeamName}</Link></h1>
      <span className="nfl-bar-tag">{formatGameDate(game.gameDate)} · {game.status === 'Final' ? 'Final' : game.status === 'Live' ? 'Live' : game.gameTime}</span>
    </header>
    <p className="mlb-note">
      {game.status === 'Final' ? <><strong>Final:</strong> {scoreLine}</>
        : game.status === 'Live' ? <><strong className="mlb-live">Live:</strong> {scoreLine}{linescore?.currentInning ? ` · ${linescore.inningState ?? ''} ${linescore.currentInning}` : ''}</>
        : <><strong>{favoredAbbrev} {Math.round(favoredWinPct * 100)}%</strong> to win · +{Math.abs(projRdPerGame).toFixed(2)} runs per game</>}
    </p>

    {linescore && <LinescoreTable linescore={linescore} awayAbbrev={awayAbbrev} homeAbbrev={homeAbbrev} />}

    <section aria-labelledby="matchup-ratings">
      <h2 className="section-label" id="matchup-ratings">Ratings</h2>
      <table className="data-table nfl-table mlb-table">
        <thead><tr>
          <th scope="col" className="th-left">Team</th>
          <th scope="col">W-L</th>
          <th scope="col" title="Park-adjusted runs scored minus runs allowed per game, with league rank"><span className="label-full">AdjRM/G</span><span className="label-short" aria-hidden="true">AdjRM</span></th>
          <th scope="col" title="Park-adjusted runs scored per game, with league rank">Off</th>
          <th scope="col" title="Park-adjusted runs allowed per game, with league rank; lower is better">Pit</th>
          <th scope="col" title="Last five games and current streak">Form</th>
          <th scope="col" className="mlb-wide" title="Projected run edge from current strength and home field">Proj Adv</th>
        </tr></thead>
        <tbody>{[
          { m: awayMetrics, abbrev: awayAbbrev, proj: -projRdPerGame, netRank: awayNetRank, offRank: awayOffRank, pitRank: awayPitRank, recent: awayRecentResults, streak: awayStreak },
          { m: homeMetrics, abbrev: homeAbbrev, proj: projRdPerGame, netRank: homeNetRank, offRank: homeOffRank, pitRank: homePitRank, recent: homeRecentResults, streak: homeStreak },
        ].map(({ m, abbrev, proj, netRank, offRank, pitRank, recent, streak }, i) => <tr key={m.teamId} className={i % 2 ? 'row-odd' : undefined}>
          <th scope="row"><TeamNameLink abbreviation={abbrev} nickname={m.teamName} /></th>
          <td>{m.wins}–{m.losses}</td>
          <td className={m.adjRunMarginPerGame >= 0 ? 'td-metric-pos' : 'td-metric-neg'}>{m.adjRunMarginPerGame >= 0 ? '+' : ''}{m.adjRunMarginPerGame.toFixed(2)}{rankSuffix(netRank)}</td>
          <td>{m.adjRunsScoredPerGame.toFixed(2)}{rankSuffix(offRank)}</td>
          <td>{m.adjRunsAllowedPerGame.toFixed(2)}{rankSuffix(pitRank)}</td>
          <td><FormCell results={recent} streak={streak} teamId={m.teamId} /></td>
          <td className="mlb-wide">{proj >= 0 ? '+' : ''}{proj.toFixed(2)}</td>
        </tr>)}</tbody>
      </table>
      {injuryNotes.length > 0 && <p className="mlb-note">Proj Adv includes injuries: {injuryNotes.join(' · ')}</p>}
    </section>

    <section aria-labelledby="matchup-starters">
      <h2 className="section-label" id="matchup-starters">Probable starters</h2>
      {!homeStarter && !awayStarter ? <p className="mlb-note">No probable pitchers announced yet.</p>
        : <table className="data-table nfl-table mlb-table mlb-rank3">
          <thead><tr>
            <th scope="col" className="th-left">Pitcher</th>
            <th scope="col" className="th-left">Tm</th>
            <th scope="col" className="th-left mlb-wide" title="Throws">T</th>
            <th scope="col">WAR</th>
            <th scope="col">FIP</th>
            <th scope="col">IP</th>
            <th scope="col">K/9</th>
            <th scope="col" className="mlb-wide">BB/9</th>
            <th scope="col">ERA</th>
          </tr></thead>
          <tbody>{[
            { s: awayStarter, abbrev: awayAbbrev },
            { s: homeStarter, abbrev: homeAbbrev },
          ].map(({ s, abbrev }, i) => <tr key={abbrev} className={i % 2 ? 'row-odd' : undefined}>
            <th scope="row">{s ? s.pitcherName : 'TBD'}</th>
            <td className="td-left">{abbrev}</td>
            <td className="td-left mlb-wide">{s?.pitchHand ?? '—'}</td>
            <td className={s && s.war >= 1 ? 'td-metric-pos' : s && s.war < 0.3 ? 'td-metric-neg' : ''}>{s ? s.war.toFixed(1) : '—'}</td>
            <td>{s ? s.fip.toFixed(2) : '—'}</td>
            <td>{s ? formatIP(s.inningsPitched) : '—'}</td>
            <td>{s ? s.strikeoutsPer9.toFixed(1) : '—'}{pitcherRank(s, 'k9')}</td>
            <td className="mlb-wide">{s ? s.walksPer9.toFixed(1) : '—'}</td>
            <td>{s?.era !== undefined ? s.era.toFixed(2) : '—'}{pitcherRank(s, 'era')}</td>
          </tr>)}</tbody>
        </table>}
    </section>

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

    {teamBlocks.map(({ name, abbrev, batters, split, starter }) => <section key={abbrev} aria-labelledby={`players-${abbrev}`}>
      <h2 className="section-label" id={`players-${abbrev}`}>{name} key players</h2>
      <KeyPlayers batters={batters} rotation={split.rotation} bullpen={split.bullpen}
        batterRanks={leagueRanks.batters} pitcherRanks={leagueRanks.pitchers} starter={starter ?? undefined} />
    </section>)}

    <div className="nfl-conferences">
      {teamBlocks.map(({ name, abbrev, lineup }) => <section key={abbrev} aria-labelledby={`lineup-${abbrev}`}>
        <h2 className="section-label" id={`lineup-${abbrev}`}>{name} lineup · {lineup.posted ? 'posted' : 'likely, top 9 by PA'}</h2>
        <BatterTable batters={lineup.players} variant="lineup" leagueRanks={leagueRanks.batters} />
      </section>)}
    </div>

    <div className="nfl-conferences">
      {teamBlocks.filter(t => t.split.bullpen.length > 0).map(({ name, abbrev, split }) => <section key={abbrev} aria-labelledby={`bullpen-${abbrev}`}>
        <h2 className="section-label" id={`bullpen-${abbrev}`}>{name} bullpen</h2>
        <table className="data-table nfl-table mlb-table mlb-rank3">
          <thead><tr>
            <th scope="col" className="th-left">Pitcher</th>
            <th scope="col" className="th-left" title="Throws">T</th>
            <th scope="col">G</th>
            <th scope="col">IP</th>
            <th scope="col">ERA</th>
            <th scope="col">FIP</th>
            <th scope="col">K/9</th>
            <th scope="col">WAR</th>
          </tr></thead>
          <tbody>{split.bullpen.map((p, i) => <tr key={p.pitcherId} className={i % 2 ? 'row-odd' : undefined}>
            <th scope="row">{p.pitcherName}</th>
            <td className="td-left">{p.pitchHand ?? '—'}</td>
            <td>{p.gamesPlayed ?? '—'}</td>
            <td>{formatIP(p.inningsPitched)}</td>
            <td>{p.era !== undefined ? p.era.toFixed(2) : '—'}{pitcherRank(p, 'era')}</td>
            <td>{p.fip.toFixed(2)}</td>
            <td>{p.strikeoutsPer9.toFixed(1)}</td>
            <td className={p.war >= 0.3 ? 'td-metric-pos' : p.war < 0 ? 'td-metric-neg' : ''}>{p.war.toFixed(1)}</td>
          </tr>)}</tbody>
        </table>
      </section>)}
    </div>
    <p className="nfl-method">Lineup colors: green is the top 25% and red the bottom 25% of batters with 100+ PA; WAR uses fixed cutoffs. Small numbers are league ranks · AdjRM/G: <Link href="/mlb">method</Link></p>
  </div>
}
