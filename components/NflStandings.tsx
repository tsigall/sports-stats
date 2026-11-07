import { conferencePlayoffOrder, formatNflRecord, nflTeamHref } from '../lib/nfl-api'
import type { NflEpaTeam } from '../lib/nfl-epa'
import { getNflRanks } from '../lib/nfl-rankings'
import NflTeamIdentity from './NflTeamIdentity'
import './nfl-standings.css'

export default function NflStandings({ teams }: { teams: NflEpaTeam[] }) {
  const ranks = getNflRanks(teams)
  return <div className="nfl-conferences nfl-playoff-standings">
    {(['AFC', 'NFC'] as const).map(conference => {
      const ordered = conferencePlayoffOrder(teams, conference)
      return <section key={conference} aria-labelledby={`standings-${conference}`}>
        <h2 className="page-heading" id={`standings-${conference}`}>{conference}</h2>
        {!ordered ? <p className="nfl-notice" role="status">{conference} playoff seeding is unavailable. Check back once complete seeds are published.</p> :
          <table className="data-table nfl-standings-table table-sticky">
            <caption className="sr-only">{conference} playoff standings in ESPN seed order. The top seven are in playoff position.</caption>
            <thead><tr><th scope="col">Seed</th><th scope="col" className="th-left">Team <span className="nfl-standings-rank-heading">/ EPA rank</span></th><th scope="col" className="th-left">Berth</th><th scope="col">Record</th></tr></thead>
            <tbody>{ordered.map(team => {
              const seed = team.playoffSeed!
              const berth = seed <= 4 ? team.division ?? 'Division leader' : seed <= 7 ? `Wild Card ${seed - 4}` : null
              return <tr key={team.id} className={`${seed <= 7 ? 'playoff-row' : ''} ${seed === 7 ? 'cutline-row' : ''} ${seed % 2 === 0 ? 'row-odd' : ''}`}>
                <td>{seed}<span className="sr-only">{seed <= 4 ? ', division leader' : seed <= 7 ? ', wild card' : ', outside playoff position'}</span></td>
                <th scope="row"><NflTeamIdentity name={team.name} abbreviation={team.abbreviation} rank={ranks.get(team.id) ?? null} href={nflTeamHref(team.abbreviation)} /></th>
                <td className="nfl-berth">{berth}</td>
                <td>{formatNflRecord(team)}</td>
              </tr>
            })}</tbody>
          </table>}
      </section>
    })}
  </div>
}
