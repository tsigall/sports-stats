import type { CSSProperties } from 'react'
import { notFound } from 'next/navigation'
import TableScroll from '@/components/TableScroll'
import NflTeamIdentity from '@/components/NflTeamIdentity'
import colors from '@/data/nfl-colors.json'
import { fetchNflStandings, fetchNflTeamSchedule, formatNflRecord, nflSeason, nflTeamHref, type NflGame } from '@/lib/nfl-api'
import { mergeNflEpa, nflEnteringRank, type NflEpaTeam } from '@/lib/nfl-epa'
import { getNflRanks } from '@/lib/nfl-rankings'
import { readCachedNflPredictions } from '@/lib/nfl-page-cache'
import './nfl-team.css'

export const dynamic = 'force-dynamic'

interface Props {
  params: Promise<{ team: string }>
}

const validAbbreviation = (slug: string) => {
  const abbreviation = decodeURIComponent(slug).toUpperCase()
  return abbreviation in colors ? abbreviation : null
}

export async function generateMetadata({ params }: Props) {
  const { team: slug } = await params
  const abbreviation = validAbbreviation(slug)
  if (!abbreviation) return { title: 'NFL Team' }
  const teams = await fetchNflStandings(nflSeason()).catch(() => null)
  return { title: teams?.find(team => team.abbreviation === abbreviation)?.name ?? `${abbreviation} NFL Team` }
}

type Metric = 'adjNet' | 'adjOffense' | 'adjDefense' | 'offSuccess' | 'defSuccess' | 'margin'
const metrics: { key: Metric; label: string; lowerIsBetter?: boolean }[] = [
  { key: 'adjNet', label: 'Adj Net' },
  { key: 'adjOffense', label: 'Adj Off' },
  { key: 'adjDefense', label: 'Adj Def', lowerIsBetter: true },
  { key: 'offSuccess', label: 'Off SR' },
  { key: 'defSuccess', label: 'Def SR', lowerIsBetter: true },
  { key: 'margin', label: 'Diff/G' },
]

function formatMetric(key: Metric, value: number | null | undefined): string {
  if (value == null) return '—'
  if (key === 'offSuccess' || key === 'defSuccess') return `${(value * 100).toFixed(1)}%`
  return `${value > 0 ? '+' : ''}${value.toFixed(key === 'margin' ? 1 : 3)}`
}

/** League rank for one metric; rank 1 is always best. */
function metricRank(teams: NflEpaTeam[], teamId: string, key: Metric, lowerIsBetter = false): number | null {
  return getNflRanks(teams, key, lowerIsBetter).get(teamId) ?? null
}

const kickoff = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleString('en-US', { timeZone: 'America/New_York', ...options })

function result(game: NflGame, teamId: string): string {
  const home = game.homeId === teamId
  const ours = home ? game.homeScore : game.awayScore
  const theirs = home ? game.awayScore : game.homeScore
  if (/postpon|cancel|delay|suspend/i.test(game.status)) return game.status
  if (game.state === 'pre' && /tbd/i.test(game.status)) return 'Time TBD'
  if (game.state === 'in' && !game.completed) return `Live · ${ours ?? '—'}–${theirs ?? '—'}`
  if (!game.completed) return `${kickoff(game.date, { hour: 'numeric', minute: '2-digit' })} ET`
  const a = Number(ours), b = Number(theirs)
  if (ours === null || theirs === null || !Number.isFinite(a) || !Number.isFinite(b)) return 'Final'
  return `${a > b ? 'W' : a < b ? 'L' : 'T'} ${a}–${b}`
}

export default async function NflTeamPage({ params }: Props) {
  const { team: slug } = await params
  const abbreviation = validAbbreviation(slug)
  if (!abbreviation) notFound()

  const season = nflSeason()
  const teams = await fetchNflStandings(season).catch(() => null)
  const merged = teams ? mergeNflEpa(teams, season) : null
  const team = merged?.find(t => t.abbreviation === abbreviation)

  if (!merged || !team) {
    return <div className="nfl-page">
      <header className="nfl-hero"><h1>{abbreviation}</h1></header>
      <div className="nfl-notice" role="status">
        <h2>Team data is temporarily unavailable</h2>
        <p>We couldn&apos;t retrieve complete NFL standings. Please try again shortly.</p>
        <a href={nflTeamHref(abbreviation)}>Retry</a>
      </div>
    </div>
  }

  const schedule = await fetchNflTeamSchedule(season, team.id).catch(error => {
    console.error(`NFL team schedule failed for ${abbreviation}:`, error)
    return null
  })
  const games = schedule?.flatMap(row => row.game ? [row.game] : []) ?? []
  const predictions = games.length ? await readCachedNflPredictions(games.map(game => game.id)).catch(() => new Map()) : new Map()
  const ranks = getNflRanks(merged)
  const palette = colors[abbreviation as keyof typeof colors]
  const style = { '--team-primary': `#${palette.primary}`, '--team-secondary': `#${palette.secondary}` } as CSSProperties
  const summary = [
    formatNflRecord(team),
    team.playoffSeed !== null && `${team.conference} seed ${team.playoffSeed}`,
  ].filter(Boolean).join(' · ')

  return <div className="nfl-page">
    <header className="nfl-hero nfl-team-hero" style={style}>
      <p className="nfl-eyebrow">{season} / {team.division ?? team.conference}</p>
      <h1><span className="nfl-team-hero-mark" aria-hidden="true" /><span className="nfl-team-hero-rank" title="Current league rank by opponent-adjusted net EPA" aria-label={ranks.get(team.id) ? `EPA rank ${ranks.get(team.id)}` : 'EPA rank unavailable'}>{ranks.get(team.id) ?? '—'}</span>{team.name}</h1>
      <p className="nfl-team-summary">{summary}</p>
    </header>

    <section aria-labelledby="nfl-team-season">
      <h2 className="section-label" id="nfl-team-season">Season</h2>
      <div className="stat-boxes nfl-team-stats">
        {metrics.map(({ key, label, lowerIsBetter }) => {
          const rank = metricRank(merged, team.id, key, lowerIsBetter)
          return <div key={key} className="stat-box">
            <div className="stat-box-label">{label}</div>
            <div className="stat-box-value">{formatMetric(key, team[key])}</div>
            <div className="stat-box-sub">{rank === null ? 'Unranked' : `Rank ${rank} of 32`}</div>
          </div>
        })}
      </div>
    </section>

    <section aria-labelledby="nfl-team-schedule">
      <h2 className="section-label" id="nfl-team-schedule">Schedule</h2>
      {!schedule ? <p className="nfl-notice" role="status">The schedule is temporarily unavailable. Please try again shortly.</p> :
        <TableScroll>
          <table className="data-table nfl-team-schedule">
            <caption className="sr-only">{team.name} {season} regular-season schedule</caption>
            <thead><tr>
              <th scope="col">Wk</th>
              <th scope="col" className="th-left">Date</th>
              <th scope="col" title={`${team.name} league rank by opponent-adjusted net EPA before the game; starts once all teams share common opponents`}>Rk</th>
              <th scope="col" className="th-left">Opponent</th>
              <th scope="col" className="th-left">Result</th>
              {predictions.size > 0 && <th scope="col" title="Pregame win probability from team power ratings (scores and point spreads), backtested on 2019–2025">Win %</th>}
            </tr></thead>
            <tbody>{schedule.map(({ week, game }, index) => {
              const rowClass = index % 2 ? 'row-odd' : ''
              if (!game) return <tr key={week} className={`${rowClass} nfl-team-bye`}>
                <td>{week}</td><td className="td-left" colSpan={predictions.size > 0 ? 5 : 4}>Bye</td>
              </tr>
              const home = game.homeId === team.id
              const prediction = predictions.get(game.id)
              const homeProbability = prediction?.homeTeamId === game.homeId && prediction.awayTeamId === game.awayId ? prediction.homeWinProbability : null
              const probability = homeProbability === null ? null : Math.round(100 * (home ? homeProbability : 1 - homeProbability))
              const outcome = result(game, team.id)
              const played = game.completed || game.state === 'in'
              return <tr key={week} className={rowClass}>
                <td>{week}</td>
                <td className="td-left">{kickoff(game.date, { weekday: 'short', month: 'short', day: 'numeric' })}</td>
                <td className="td-muted nfl-team-entering">{played && (nflEnteringRank(abbreviation, season, week) ?? '—')}</td>
                <th scope="row" className="td-left">
                  <span className="nfl-team-venue">{home ? 'vs' : '@'}</span>
                  <NflTeamIdentity
                    name={home ? game.away : game.home}
                    abbreviation={home ? game.awayAbbreviation : game.homeAbbreviation}
                    rank={ranks.get(home ? game.awayId : game.homeId) ?? null}
                    href={nflTeamHref(home ? game.awayAbbreviation : game.homeAbbreviation)} />
                </th>
                <td className={`td-left nfl-team-result${outcome.startsWith('W ') ? ' td-metric-pos' : outcome.startsWith('L ') ? ' td-metric-neg' : ''}`}>
                  <a href={`https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(game.id)}`}>{outcome}</a>
                </td>
                {predictions.size > 0 && <td>{probability === null ? '—' : `${probability}%`}</td>}
              </tr>
            })}</tbody>
          </table>
        </TableScroll>}
    </section>
  </div>
}
