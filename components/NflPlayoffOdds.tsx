import type { NflEpaTeam } from '../lib/nfl-epa'
import type { PlayoffOddsSnapshot } from '../lib/nfl-playoff-odds'
import { formatNflRecord } from '../lib/nfl-api'
import { getNflRanks } from '../lib/nfl-rankings'
import NflOddsTables from './NflOddsTables'
import './nfl-playoff-odds.css'

export default function NflPlayoffOdds({ teams, snapshot }: { teams: NflEpaTeam[]; snapshot: PlayoffOddsSnapshot | null }) {
  const ranks = getNflRanks(teams)
  const odds = new Map(snapshot?.odds.map(row => [row.teamId, row]) ?? [])
  // The odds refresh once a day, so on game days records move ahead of them.
  const saved = new Map(snapshot?.teams.map(team => [team.id, formatNflRecord(team)]) ?? [])
  const behind = teams.some(team => saved.get(team.id) !== formatNflRecord(team))
  return <section className="nfl-odds" aria-labelledby="nfl-odds-heading">
    <div className="nfl-odds-heading"><h2 className="page-heading" id="nfl-odds-heading">Experimental playoff odds</h2>
      {snapshot && <span>As of {new Date(snapshot.generatedAt).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}{behind && ', before the latest results'} · {snapshot.simulations.toLocaleString('en-US')} simulations</span>}
    </div>
    {!snapshot ? <p className="nfl-notice" role="status">Playoff odds are awaiting a complete prediction refresh.</p> : <>
      <p className="nfl-odds-note">Season projections from team power ratings built on scores and betting point spreads, backtested on 2019–2025. Current seeds above; percentages below are simulated outcomes.</p>
      <NflOddsTables rows={teams.map(team => {
        const projection = odds.get(team.id)
        return {
          id: team.id, name: team.name, abbreviation: team.abbreviation, conference: team.conference,
          record: formatNflRecord(team), rank: ranks.get(team.id) ?? null,
          wins: projection?.projectedWins ?? null, playoffs: projection?.playoffPct ?? null,
          division: projection?.divisionPct ?? null, oneSeed: projection?.oneSeedPct ?? null,
        }
      })} />
      <p className="nfl-method nfl-odds-method">Model: {snapshot.modelVersion}. Each simulated season draws every team&apos;s strength, a score for every remaining game, and seeds from the full NFL tiebreak procedure. In backtests the percentages were close to what happened, but one season can still miss badly. <a href="/nfl/playoff-odds/methodology">Methodology</a></p>
    </>}
  </section>
}
