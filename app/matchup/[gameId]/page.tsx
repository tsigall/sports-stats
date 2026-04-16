import Link from 'next/link'
import { notFound } from 'next/navigation'
import {
  fetchGameById,
  fetchAllTeamBattingStats,
  fetchAllTeamPitchingStats,
  fetchStandings,
  fetchProbablePitchers,
  fetchLinescore,
  fetchGameLineups,
  fetchTeamBatters,
} from '@/lib/mlb-api'
import type { Linescore, BatterStats } from '@/lib/types'
import { buildTeamMetrics } from '@/lib/metrics'
import { HOME_FIELD_ADVANTAGE_RUNS } from '@/lib/constants'
import BatterTable from '@/components/BatterTable'

// Matchup page makes ~30+ parallel player API calls in the worst case.
// Give Vercel a larger timeout budget to be safe.
export const maxDuration = 30

interface Props {
  params: Promise<{ gameId: string }>
}

const th: React.CSSProperties = { padding: '4px 8px', fontSize: '11px', background: '#e8e8e8', borderBottom: '1px solid #999', textAlign: 'center' }
const td: React.CSSProperties = { padding: '4px 8px', fontSize: '12px', textAlign: 'center', borderBottom: '1px solid #ddd' }

// Baseball convention: 66.667 innings displays as "66.2" (66 innings + 2 outs)
function formatIP(ip: number): string {
  const whole = Math.floor(ip)
  const outs = Math.round((ip - whole) * 3)
  return `${whole}.${outs}`
}

function LinescoreTable({ linescore, awayAbbrev, homeAbbrev }: {
  linescore: Linescore
  awayAbbrev: string
  homeAbbrev: string
}) {
  const cell: React.CSSProperties = {
    padding: '3px 6px', fontSize: '12px', textAlign: 'center',
    borderBottom: '1px solid #ddd', minWidth: '22px',
  }
  const hdr: React.CSSProperties = {
    ...cell, fontSize: '10px', background: '#e8e8e8',
    borderBottom: '1px solid #999', color: '#555',
  }
  const totalCell: React.CSSProperties = {
    ...cell, fontWeight: 700, borderLeft: '2px solid #bbb',
  }
  const totalHdr: React.CSSProperties = {
    ...hdr, fontWeight: 700, borderLeft: '2px solid #bbb',
  }
  const teamCell: React.CSSProperties = {
    ...cell, textAlign: 'left', fontWeight: 700, paddingLeft: '8px',
    minWidth: '40px',
  }

  return (
    <div style={{ marginBottom: '16px', overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', fontSize: '12px' }}>
        <thead>
          <tr>
            <th style={{ ...hdr, textAlign: 'left', paddingLeft: '8px' }}></th>
            {linescore.innings.map(inn => (
              <th key={inn.num} style={hdr}>{inn.num}</th>
            ))}
            <th style={totalHdr}>R</th>
            <th style={totalHdr}>H</th>
            <th style={totalHdr}>E</th>
          </tr>
        </thead>
        <tbody>
          {[
            { label: awayAbbrev, side: 'away' as const, total: linescore.awayTotal },
            { label: homeAbbrev, side: 'home' as const, total: linescore.homeTotal },
          ].map(({ label, side, total }, i) => (
            <tr key={label} style={{ background: i % 2 === 0 ? '#fff' : '#f9f9f9' }}>
              <td style={teamCell}>{label}</td>
              {linescore.innings.map(inn => (
                <td key={inn.num} style={cell}>
                  {inn[side].runs !== undefined ? inn[side].runs : <span style={{ color: '#ccc' }}>–</span>}
                </td>
              ))}
              <td style={totalCell}>{total.runs}</td>
              <td style={totalCell}>{total.hits}</td>
              <td style={totalCell}>{total.errors}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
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
  const [probablePitchers, linescore, lineups, homeBatters, awayBatters] = await Promise.all([
    fetchProbablePitchers(gameId),
    isStarted ? fetchLinescore(gameId) : Promise.resolve(null),
    fetchGameLineups(gameId),
    fetchTeamBatters(game.homeTeamId, game.homeTeamAbbreviation),
    fetchTeamBatters(game.awayTeamId, game.awayTeamAbbreviation),
  ])
  const homeStarter = probablePitchers.home
  const awayStarter = probablePitchers.away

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
          resolved.push({ ...stats, position: entry.position || stats.position })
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

  const projRd = (homeMetrics.netAdjRPerGame + HOME_FIELD_ADVANTAGE_RUNS) - awayMetrics.netAdjRPerGame
  const favored = projRd >= 0
    ? `${game.homeTeamAbbreviation} favored by +${projRd.toFixed(2)} R`
    : `${game.awayTeamAbbreviation} favored by +${Math.abs(projRd).toFixed(2)} R`

  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <h2 style={{ fontSize: '14px', fontWeight: 700, margin: '10px 0 2px' }}>
        <Link href={`/teams/${game.awayTeamAbbreviation}`} style={{ color: '#00c', textDecoration: 'none' }}>{game.awayTeamName}</Link>
        {' vs '}
        <Link href={`/teams/${game.homeTeamAbbreviation}`} style={{ color: '#00c', textDecoration: 'none' }}>{game.homeTeamName}</Link>
      </h2>
      <p style={{ fontSize: '11px', color: '#888', margin: '0 0 12px' }}>
        {game.gameDate} · {game.status === 'Final' ? 'Final' : game.status === 'Live' ? `Live — ${linescore?.inningState ?? ''} ${linescore?.currentInning ?? ''}` : game.gameTime}
      </p>

      {/* Line score for live / completed games */}
      {linescore && <LinescoreTable linescore={linescore} awayAbbrev={game.awayTeamAbbreviation} homeAbbrev={game.homeTeamAbbreviation} />}

      {/* Head-to-head table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '12px' }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: 'left' }}></th>
            <th style={th}>Net AdjR/G</th>
            <th style={th}>Off WAR/G</th>
            <th style={th}>Pit WAR/G</th>
            <th style={th}>W-L</th>
            <th style={th}>Proj RD</th>
          </tr>
        </thead>
        <tbody>
          {/* proj = run differential from each team's perspective; home includes +HFA */}
          {[
            { m: awayMetrics, abbrev: game.awayTeamAbbreviation, proj: -projRd },
            { m: homeMetrics, abbrev: game.homeTeamAbbreviation, proj: projRd },
          ].map(({ m, abbrev, proj }, i) => (
            <tr key={m.teamId} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
              <td style={{ ...td, textAlign: 'left', fontWeight: 700 }}>
                <Link href={`/teams/${abbrev}`} style={{ color: '#00c', textDecoration: 'none' }}>
                  {m.teamName}
                </Link>
                {i === 1 && <span style={{ fontSize: '10px', color: '#888', marginLeft: '4px' }}>(home)</span>}
              </td>
              <td style={{ ...td, fontWeight: 700, color: m.netAdjRPerGame >= 0 ? '#006600' : '#cc0000' }}>
                {(m.netAdjRPerGame >= 0 ? '+' : '')}{m.netAdjRPerGame.toFixed(2)}
              </td>
              <td style={td}>{m.offWarPerGame.toFixed(2)}</td>
              <td style={td}>{m.pitWarPerGame.toFixed(2)}</td>
              <td style={td}>{m.wins}-{m.losses}</td>
              <td style={{ ...td, fontWeight: 700, color: proj >= 0 ? '#006600' : '#cc0000' }}>
                {(proj >= 0 ? '+' : '')}{proj.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <p style={{ fontSize: '12px', fontWeight: 700, marginBottom: '12px' }}>{favored}</p>

      {/* Probable starters */}
      <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', marginBottom: '4px' }}>
        Probable Starters
      </div>
      {!homeStarter && !awayStarter ? (
        <p style={{ fontSize: '12px', color: '#888' }}>No probable pitchers announced yet.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: 'left' }}>Pitcher</th>
              <th style={th}>Team</th>
              <th style={th}>WAR</th>
              <th style={th}>FIP</th>
              <th style={th}>IP</th>
              <th style={th}>K/9</th>
              <th style={th}>BB/9</th>
            </tr>
          </thead>
          <tbody>
            {[
              { starter: awayStarter, abbrev: game.awayTeamAbbreviation },
              { starter: homeStarter, abbrev: game.homeTeamAbbreviation },
            ].map(({ starter: s, abbrev }, i) => (
              <tr key={abbrev} style={{ background: i % 2 === 1 ? '#f5f5f5' : '#fff' }}>
                <td style={{ ...td, textAlign: 'left' }}>{s ? s.pitcherName : <span style={{ color: '#888' }}>TBD</span>}</td>
                <td style={td}>{abbrev}</td>
                <td style={{ ...td, fontWeight: 700, color: s && s.war >= 1 ? '#006600' : '#444' }}>{s ? s.war.toFixed(1) : '—'}</td>
                <td style={td}>{s ? s.fip.toFixed(2) : '—'}</td>
                <td style={td}>{s ? formatIP(s.inningsPitched) : '—'}</td>
                <td style={td}>{s ? s.strikeoutsPer9.toFixed(1) : '—'}</td>
                <td style={td}>{s ? s.walksPer9.toFixed(1) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Lineups — actual posted order when available, top-9-by-PA otherwise */}
      {[
        { abbrev: game.awayTeamAbbreviation, name: game.awayTeamName, lineup: awayLineup },
        { abbrev: game.homeTeamAbbreviation, name: game.homeTeamName, lineup: homeLineup },
      ].map(({ abbrev, name, lineup }) => (
        <div key={abbrev} style={{ marginTop: '16px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#444', marginBottom: '2px' }}>
            {abbrev} Lineup
          </div>
          <div style={{ fontSize: '10px', color: '#888', marginBottom: '4px' }}>
            {lineup.posted
              ? `Posted lineup for ${name}`
              : 'Likely — top 9 by PA (lineup not yet posted)'}
          </div>
          <BatterTable batters={lineup.players} variant="lineup" />
        </div>
      ))}
    </div>
  )
}
