import type { CSSProperties } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import NbaTeamIdentity from '../../../../components/NbaTeamIdentity'
import { fetchNbaTeamSchedule, formatNbaRecord, nbaSeason, type NbaLiveGame } from '../../../../lib/nba-api'
import { nbaDataThrough, nbaFactorRanks, nbaProjection, nbaRanks, nbaRatedTeams, nbaSnapshot, nbaTeamById, nbaTeamBySlug, type NbaRankKey } from '../../../../lib/nba-data'
import { nbaGameLog, type NbaFourFactors, type NbaGameLogRow } from '../../../../lib/nba-ratings'
import '../../../nfl/teams/[team]/nfl-team.css'
import './nba-team.css'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ team: string }>
}

export async function generateMetadata({ params }: Props) {
  const { team: slug } = await params
  const team = nbaTeamBySlug(decodeURIComponent(slug))
  return { title: team ? team.name : 'NBA Team' }
}

type Box = { key: NbaRankKey; label: string; title: string; format: (value: number) => string }
const signed = (digits: number) => (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`
/** KenPom style: +.092 with no leading zero. */
const luck = (value: number) => {
  const text = Math.abs(value).toFixed(3).replace(/^0/, '')
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${text}`
}
const boxes: Box[] = [
  { key: 'adjEM', label: 'AdjEM', title: 'Adjusted efficiency margin: points per 100 possessions better than an average team', format: signed(2) },
  { key: 'adjO', label: 'AdjO', title: 'Points scored per 100 possessions against an average defense', format: v => v.toFixed(1) },
  { key: 'adjD', label: 'AdjD', title: 'Points allowed per 100 possessions against an average offense; lower is better', format: v => v.toFixed(1) },
  { key: 'adjT', label: 'AdjT', title: 'Possessions per 48 minutes against an average-tempo opponent', format: v => v.toFixed(1) },
  { key: 'luck', label: 'Luck', title: 'Actual win% minus the win% expected from points scored and allowed', format: luck },
  { key: 'sos', label: 'SOS', title: 'Average AdjEM of opponents played', format: signed(2) },
]

const factors: { key: keyof NbaFourFactors; label: string }[] = [
  { key: 'efg', label: 'eFG%' },
  { key: 'tov', label: 'TO%' },
  { key: 'orb', label: 'OR%' },
  { key: 'ftRate', label: 'FT Rate' },
  { key: 'threeRate', label: '3PA Rate' },
]
const percent = (value: number | null) => value === null ? '—' : (value * 100).toFixed(1)

const easternDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' })

const overtime = (periods: number) => periods === 1 ? 'OT' : `${periods}OT`

interface Row {
  key: string
  date: string
  opponentId: string
  venue: 'vs' | '@' | 'vs*'
  /** 'played' = final, 'live' = in progress, 'future' = not started. */
  kind: 'played' | 'live' | 'future'
  gameId: string
  ours: number | null
  theirs: number | null
  status: string
  log?: NbaGameLogRow
  probability: number | null
  /** Projected score, winner first. */
  projected: { win: boolean; high: number; low: number } | null
}

function projectedResult(homeId: string, awayId: string, neutral: boolean, teamId: string) {
  const projection = nbaProjection(homeId, awayId, neutral)
  if (!projection) return { probability: null, projected: null }
  const home = homeId === teamId
  const probability = home ? projection.homeWinProb : 1 - projection.homeWinProb
  const ours = Math.round(home ? projection.homeScore : projection.awayScore)
  const theirs = Math.round(home ? projection.awayScore : projection.homeScore)
  const win = probability >= 0.5
  let high = Math.max(ours, theirs)
  const low = Math.min(ours, theirs)
  if (high === low) high += 1
  return { probability, projected: { win, high, low } }
}

function scheduleRows(games: NbaLiveGame[], teamId: string, log: Map<string, NbaGameLogRow>): Row[] {
  return games.map(game => {
    const home = game.homeId === teamId
    const kind: Row['kind'] = game.completed ? 'played' : game.state === 'in' ? 'live' : 'future'
    const venue: Row['venue'] = game.neutral ? 'vs*' : home ? 'vs' : '@'
    const base = {
      key: game.id, date: game.date, opponentId: home ? game.awayId : game.homeId, venue, kind, gameId: game.id,
      ours: home ? game.homeScore : game.awayScore, theirs: home ? game.awayScore : game.homeScore,
      status: game.status, log: log.get(game.id),
    }
    if (kind === 'played') return { ...base, probability: null, projected: null }
    // A live game still counts toward the projected record at its pregame probability.
    return { ...base, ...projectedResult(game.homeId, game.awayId, game.neutral, teamId) }
  })
}

function playedRows(log: NbaGameLogRow[]): Row[] {
  return log.map(row => ({
    key: row.gameId, date: row.date, opponentId: row.opponentId, venue: row.neutral ? 'vs*' : row.home ? 'vs' : '@',
    kind: 'played', gameId: row.gameId, ours: row.points, theirs: row.opponentPoints, status: 'Final', log: row, probability: null, projected: null,
  }))
}

function resultText(row: Row): { text: string; tone: '' | 'td-metric-pos' | 'td-metric-neg'; muted: boolean } {
  if (row.kind === 'future') {
    if (/postpon|cancel|suspend/i.test(row.status)) return { text: row.status, tone: '', muted: true }
    if (!row.projected) return { text: '—', tone: '', muted: true }
    return { text: `${row.projected.win ? 'W' : 'L'} ${row.projected.high}–${row.projected.low}`, tone: '', muted: true }
  }
  if (row.kind === 'live') return { text: `${row.ours ?? '—'}–${row.theirs ?? '—'} · ${row.status}`, tone: '', muted: false }
  if (row.ours === null || row.theirs === null) return { text: 'Final', tone: '', muted: false }
  const win = row.log ? row.log.win : row.ours > row.theirs
  const overtimes = row.log ? row.log.overtimes : (/\/(\d?OT)\b/.exec(row.status)?.[1] ?? '')
  const ot = typeof overtimes === 'number' ? (overtimes > 0 ? ` ${overtime(overtimes)}` : '') : overtimes ? ` ${overtimes}` : ''
  return { text: `${win ? 'W' : 'L'} ${Math.max(row.ours, row.theirs)}–${Math.min(row.ours, row.theirs)}${ot}`, tone: win ? 'td-metric-pos' : 'td-metric-neg', muted: false }
}

export default async function NbaTeamPage({ params }: Props) {
  const { team: slug } = await params
  const team = nbaTeamBySlug(decodeURIComponent(slug))
  if (!team) notFound()

  const rating = nbaRatedTeams.find(t => t.id === team.id)!
  const season = nbaSeason()
  const schedule = await fetchNbaTeamSchedule(season, team.id).then(games => games.filter(game => !game.cupFinal)).catch(error => {
    console.error(`NBA team schedule failed for ${team.slug}:`, error)
    return null
  })
  const log = nbaGameLog(nbaSnapshot.games, team.id)
  const logById = new Map(log.map(row => [row.gameId, row]))
  const rows = schedule ? scheduleRows(schedule, team.id, logById) : playedRows(log)

  const emRanks = nbaRanks('adjEM')
  const rankMaps = new Map(boxes.map(box => [box.key, nbaRanks(box.key, box.key === 'adjT' || box.key === 'sos' ? false : undefined)]))
  const style = { '--team-primary': `#${team.primary}`, '--team-secondary': `#${team.secondary}` } as CSSProperties
  const emRank = emRanks.get(team.id) ?? null
  const summary = [formatNbaRecord(rating), emRank !== null && `AdjEM rank ${emRank} of ${nbaRatedTeams.length}`].filter(Boolean).join(' · ')

  const wins = rows.filter(row => row.kind === 'played' && row.ours !== null && row.theirs !== null && (row.log ? row.log.win : row.ours > row.theirs)).length
  const expected = rows.reduce((sum, row) => sum + (row.probability ?? 0), 0)
  // Count only games with a result or a projection, so a game with neither is not scored as a loss.
  const counted = rows.filter(row => row.probability !== null || (row.kind === 'played' && row.ours !== null && row.theirs !== null)).length
  const projectedWins = Math.round(wins + expected)
  const through = nbaDataThrough()

  const offenseRanks = new Map(factors.map(f => [f.key, nbaFactorRanks('offense', f.key)]))
  const defenseRanks = new Map(factors.map(f => [f.key, nbaFactorRanks('defense', f.key)]))
  const cell = (value: number | null, rank: number | null | undefined) => <>
    {percent(value)}{value !== null && rank != null && <span className="metric-rank">{rank}</span>}
  </>

  return <div className="nfl-page">
    <header className="nfl-hero nfl-team-hero" style={style}>
      <p className="nfl-eyebrow">{team.conference} · {team.division}</p>
      <h1><span className="nfl-team-hero-mark" aria-hidden="true" />{team.name}</h1>
      <p className="nfl-team-summary">{summary}</p>
    </header>

    <section aria-labelledby="nba-team-season">
      <h2 className="section-label" id="nba-team-season">{nbaSnapshot.seasonLabel} ratings</h2>
      <div className="stat-boxes nfl-team-stats">
        {boxes.map(({ key, label, title, format }) => {
          const value = rating[key as 'adjEM'] as number | null
          const rank = value === null ? null : rankMaps.get(key)?.get(team.id) ?? null
          return <div key={key} className="stat-box">
            <div className="stat-box-label" title={title}>{label}</div>
            <div className="stat-box-value">{value === null ? '—' : format(value)}</div>
            {rank !== null && <div className="stat-box-sub">{`${rank}${ordinal(rank)} of ${nbaRatedTeams.length}`}</div>}
          </div>
        })}
      </div>
    </section>

    <section aria-labelledby="nba-team-factors">
      <h2 className="section-label" id="nba-team-factors">Four Factors</h2>
      <table className="data-table nfl-table nba-team-ranks">
        <caption className="sr-only">{team.name} four factors with league ranks</caption>
        <thead><tr>
          <th scope="col" className="th-left">Factor</th>
          <th scope="col">Offense</th>
          <th scope="col">Defense</th>
        </tr></thead>
        <tbody>{factors.map(({ key, label }, index) => <tr key={key} className={index % 2 ? 'row-odd' : ''}>
          <th scope="row">{label}</th>
          <td>{cell(rating.offense[key], offenseRanks.get(key)?.get(team.id))}</td>
          <td>{cell(rating.defense[key], defenseRanks.get(key)?.get(team.id))}</td>
        </tr>)}</tbody>
      </table>
    </section>

    <section aria-labelledby="nba-team-schedule">
      <h2 className="section-label" id="nba-team-schedule">Schedule</h2>
      {!schedule && <p className="nfl-notice" role="status">The upcoming schedule is temporarily unavailable.</p>}
      {schedule && expected > 0 && <p className="nba-team-summary-line">Projected record ({counted} scheduled games): {projectedWins}–{counted - projectedWins}</p>}
      <table className="data-table nfl-table table-sticky nba-team-schedule">
        <caption className="sr-only">{team.name} {season} regular-season schedule</caption>
        <thead><tr>
          <th scope="col" className="th-left">Date</th>
          <th scope="col" className="th-left">Opponent</th>
          <th scope="col" className="th-left" title="Results; projected scores for unplayed games from current ratings, regressed toward average early in the season">Result</th>
          <th scope="col" title="Projected win probability for unplayed games">Win%</th>
          <th scope="col" className="nba-adv" title="Possessions per 48 minutes in the game">Pace</th>
          <th scope="col" className="nba-adv" title="Points scored per 100 possessions in the game">ORtg</th>
          <th scope="col" className="nba-adv" title="Points allowed per 100 possessions in the game">DRtg</th>
        </tr></thead>
        <tbody>{rows.map((row, index) => {
          const opponent = nbaTeamById(row.opponentId)
          const { text, tone, muted } = resultText(row)
          const adv = row.kind === 'played' ? row.log : undefined
          return <tr key={row.key} className={index % 2 ? 'row-odd' : ''}>
            <td className="td-left">{easternDate(row.date)}</td>
            <th scope="row">
              <span className="nba-team-venue">{row.venue}</span>
              {opponent ? <NbaTeamIdentity team={opponent} rank={emRanks.get(opponent.id) ?? null} /> : row.opponentId}
            </th>
            <td className={`td-left ${tone}${muted ? ' nba-team-projected' : ''}`}>{text}</td>
            <td className={muted ? 'nba-team-projected' : undefined}>{row.probability === null ? '' : `${Math.round(100 * row.probability)}%`}</td>
            <td className="nba-adv">{adv ? adv.tempo.toFixed(1) : row.kind === 'played' ? '—' : ''}</td>
            <td className="nba-adv">{adv ? adv.offense.toFixed(1) : row.kind === 'played' ? '—' : ''}</td>
            <td className="nba-adv">{adv ? adv.defense.toFixed(1) : row.kind === 'played' ? '—' : ''}</td>
          </tr>
        })}</tbody>
      </table>
    </section>

    <p className="nfl-method">Ratings from ESPN box scores{through ? ` thru ${through}` : ''} (<Link href="/nba">method</Link>) · Schedule: ESPN</p>
  </div>
}

function ordinal(n: number): string {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return 'th'
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
}
