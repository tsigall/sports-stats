import type { CSSProperties } from 'react'
import { notFound } from 'next/navigation'
import NflTeamIdentity from '@/components/NflTeamIdentity'
import colors from '@/data/nfl-colors.json'
import { fetchNflStandings, fetchNflTeamSchedule, formatNflRecord, nflSeason, nflTeamHref, type NflGame } from '@/lib/nfl-api'
import { mergeNflEpa, nflEnteringRank } from '@/lib/nfl-epa'
import { getNflRanks } from '@/lib/nfl-rankings'
import { readCachedNflPredictions } from '@/lib/nfl-page-cache'
import { predictionInput, type NflGamePrediction } from '@/lib/nfl-predictions'
import { nflRatings, nflRatingsSnapshot } from '@/lib/nfl-ratings'
import { formatScouting, nflScoutingReport, nflScoutingSnapshot, type ScoutingCell } from '@/lib/nfl-scouting'
import { gameTier, projectedRecord, projectedTotal, projectGame, teamScheduleRows, tierLimits, type NflProjection, type TeamScheduleRow } from '@/lib/nfl-team-schedule'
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

const kickoff = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleString('en-US', { timeZone: 'America/New_York', ...options })

/** Result cell: the final score, the live score, or the projected score. */
function resultText({ game, result, projection }: TeamScheduleRow, teamId: string): { mark: string | null; text: string } {
  if (result) return { mark: result.outcome, text: `${result.high}–${result.low}${/OT/.test(game.status) ? ' OT' : ''}` }
  if (game.completed) return { mark: null, text: 'Final' }
  if (/postpon|cancel|delay|suspend/i.test(game.status)) return { mark: null, text: game.status }
  if (game.state === 'in') {
    const home = game.homeId === teamId
    return { mark: null, text: `Live ${(home ? game.homeScore : game.awayScore) ?? '—'}–${(home ? game.awayScore : game.homeScore) ?? '—'}` }
  }
  if (!projection) return { mark: null, text: '—' }
  return { mark: projection.win ? 'W' : 'L', text: projection.score ? projection.score.join('–') : '' }
}

const heatStyle = ({ heat }: ScoutingCell): CSSProperties | undefined => heat === null ? undefined : {
  '--heat': `${Math.round(Math.abs(heat) * 38)}%`,
  '--heat-color': heat > 0 ? 'var(--color-metric-pos)' : 'var(--color-metric-neg)',
} as CSSProperties
const ranked = (cell: ScoutingCell) => <>{cell.text}{cell.rank !== null && <span className="metric-rank" aria-label={`Rank ${cell.rank}`}>{cell.rank}</span>}</>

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
  const predictions = games.length ? await readCachedNflPredictions(games.map(game => game.id)).catch(() => new Map<string, NflGamePrediction>()) : new Map<string, NflGamePrediction>()
  const ranks = getNflRanks(merged)
  const byId = new Map(merged.map(row => [row.id, row]))
  const ratings = nflRatings(season)
  // The saved pregame prediction first, so a game shows one Win % across the site; else today's ratings.
  const project = (game: NflGame): NflProjection | null => {
    const home = byId.get(game.homeId), away = byId.get(game.awayId)
    const saved = predictions.get(game.id)
    const input = saved?.homeTeamId === game.homeId && saved.awayTeamId === game.awayId ? saved.input
      : predictionInput(game, season, byId, ratings, nflRatingsSnapshot, new Date(), true)
    return input && home && away ? projectGame(input, team.id, projectedTotal(home, away, merged)) : null
  }
  const divisionIds = new Set(merged.filter(row => team.division !== null && row.division === team.division).map(row => row.id))
  const rows = teamScheduleRows(schedule ?? [], team.id, divisionIds, project)
  const gameRows = rows.filter((row): row is TeamScheduleRow => row.game !== null)
  const projected = projectedRecord(gameRows)
  const projectedDivision = projectedRecord(gameRows.filter(row => row.division))
  const remaining = gameRows.filter(row => !row.game.completed).map(row => byId.get(row.opponentId)?.adjNet)
    .filter((value): value is number => typeof value === 'number')
  const remainingSos = remaining.length ? remaining.reduce((sum, value) => sum + value, 0) / remaining.length : null
  const report = nflScoutingReport(abbreviation, season)
  const dataThrough = kickoff(`${nflScoutingSnapshot.lastGameDate}T12:00:00Z`, { weekday: 'long', month: 'long', day: 'numeric' })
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

    <div className="nfl-team-columns">
      <section aria-labelledby="nfl-team-scouting">
        <h2 className="page-heading nfl-team-heading" id="nfl-team-scouting">Scouting Report</h2>
        {!report ? <p className="nfl-notice" role="status">The scouting report starts after the first completed games.</p> : <>
          <p className="nfl-team-note">Data through {dataThrough}</p>
          <table className="data-table nfl-scouting">
            <caption className="sr-only">{team.name} offense and defense with league ranks and the NFL average</caption>
            <thead><tr><th scope="col" className="th-left">Category</th><th scope="col">Offense</th><th scope="col">Defense</th><th scope="col">NFL Avg</th></tr></thead>
            {report.sections.map(section => <tbody key={section.title ?? 'overall'}>
              {section.title && <tr><th scope="rowgroup" colSpan={4} className="nfl-scouting-section">{section.title}</th></tr>}
              {section.rows.map(row => <tr key={row.key}>
                <th scope="row" title={row.title}>{row.label}</th>
                <td className="nfl-scouting-value" style={heatStyle(row.offense)}>{ranked(row.offense)}</td>
                <td className="nfl-scouting-value" style={heatStyle(row.defense)}>{ranked(row.defense)}</td>
                <td>{row.average}</td>
              </tr>)}
            </tbody>)}
            <tbody>
              <tr><th scope="rowgroup" colSpan={4} className="nfl-scouting-section">Strength of Schedule</th></tr>
              <tr><th scope="row" title="Average Adj Off and Adj Def of the opponents played; rank 1 is the hardest">Components</th><td className="nfl-scouting-value">{ranked(report.components.offense)}</td><td className="nfl-scouting-value">{ranked(report.components.defense)}</td><td>{report.components.average}</td></tr>
              <tr><th scope="row" title="Average Adj Net of the opponents played; rank 1 is the hardest">Overall</th><td colSpan={2} className="nfl-scouting-value nfl-scouting-wide">{ranked(report.sos)}</td><td>0.000</td></tr>
              <tr><th scope="row" title="Average Adj Net of the opponents still to play">Remaining</th><td colSpan={2} className="nfl-scouting-value nfl-scouting-wide">{formatScouting(remainingSos, 'epa')}</td><td>0.000</td></tr>
            </tbody>
          </table>
        </>}
      </section>

      <section aria-labelledby="nfl-team-schedule">
        <h2 className="page-heading nfl-team-heading" id="nfl-team-schedule">{season} Schedule</h2>
        {!schedule ? <p className="nfl-notice" role="status">The schedule is temporarily unavailable. Please try again shortly.</p> : <>
          <table className="data-table nfl-team-schedule">
            <caption className="sr-only">{team.name} {season} regular-season schedule</caption>
            <thead><tr>
              <th scope="col" className="nfl-wide">Wk</th>
              <th scope="col" className="th-left">Date</th>
              <th scope="col" title={`${team.name} league rank by opponent-adjusted net EPA before the game`}>Rk</th>
              <th scope="col" className="th-left">Opponent</th>
              <th scope="col" colSpan={2} className="th-left" title="Final score, or the projected score and win chance for games not played">Result</th>
              <th scope="col" className="nfl-wide">Location</th>
              <th scope="col">Record</th>
              <th scope="col" className="nfl-wide" title="Division game">Div</th>
              <th scope="col" aria-label="Tier" title="A and B games: opponent rank adjusted for location" />
            </tr></thead>
            <tbody>{rows.map(row => {
              const { week } = row
              if (!row.game) return <tr key={week} className="nfl-team-bye">
                <td className="nfl-wide">{week}</td><td className="td-left" colSpan={9}>Bye</td>
              </tr>
              const { game, result, projection, site, opponentId } = row
              const { mark, text } = resultText(row, team.id)
              const home = game.homeId === team.id
              const started = game.completed || game.state === 'in'
              const opponentRank = ranks.get(opponentId) ?? null
              const tier = gameTier(opponentRank, site)
              const time = /tbd/i.test(game.status) ? 'Time TBD' : `${kickoff(game.date, { hour: 'numeric', minute: '2-digit' })} ET`
              return <tr key={week} className={result ? `nfl-team-${result.outcome === 'W' ? 'won' : result.outcome === 'L' ? 'lost' : 'tied'}` : undefined}>
                <td className="nfl-wide">{week}</td>
                <td className="td-left" title={started ? undefined : time}><span className="nfl-team-weekday">{kickoff(game.date, { weekday: 'short' })} </span>{kickoff(game.date, { month: 'short', day: 'numeric' })}</td>
                <td className="td-muted nfl-team-entering">{started && (nflEnteringRank(abbreviation, season, week) ?? '—')}</td>
                <th scope="row" className="td-left">
                  <span className="nfl-team-venue">{site === 'Neutral' ? 'n' : home ? 'vs' : '@'}</span>
                  <NflTeamIdentity
                    name={home ? game.away : game.home}
                    abbreviation={home ? game.awayAbbreviation : game.homeAbbreviation}
                    rank={opponentRank}
                    href={nflTeamHref(home ? game.awayAbbreviation : game.homeAbbreviation)} />
                </th>
                <td className="td-left nfl-team-result" colSpan={projection && !started ? 1 : 2}>
                  <a href={`https://www.espn.com/nfl/game/_/gameId/${encodeURIComponent(game.id)}`}>{mark && <strong>{mark}{text && ', '}</strong>}{text}</a>
                </td>
                {projection && !started && <td className="nfl-team-chance">{Math.round(100 * projection.probability)}%</td>}
                <td className="nfl-wide">{site}</td>
                <td className="nfl-team-record">{row.record && formatNflRecord(row.record)}</td>
                <td className="nfl-wide">{row.division && <span aria-label="Division game">×</span>}</td>
                <td>{tier && <span className={`nfl-tier nfl-tier-${tier.toLowerCase()}`} aria-label={`Tier ${tier} game`}>{tier}</span>}</td>
              </tr>
            })}</tbody>
          </table>
          {projected && <p className="nfl-team-projected">
            <span>Projected record: <strong>{formatNflRecord(projected)}</strong></span>
            {projectedDivision && <span>Division: <strong>{formatNflRecord(projectedDivision)}</strong></span>}
          </p>}
        </>}
      </section>
    </div>

    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p>Offense and defense ranks put the best team first; <strong>Plays/Game</strong> and <strong>Style</strong> rank high to low, and schedule ranks put the hardest first. The <strong>Adj EPA</strong> rows are adjusted for opponents; the other rates are not.</p>
      <p>Projected margins and win chances come from the <a href="/nfl/playoff-odds/methodology">power ratings</a>, not from EPA. The projected total adds each team&apos;s scoring lean, regressed toward the league average. <strong>Projected record</strong> is built from win chances and can differ from the sum of the single-game picks.</p>
      <p><strong>Rk</strong> is this team&apos;s rank before the game, which starts from part of last season&apos;s rating; the opponent number is its current rank. An <strong>A</strong> game is a top-{tierLimits.Home.A} opponent at home, top-{tierLimits.Neutral.A} at a neutral site, or top-{tierLimits.Away.A} away; <strong>B</strong> extends to {tierLimits.Home.B}, {tierLimits.Neutral.B}, and {tierLimits.Away.B}.</p>
    </section>
  </div>
}
