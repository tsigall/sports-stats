import NflQbTable from '@/components/NflQbTable'
import { nflQbSnapshot } from '@/lib/nfl-qb'

export const metadata = { title: 'NFL Quarterback Rankings' }

export default function NflQbsPage() {
  const { season, lastGameDate, dropbacksPerTeamGame, minListedDropbacks, qbs } = nflQbSnapshot
  const title = `${season} NFL Quarterbacks`
  const dataThrough = new Date(`${lastGameDate}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
  return <div className="nfl-page">
    {qbs.length ? <NflQbTable qbs={qbs} title={title} shortTitle={`${season} QBs`} dataThrough={dataThrough} /> : <><header className="nfl-hero"><h1>{title}</h1></header><div className="nfl-notice" role="status"><h2>No quarterbacks yet</h2><p>No quarterback has {minListedDropbacks} dropbacks in completed games.</p></div></>}
    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p><strong>Adj EPA</strong> is nflverse QB EPA per dropback (passes, sacks, and scrambles), adjusted for the pass defenses faced, and sets the rank. The adjustment is a dropback-weighted least-squares fit of each game&apos;s EPA/dropback as passer + defense − league average. Values stay on the EPA scale, with no regression toward the mean. <strong>SR</strong> is the share of dropbacks with positive EPA. <strong>L3</strong> is Adj EPA over the last three games played, shown from a fourth game on.</p>
      <p><strong>CPOE</strong> is completion percentage over expected. <strong>aDOT</strong> is air yards per attempt. <strong>ANY/A</strong> = (yards + 20 × TD − 45 × INT − sack yards) / (attempts + sacks). <strong>Sack%</strong> is per dropback; <strong>INT%</strong> is per attempt. <strong>Rush EPA</strong> is total EPA on scrambles and designed runs. <strong>Tot EPA</strong> is total EPA on dropbacks and designed runs. These two totals are not adjusted for opponents.</p>
      <p>Qualified: {dropbacksPerTeamGame} dropbacks for each game the listed team has played. <strong>All passers</strong> adds everyone with {minListedDropbacks} or more dropbacks, unranked. A quarterback who changed teams is listed with his latest team; his stats include every team.</p>
      <p>Regular season, completed games only, without kneels, spikes, conversions, or deleted plays; missing values appear as —. Data: <a href="https://github.com/nflverse/nflverse-data/releases/tag/pbp">nflverse / nflfastR</a>.</p>
    </section>
  </div>
}
