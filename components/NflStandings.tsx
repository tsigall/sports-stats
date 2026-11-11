import { conferencePlayoffOrder, formatNflRecord, nflTeamHref } from '../lib/nfl-api'
import type { NflEpaTeam } from '../lib/nfl-epa'
import { getNflRanks } from '../lib/nfl-rankings'
import { describeTiebreak, type PlayoffStandings } from '../lib/nfl-tiebreakers'
import NflTeamIdentity from './NflTeamIdentity'
import './nfl-standings.css'

export default function NflStandings({ teams, seeding = null }: { teams: NflEpaTeam[]; seeding?: PlayoffStandings | null }) {
  const ranks = getNflRanks(teams)
  const byId = new Map(teams.map(team => [team.id, team]))
  const abbreviation = (teamId: string) => byId.get(teamId)?.abbreviation ?? teamId
  return <div className="nfl-conferences nfl-playoff-standings">
    {(['AFC', 'NFC'] as const).map(conference => {
      const members = teams.filter(team => team.conference === conference)
      // Computed seeds first. Provider seeds are the fallback. No order before a game is played.
      const computed = seeding && members.some(team => team.games > 0) && seeding[conference].every(row => byId.has(row.teamId)) ? seeding[conference] : null
      const ordered = computed
        ? computed.map(row => ({ team: byId.get(row.teamId)!, seed: row.seed }))
        : conferencePlayoffOrder(teams, conference)?.map(team => ({ team, seed: team.playoffSeed! })) ?? null
      // A seed tie between clubs of one division repeats the division tiebreak, so it is not listed twice.
      const tiebreaks = (computed ?? []).flatMap(row => [
        ...(row.divisionTiebreak ? [{ seed: row.seed, scope: `${byId.get(row.teamId)!.division}: `, tiebreak: row.divisionTiebreak }] : []),
        ...(row.seedTiebreak && row.seedTiebreak.steps.some(step => step.rule !== 'division-order') ? [{ seed: row.seed, scope: '', tiebreak: row.seedTiebreak }] : []),
      ])
      return <section key={conference} aria-labelledby={`standings-${conference}`}>
        <h2 className="page-heading" id={`standings-${conference}`}>{conference}</h2>
        {!ordered ? <p className="nfl-notice" role="status">{conference} playoff seeding is unavailable. Check back once complete seeds are published.</p> : <>
          <table className="data-table nfl-standings-table table-sticky">
            <caption className="sr-only">{conference} playoff standings in {computed ? 'seed order from game results and NFL tiebreakers' : 'ESPN seed order'}. The top seven are in playoff position.</caption>
            <thead><tr><th scope="col">Seed</th><th scope="col" className="th-left">Team <span className="nfl-standings-rank-heading">/ EPA rank</span></th><th scope="col" className="th-left">Berth</th><th scope="col">Record</th></tr></thead>
            <tbody>{ordered.map(({ team, seed }) => {
              const berth = seed <= 4 ? team.division ?? 'Division leader' : seed <= 7 ? `Wild Card ${seed - 4}` : null
              return <tr key={team.id} className={`${seed <= 7 ? 'playoff-row' : ''} ${seed === 7 ? 'cutline-row' : ''} ${seed % 2 === 0 ? 'row-odd' : ''}`}>
                <td>{seed}<span className="sr-only">{seed <= 4 ? ', division leader' : seed <= 7 ? ', wild card' : ', outside playoff position'}</span></td>
                <th scope="row"><NflTeamIdentity name={team.name} abbreviation={team.abbreviation} rank={ranks.get(team.id) ?? null} href={nflTeamHref(team.abbreviation)} /></th>
                <td className="nfl-berth">{berth}</td>
                <td>{formatNflRecord(team)}</td>
              </tr>
            })}</tbody>
          </table>
          {tiebreaks.length > 0 && <details className="section-disclosure nfl-tiebreaks">
            <summary>{conference} tiebreakers ({tiebreaks.length})</summary>
            <ul>{tiebreaks.map(({ seed, scope, tiebreak }, index) => <li key={index}>
              <span className="nfl-tiebreak-seed" aria-hidden="true">{seed}</span>
              <span><span className="sr-only">Seed {seed}: </span>{scope}{describeTiebreak(tiebreak, abbreviation)}</span>
            </li>)}</ul>
          </details>}
        </>}
      </section>
    })}
  </div>
}
