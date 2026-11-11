import type { NflEpaTeam } from '../lib/nfl-epa'
import type { PlayoffOddsSnapshot } from '../lib/nfl-playoff-odds'
import { formatNflRecord, nflTeamHref } from '../lib/nfl-api'
import { getNflRanks } from '../lib/nfl-rankings'
import NflTeamIdentity from './NflTeamIdentity'
import './nfl-playoff-odds.css'

const percent = (value: number) => `${value.toFixed(1)}%`
export type OddsSort = 'playoffs' | 'division' | 'oneSeed' | 'wins' | 'epa'

export default function NflPlayoffOdds({ teams, snapshot, sort = 'playoffs' }: { teams: NflEpaTeam[]; snapshot: PlayoffOddsSnapshot | null; sort?: OddsSort }) {
  const ranks = getNflRanks(teams)
  const odds = new Map(snapshot?.odds.map(row => [row.teamId, row]) ?? [])
  return <section className="nfl-odds" aria-labelledby="nfl-odds-heading">
    <div className="nfl-odds-heading"><h2 className="page-heading" id="nfl-odds-heading">Experimental playoff odds</h2>
      {snapshot && <span>{snapshot.simulations.toLocaleString('en-US')} simulations · {new Date(snapshot.generatedAt).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}</span>}
    </div>
    {!snapshot ? <p className="nfl-notice" role="status">Playoff odds are awaiting a complete prediction refresh.</p> : <>
      <p className="nfl-odds-note">Season projections from team power ratings built on scores and betting point spreads, backtested on 2019–2025. Current seeds above; percentages below are simulated outcomes.</p>
      <div className="nfl-odds-conferences">
        {(['AFC', 'NFC'] as const).map(conference => {
          const value = (team: NflEpaTeam) => sort === 'division' ? odds.get(team.id)?.divisionPct ?? -1
            : sort === 'oneSeed' ? odds.get(team.id)?.oneSeedPct ?? -1
            : sort === 'wins' ? odds.get(team.id)?.projectedWins ?? -1
            : sort === 'epa' ? -(ranks.get(team.id) ?? 999)
            : odds.get(team.id)?.playoffPct ?? -1
          const ordered = teams.filter(team => team.conference === conference).sort((a, b) =>
            value(b) - value(a)
            || (odds.get(b.id)?.projectedWins ?? -1) - (odds.get(a.id)?.projectedWins ?? -1)
            || a.id.localeCompare(b.id))
          return <section key={conference} aria-labelledby={`nfl-odds-${conference}`}>
            <h3 className="section-label" id={`nfl-odds-${conference}`}>{conference}</h3>
            <table className="data-table nfl-odds-table table-sticky">
              <caption className="sr-only">{conference} projected playoff odds, sorted by playoff probability</caption>
              <thead><tr><th scope="col" className="th-left" aria-sort={sort === 'epa' ? 'ascending' : undefined}><a href="?sort=epa">Team <span className="sr-only">sort by EPA rank</span></a></th><th scope="col">Record</th>
                <th scope="col" aria-sort={sort === 'wins' ? 'descending' : undefined}><a href="?sort=wins">Proj W</a></th>
                <th scope="col" aria-sort={sort === 'playoffs' ? 'descending' : undefined}><a href="?sort=playoffs">Playoffs</a></th>
                <th scope="col" aria-sort={sort === 'division' ? 'descending' : undefined}><a href="?sort=division">Division</a></th>
                <th scope="col" aria-sort={sort === 'oneSeed' ? 'descending' : undefined}><a href="?sort=oneSeed">1 Seed</a></th></tr></thead>
              <tbody>{ordered.map((team, index) => {
                const projection = odds.get(team.id)
                return <tr key={team.id} className={index % 2 ? 'row-odd' : ''}>
                  <th scope="row"><NflTeamIdentity name={team.name} abbreviation={team.abbreviation} rank={ranks.get(team.id) ?? null} href={nflTeamHref(team.abbreviation)} /></th>
                  <td>{formatNflRecord(team)}</td>
                  <td>{projection ? projection.projectedWins.toFixed(1) : '—'}</td>
                  <td>{projection ? percent(projection.playoffPct) : '—'}</td>
                  <td>{projection ? percent(projection.divisionPct) : '—'}</td>
                  <td>{projection ? percent(projection.oneSeedPct) : '—'}</td>
                </tr>
              })}</tbody>
            </table>
          </section>
        })}
      </div>
      <p className="nfl-method nfl-odds-method">Model: {snapshot.modelVersion}. Each simulated season draws every team&apos;s strength, a score for every remaining game, and seeds from the full NFL tiebreak procedure. In backtests the percentages were close to what happened, but one season can still miss badly. <a href="/nfl/playoff-odds/methodology">Methodology</a></p>
    </>}
  </section>
}
