import TableScroll from '@/components/TableScroll'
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
import StarterTable from '@/components/StarterTable'
import BatterTable from '@/components/BatterTable'
import KeyPlayers from '@/components/KeyPlayers'
import LineupGrid from '@/components/LineupGrid'
import type { TeamMetrics } from '@/lib/types'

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

function StatBox({
  label,
  value,
  valueColor,
  sub,
  rank,
}: {
  label: string
  value: string
  valueColor?: string
  sub: string
  rank?: number
}) {
  return (
    <div className="stat-box">
      <div className="stat-box-label">{label}</div>
      <div className="stat-box-value" style={valueColor ? { color: valueColor } : undefined}>
        {value}
      </div>
      <div className="stat-box-sub">
        {sub}
        {rank !== undefined && (
          <span style={{ marginLeft: '6px', fontWeight: 600, color: 'var(--color-text-secondary)' }}>
            #{rank}/30
          </span>
        )}
      </div>
    </div>
  )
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
  const sortedByNet = [...allMetrics].sort((a, b) => b.adjRunMarginPerGame - a.adjRunMarginPerGame)
  const rank = sortedByNet.findIndex(m => m.teamId === teamId) + 1
  const offRank = [...allMetrics].sort((a, b) => b.adjRunsScoredPerGame - a.adjRunsScoredPerGame).findIndex(m => m.teamId === teamId) + 1
  const pitRank = [...allMetrics].sort((a, b) => a.adjRunsAllowedPerGame - b.adjRunsAllowedPerGame).findIndex(m => m.teamId === teamId) + 1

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
      (g.homeTeamId === teamId ? (g.homeScore ?? 0) >= (g.awayScore ?? 0) : (g.awayScore ?? 0) >= (g.homeScore ?? 0))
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


  return (
    <div>
      <div className="page-heading-row">
        <h2 className="page-heading">{metrics.teamName}</h2>
        {streakStr && (
          <span className={`streak-pill ${streakStr.startsWith('W') ? 'streak-pill-w' : 'streak-pill-l'}`}>
            {streakStr}
            {(lastTen.w + lastTen.l) > 0 && (
              <span style={{ color: 'var(--color-text-muted)', fontWeight: 500 }}>
                · {lastTen.w}-{lastTen.l} L{lastTen.w + lastTen.l}
              </span>
            )}
          </span>
        )}
      </div>

      <div className="team-meta">
        {divisionRankStr && <span className="team-meta-division">{divisionRankStr}</span>}
        <span>{record.wins}-{record.losses}</span>
        {nextGame && (
          <span className="team-meta-next">
            <span style={{ color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginRight: 4 }}>Next</span>
            {formatGameDate(nextGame.gameDate)} · {nextGame.gameTime} {nextGame.homeTeamId === teamId ? 'vs' : '@'}{' '}
            {nextGame.homeTeamId === teamId ? nextGame.awayTeamAbbreviation : nextGame.homeTeamAbbreviation}{' '}
            <Link href={`/matchup/${nextGame.gameId}`} className="next-game-link">Matchup →</Link>
          </span>
        )}
      </div>

      <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: '0 0 8px', fontFamily: 'var(--font-sans)' }}>
        {teamIdentityLine(offRank, pitRank)}
      </p>

      <div className="stat-boxes">
        <StatBox
          label="AdjRM/G"
          value={(metrics.adjRunMarginPerGame >= 0 ? '+' : '') + metrics.adjRunMarginPerGame.toFixed(2)}
          valueColor={metrics.adjRunMarginPerGame >= 0 ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)'}
          sub={`W-L: ${metrics.wins}-${metrics.losses}`}
          rank={rank}
        />
        <StatBox
          label="Off (R/G)"
          value={metrics.adjRunsScoredPerGame.toFixed(2)}
          sub={`RD/G: ${(metrics.actualRdPerGame >= 0 ? '+' : '')}${metrics.actualRdPerGame.toFixed(2)}`}
          rank={offRank}
        />
        <StatBox
          label="Pit (R/G)"
          value={metrics.adjRunsAllowedPerGame.toFixed(2)}
          sub="Runs allowed"
          rank={pitRank}
        />
      </div>

      <KeyPlayers
        batters={regulars}
        rotation={rotation}
        bullpen={keyRelievers}
        batterRanks={leagueRanks.batters}
        pitcherRanks={leagueRanks.pitchers}
      />


      <div className="section-group">Offense</div>
      <div className="section-label">Regulars</div>
      <BatterTable batters={regulars} variant="regulars" leagueRanks={leagueRanks.batters} />

      {bench.length > 0 && (
        <>
          <div className="section-label">Bench</div>
          <BatterTable batters={bench} variant="bench" leagueRanks={leagueRanks.batters} />
        </>
      )}

      <div className="section-label">Common Batting Orders</div>
      <LineupGrid lineups={recentLineups} batters={batters} leagueRanks={leagueRanks.batters} />

      <div className="section-group">Pitching</div>
      <div className="section-label">Starting Rotation</div>
      <StarterTable starters={rotation} leagueRanks={leagueRanks.pitchers} />

      {sortedBullpen.length > 0 && (
        <>
          <div className="section-label">Bullpen</div>
          <StarterTable starters={sortedBullpen} leagueRanks={leagueRanks.pitchers} variant="bullpen" />
        </>
      )}

      <div className="section-label">Schedule</div>
      <TableScroll>
        <table className="data-table schedule-table">
          <thead>
            <tr>
              <th className="th-left">Date</th>
              <th className="col-sticky th-left">Opponent</th>
              <th className="th-right">Result</th>
            </tr>
          </thead>
          <tbody>
            {[...recentGames].reverse().map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponentAbbrev = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              const myScore = isHome ? (game.homeScore ?? 0) : (game.awayScore ?? 0)
              const theirScore = isHome ? (game.awayScore ?? 0) : (game.homeScore ?? 0)
              const won = myScore > theirScore
              return (
                <tr key={game.gameId} className={i % 2 === 1 ? 'row-odd' : 'row-even'}>
                  <td className="td-left td-muted sched-date">{formatGameDate(game.gameDate)}</td>
                  <td className="col-sticky td-left sched-opp">
                    <span className="sched-loc">{isHome ? 'vs' : '@'}</span>
                    <Link href={`/teams/${opponentAbbrev.toLowerCase()}`} className="table-link">
                      {teamNickname(opponentName)}
                    </Link>
                  </td>
                  <td className="sched-result">
                    <span className={won ? 'sched-wl sched-wl-w' : 'sched-wl sched-wl-l'}>
                      {won ? 'W' : 'L'}
                    </span>
                    <span className="sched-score">{myScore}–{theirScore}</span>
                  </td>
                </tr>
              )
            })}

            {(liveGame || upcomingGames.length > 0) && (
              <tr className="schedule-divider-row">
                <td colSpan={3}>Upcoming</td>
              </tr>
            )}

            {liveGame && (
              <tr className="schedule-live-row">
                <td className="td-left sched-date">{formatGameDate(liveGame.gameDate)}</td>
                <td className="col-sticky td-left sched-opp">
                  <span className="sched-loc">{liveGame.homeTeamId === teamId ? 'vs' : '@'}</span>
                  <Link
                    href={`/teams/${(liveGame.homeTeamId === teamId ? liveGame.awayTeamAbbreviation : liveGame.homeTeamAbbreviation).toLowerCase()}`}
                    className="table-link"
                  >
                    {teamNickname(liveGame.homeTeamId === teamId ? liveGame.awayTeamName : liveGame.homeTeamName)}
                  </Link>
                </td>
                <td className="sched-result">
                  <span className="sched-live">LIVE</span>
                  <Link href={`/matchup/${liveGame.gameId}`} className="sched-arrow" aria-label="Matchup preview">→</Link>
                </td>
              </tr>
            )}

            {upcomingGames.map((game, i) => {
              const isHome = game.homeTeamId === teamId
              const opponentAbbrev = isHome ? game.awayTeamAbbreviation : game.homeTeamAbbreviation
              const opponentName = isHome ? game.awayTeamName : game.homeTeamName
              const isNext = !liveGame && i === 0
              return (
                <tr key={game.gameId} className={isNext ? 'schedule-next-row' : i % 2 === 1 ? 'row-odd' : 'row-even'}>
                  <td className="td-left sched-date">{formatGameDate(game.gameDate)}</td>
                  <td className="col-sticky td-left sched-opp">
                    <span className="sched-loc">{isHome ? 'vs' : '@'}</span>
                    <Link href={`/teams/${opponentAbbrev.toLowerCase()}`} className="table-link">
                      {teamNickname(opponentName)}
                    </Link>
                  </td>
                  <td className="sched-result">
                    <span className="sched-time">{game.gameTime}</span>
                    <Link href={`/matchup/${game.gameId}`} className="sched-arrow" aria-label="Matchup preview">→</Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </TableScroll>
    </div>
  )
}
