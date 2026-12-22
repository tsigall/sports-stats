import type { CSSProperties } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandingsWithDivisions,
  fetchTeamSchedule,
  fetchTeamPitchers,
  fetchTeamBatters,
  fetchRecentResults,
  fetchRecentTeamLineups,
  fetchLeaguePlayerRanks,
  TEAM_IDS,
} from '@/lib/mlb-api'
import { buildTeamMetrics } from '@/lib/metrics'
import { mlbRanks } from '@/lib/mlb-rankings'
import { TEAM_COLORS, TEAM_SECONDARY_COLORS, displayAbbrev } from '@/lib/teamConstants'
import TeamNameLink from '@/components/TeamNameLink'
import StarterTable from '@/components/StarterTable'
import BatterTable from '@/components/BatterTable'
import KeyPlayers from '@/components/KeyPlayers'
import LineupGrid from '@/components/LineupGrid'
import type { TeamMetrics } from '@/lib/types'
import '../../nfl/teams/[team]/nfl-team.css'

interface Props {
  params: Promise<{ team: string }>
}

// An empty list enables ISR: each team page renders on its first visit, then the CDN
// serves it until its fetches revalidate. Without this, every view re-read ~160 boxscores.
export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: Props) {
  const { team } = await params
  return { title: `${team.toUpperCase()} Team Stats` }
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatGameDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const d = new Date(year, month - 1, day)
  return `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${day}`
}

// Shorten a full MLB team name ("San Francisco Giants") to its nickname ("Giants").
// Only three nicknames are two words; everything else is the final word.
function teamNickname(fullName: string): string {
  for (const nick of ['Red Sox', 'White Sox', 'Blue Jays']) {
    if (fullName.endsWith(nick)) return nick
  }
  const parts = fullName.split(' ')
  return parts[parts.length - 1] || fullName
}

function StatBox({ label, title, value, sub }: { label: string; title: string; value: string; sub: string }) {
  return <div className="stat-box">
    <div className="stat-box-label" title={title}>{label}</div>
    <div className="stat-box-value">{value}</div>
    <div className="stat-box-sub">{sub}</div>
  </div>
}

function teamIdentityLine(offRank: number, pitRank: number): string {
  const offGood = offRank <= 10
  const offBad = offRank >= 21
  const pitGood = pitRank <= 10
  const pitBad = pitRank >= 21
  if (offGood && pitGood) return `Complete team — top-10 offense (#${offRank}) and pitching (#${pitRank}).`
  if (offGood && pitBad) return `Offense-first club — #${offRank} offense, #${pitRank} pitching.`
  if (pitGood && offBad) return `Pitching-first club — #${pitRank} staff, #${offRank} offense.`
  if (offBad && pitBad) return `Rebuilding — #${offRank} offense, #${pitRank} pitching.`
  if (offGood) return `Strong lineup (#${offRank} offense), middling pitching (#${pitRank}).`
  if (pitGood) return `Strong staff (#${pitRank} pitching), middling offense (#${offRank}).`
  return `#${offRank} offense · #${pitRank} pitching`
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th']

export default async function TeamPage({ params }: Props) {
  const { team: abbrev } = await params
  const teamAbbrev = abbrev.toUpperCase()
  const teamId = TEAM_IDS[teamAbbrev]
  if (!teamId) notFound()

  const [allBatting, allPitching, standings, schedule, pitchers, batters, recentGames, leagueRanks, recentLineups] = await Promise.all([
    fetchAllTeamBattingStats(),
    fetchAllTeamPitchingStats(),
    fetchStandingsWithDivisions(),
    fetchTeamSchedule(teamId),
    fetchTeamPitchers(teamId),
    fetchTeamBatters(teamId, teamAbbrev),
    fetchRecentResults(teamId, 15),
    fetchLeaguePlayerRanks(),
    fetchRecentTeamLineups(teamId, 200),
  ])

  const rotation = pitchers.filter(p => (p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3)
  const allBullpen = pitchers.filter(
    p => !((p.gamesStarted ?? 0) >= 2 && p.inningsPitched >= 3) && (p.gamesPlayed ?? 0) >= 1
  )
  const sortedBullpen = [...allBullpen].sort((a, b) => b.war - a.war)
  const keyRelievers = sortedBullpen.filter(p => (p.gamesPlayed ?? 0) >= 5).slice(0, 4)

  const sortedBatters = [...batters].sort(
    (a, b) => b.plateAppearances - a.plateAppearances || b.gamesPlayed - a.gamesPlayed
  )
  const regulars = sortedBatters.slice(0, 9)
  const bench = sortedBatters.slice(9)

  const batting = allBatting.find(b => b.teamId === teamId)
  const pitching = allPitching.find(p => p.teamId === teamId)
  if (!batting || !pitching) notFound()

  const record = standings[teamId] ?? { wins: 0, losses: 0, divisionName: '', gamesBack: '-', divisionWins: 0, divisionLosses: 0 }
  const metrics = buildTeamMetrics(batting, pitching, record.wins, record.losses, pitching.earnedRunAverage)

  const allMetrics: TeamMetrics[] = []
  for (const b of allBatting) {
    const p = allPitching.find(x => x.teamId === b.teamId)
    if (!p) continue
    const r = standings[b.teamId] ?? { wins: 0, losses: 0 }
    allMetrics.push(buildTeamMetrics(b, p, r.wins, r.losses, p.earnedRunAverage))
  }
  const ranks = mlbRanks(allMetrics, 'adjRunMarginPerGame')
  const rank = ranks.get(teamId)!
  const offRank = mlbRanks(allMetrics, 'adjRunsScoredPerGame').get(teamId)!
  const pitRank = mlbRanks(allMetrics, 'adjRunsAllowedPerGame').get(teamId)!

  // Division rank: sort other teams in same division by win pct
  let divisionRankStr = ''
  if (record.divisionName) {
    const divTeams = Object.entries(standings)
      .filter(([, s]) => s.divisionName === record.divisionName)
      .map(([id, s]) => ({
        teamId: Number(id),
        pct: (s.wins + s.losses) > 0 ? s.wins / (s.wins + s.losses) : 0,
      }))
      .sort((a, b) => b.pct - a.pct)
    const divPos = divTeams.findIndex(t => t.teamId === teamId)
    if (divPos >= 0) {
      const ord = ORDINALS[divPos] ?? `${divPos + 1}th`
      const gb = record.gamesBack
      const isLeader = gb === '-' || gb === '—' || gb === '0' || gb === '0.0'
      divisionRankStr = isLeader
        ? `${record.divisionName} leaders`
        : `${record.divisionName} · ${ord} · ${gb} GB`
    }
  }

  const liveGame = schedule.find(g => g.status === 'Live')
  const upcomingGames = schedule.filter(g => g.status === 'Preview').slice(0, 15)
  const nextGame = liveGame ?? upcomingGames[0]

  // Streak + L10
  let streakStr = ''
  const lastTen = { w: 0, l: 0 }
  if (recentGames.length > 0) {
    const outcome = (g: typeof recentGames[0]) =>
      (g.homeTeamId === teamId ? g.homeScore > g.awayScore : g.awayScore > g.homeScore)
        ? 'W' : 'L'
    const first = outcome(recentGames[0])
    let count = 0
    for (const g of recentGames) {
      if (outcome(g) === first) count++
      else break
    }
    streakStr = `${first}${count}`
    const ten = recentGames.slice(0, 10)
    for (const g of ten) {
      if (outcome(g) === 'W') lastTen.w++
      else lastTen.l++
    }
  }

  const style = { '--team-primary': TEAM_COLORS[teamAbbrev], '--team-secondary': TEAM_SECONDARY_COLORS[teamAbbrev] } as CSSProperties
  const signed = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(2)}`
  const ofLeague = (value: number) => `${value}${ordinal(value)} of ${allMetrics.length}`
  const summary = [
    `${record.wins}–${record.losses}`,
    streakStr,
    lastTen.w + lastTen.l > 0 && `${lastTen.w}–${lastTen.l} L${lastTen.w + lastTen.l}`,
  ].filter(Boolean).join(' · ')
  const opponent = (game: (typeof schedule)[number]) => {
    const home = game.homeTeamId === teamId
    return <th scope="row">
      <span className="mlb-venue">{home ? 'vs' : '@'}</span>
      <TeamNameLink abbreviation={displayAbbrev(home ? game.awayTeamAbbreviation : game.homeTeamAbbreviation)}
        nickname={teamNickname(home ? game.awayTeamName : game.homeTeamName)}
        rank={ranks.get(home ? game.awayTeamId : game.homeTeamId) ?? null} />
    </th>
  }

  return <div className="nfl-page mlb-player-page">
    <header className="nfl-hero nfl-team-hero" style={style}>
      {divisionRankStr && <p className="nfl-eyebrow">{divisionRankStr}</p>}
      <h1><span className="nfl-team-hero-mark" aria-hidden="true" />{metrics.teamName}</h1>
      <p className="nfl-team-summary">{summary}</p>
    </header>
    <p className="mlb-note">
      {teamIdentityLine(offRank, pitRank)}
      {nextGame && <> {nextGame === liveGame ? 'Live' : 'Next'}: <Link href={`/matchup/${nextGame.gameId}`}>
        {nextGame.homeTeamId === teamId ? 'vs' : '@'} {displayAbbrev(nextGame.homeTeamId === teamId ? nextGame.awayTeamAbbreviation : nextGame.homeTeamAbbreviation)}, {formatGameDate(nextGame.gameDate)}, {nextGame.gameTime}
      </Link></>}
    </p>

    <section aria-labelledby="mlb-ratings">
      <h2 className="section-label" id="mlb-ratings">2026 ratings</h2>
      <div className="stat-boxes nfl-team-stats mlb-team-stats">
        <StatBox label="AdjRM/G" title="Park-adjusted runs scored minus runs allowed per game" value={signed(metrics.adjRunMarginPerGame)} sub={ofLeague(rank)} />
        <StatBox label="Off" title="Park-adjusted runs scored per game" value={metrics.adjRunsScoredPerGame.toFixed(2)} sub={ofLeague(offRank)} />
        <StatBox label="Pit" title="Park-adjusted runs allowed per game; lower is better" value={metrics.adjRunsAllowedPerGame.toFixed(2)} sub={ofLeague(pitRank)} />
        <StatBox label="RD/G" title="Raw run differential per game, with no park adjustment" value={signed(metrics.actualRdPerGame)} sub="Unadjusted" />
      </div>
    </section>

    <section aria-labelledby="mlb-key-players">
      <h2 className="section-label" id="mlb-key-players">Key players</h2>
      <KeyPlayers batters={regulars} rotation={rotation} bullpen={keyRelievers} batterRanks={leagueRanks.batters} pitcherRanks={leagueRanks.pitchers} />
    </section>

    <section aria-labelledby="mlb-regulars">
      <h2 className="section-label" id="mlb-regulars">Regulars</h2>
      <BatterTable batters={regulars} variant="regulars" leagueRanks={leagueRanks.batters} />
    </section>
    {bench.length > 0 && <section aria-labelledby="mlb-bench">
      <h2 className="section-label" id="mlb-bench">Bench</h2>
      <BatterTable batters={bench} variant="bench" leagueRanks={leagueRanks.batters} />
    </section>}
    <section aria-labelledby="mlb-orders">
      <h2 className="section-label" id="mlb-orders">Common batting orders</h2>
      <LineupGrid lineups={recentLineups} batters={batters} leagueRanks={leagueRanks.batters} />
    </section>

    <div className="nfl-conferences">
      <section aria-labelledby="mlb-rotation">
        <h2 className="section-label" id="mlb-rotation">Starting rotation</h2>
        <StarterTable starters={rotation} leagueRanks={leagueRanks.pitchers} />
      </section>
      {sortedBullpen.length > 0 && <section aria-labelledby="mlb-bullpen">
        <h2 className="section-label" id="mlb-bullpen">Bullpen</h2>
        <StarterTable starters={sortedBullpen} leagueRanks={leagueRanks.pitchers} variant="bullpen" />
      </section>}
    </div>

    <div className="nfl-conferences">
      {recentGames.length > 0 && <section aria-labelledby="mlb-results">
        <h2 className="section-label" id="mlb-results">Last {recentGames.length} games</h2>
        <table className="data-table nfl-team-schedule mlb-table table-sticky">
          <caption className="sr-only">{metrics.teamName} recent results</caption>
          <thead><tr><th scope="col" className="th-left">Date</th><th scope="col" className="th-left">Opponent</th><th scope="col">Result</th></tr></thead>
          <tbody>{[...recentGames].reverse().map(game => {
            const home = game.homeTeamId === teamId
            const ours = home ? game.homeScore : game.awayScore, theirs = home ? game.awayScore : game.homeScore
            return <tr key={game.gameId} className={ours > theirs ? 'nfl-team-won' : 'nfl-team-lost'}>
              <td className="td-left">{formatGameDate(game.gameDate)}</td>
              {opponent(game)}
              <td className="nfl-team-result"><Link href={`/matchup/${game.gameId}`} prefetch={false}><strong>{ours > theirs ? 'W' : 'L'}</strong> {ours}–{theirs}</Link></td>
            </tr>
          })}</tbody>
        </table>
      </section>}
      {(liveGame || upcomingGames.length > 0) && <section aria-labelledby="mlb-upcoming">
        <h2 className="section-label" id="mlb-upcoming">Upcoming</h2>
        <table className="data-table nfl-team-schedule mlb-table table-sticky">
          <caption className="sr-only">{metrics.teamName} upcoming games</caption>
          <thead><tr><th scope="col" className="th-left">Date</th><th scope="col" className="th-left">Opponent</th><th scope="col">Time</th></tr></thead>
          <tbody>{(liveGame ? [liveGame, ...upcomingGames] : upcomingGames).map((game, i) => <tr key={game.gameId} className={i % 2 ? 'row-odd' : undefined}>
            <td className="td-left">{formatGameDate(game.gameDate)}</td>
            {opponent(game)}
            <td className="nfl-team-result"><Link href={`/matchup/${game.gameId}`} prefetch={false}>{game === liveGame ? <strong className="mlb-live">Live</strong> : game.gameTime}</Link></td>
          </tr>)}</tbody>
        </table>
      </section>}
    </div>
    <p className="nfl-method">Player colors: green is the top 25% and red the bottom 25% of batters with 100+ PA or pitchers with 20+ IP; WAR uses fixed cutoffs. Bold names are top 20 in the league. Small numbers are league ranks · AdjRM/G: <Link href="/mlb">method</Link></p>
  </div>
}

function ordinal(n: number): string {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return 'th'
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
}
