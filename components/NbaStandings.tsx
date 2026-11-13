import { nbaConferenceOrder, formatNbaRecord, type NbaStanding } from '../lib/nba-api'
import { nbaRanks, nbaRatings, nbaSnapshotIsCurrent, nbaTeamById } from '../lib/nba-data'
import NbaTeamIdentity from './NbaTeamIdentity'
import './nba-standings.css'

const DASH = '—'
const record = (value: string | null) => value ? value.replace('-', '–') : DASH
const pct = (value: number | null) => value === null ? DASH : value.toFixed(3).replace(/^0(?=\.)/, '')
const gamesBehind = (value: number | null) => value === null || value === 0 ? DASH : String(value)
const adjEM = (value: number | null | undefined) => typeof value !== 'number' ? null : `${value >= 0 ? '+' : ''}${value.toFixed(2)}`

/** Seed order when ESPN seeds are complete. Otherwise wins and losses only, with no seeds and no shading. */
function listConference(standings: readonly NbaStanding[], conference: 'East' | 'West') {
  const seeded = nbaConferenceOrder(standings, conference)
  if (seeded) return { seeded: true, rows: seeded }
  const rows = standings.filter(team => team.conference === conference).sort((a, b) => b.wins - a.wins || a.losses - b.losses)
  return { seeded: false, rows }
}

export default function NbaStandings({ standings }: { standings: NbaStanding[] }) {
  const ranks = nbaRanks('adjEM')
  const lists = (['East', 'West'] as const).map(conference => ({ conference, ...listConference(standings, conference) }))
  return <>
  <div className="nfl-conferences nba-standings">
    {lists.map(({ conference, seeded, rows }) => {
      return <section key={conference} aria-labelledby={`nba-standings-${conference}`}>
        <h2 className="page-heading" id={`nba-standings-${conference}`}>{conference}</h2>
        <table className="data-table nfl-standings-table nba-standings-table table-sticky">
          <caption className="sr-only">{conference}ern Conference standings{seeded ? ' in seed order. Seeds 1 to 6 are in playoff position. Seeds 7 to 10 are in the play-in.' : ' by wins. Official seeds are unavailable.'}</caption>
          <thead><tr>
            <th scope="col">Seed</th>
            <th scope="col" className="th-left">Team</th>
            <th scope="col">W-L</th>
            <th scope="col">Pct</th>
            <th scope="col">GB</th>
            <th scope="col" className="nba-col-extra">Home</th>
            <th scope="col" className="nba-col-extra">Road</th>
            <th scope="col" className="nba-col-extra">L10</th>
            <th scope="col">Strk</th>
            <th scope="col" title="Adjusted efficiency margin: points per 100 possessions against an average team">AdjEM</th>
          </tr></thead>
          <tbody>{rows.map((team, index) => {
            const info = nbaTeamById(team.teamId)
            if (!info) return null
            const seed = seeded ? team.seed! : null
            const margin = adjEM(nbaSnapshotIsCurrent() ? nbaRatings.teams.get(team.teamId)?.adjEM : null)
            const rank = ranks.get(team.teamId) ?? null
            const classes = [seed !== null && seed <= 6 ? 'playoff-row' : '', seed === 6 || seed === 10 ? 'cutline-row' : '', index % 2 === 1 ? 'row-odd' : ''].filter(Boolean).join(' ')
            return <tr key={team.teamId} className={classes || undefined}>
              <td>{seed ?? ''}{seed !== null && <span className="sr-only">{seed <= 6 ? ', playoff position' : seed <= 10 ? ', play-in' : ', outside the play-in'}</span>}</td>
              <th scope="row"><NbaTeamIdentity team={info} nickname /></th>
              <td>{formatNbaRecord(team)}</td>
              <td>{pct(team.winPct)}</td>
              <td>{gamesBehind(team.gamesBehind)}</td>
              <td className="nba-col-extra">{record(team.home)}</td>
              <td className="nba-col-extra">{record(team.road)}</td>
              <td className="nba-col-extra">{record(team.lastTen)}</td>
              <td>{team.streak ?? DASH}</td>
              <td>{margin ?? DASH}{margin !== null && rank !== null && <span className="metric-rank" aria-label={`AdjEM rank ${rank}`}>{rank}</span>}</td>
            </tr>
          })}</tbody>
        </table>
      </section>
    })}
  </div>
  {lists.some(list => list.seeded) && <p className="nfl-standings-key">Top 6: playoffs · 7–10: play-in</p>}
  </>
}
