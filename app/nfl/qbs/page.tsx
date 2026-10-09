import NflQbTable from '@/components/NflQbTable'
import { nflQbSnapshot } from '@/lib/nfl-qb'

export const metadata = { title: 'NFL Quarterbacks' }

export default function NflQbsPage() {
  const { season, throughWeek, minDropbacks, dropbacksPerTeamGame, qbs } = nflQbSnapshot
  return <div className="nfl-page">
    <header className="nfl-hero"><p className="nfl-eyebrow">Football / Quarterbacks</p><h1>{season} NFL Quarterbacks</h1>
      <p>Regular season through week {throughWeek}. Minimum {minDropbacks} dropbacks ({dropbacksPerTeamGame} per team game).</p>
    </header>
    {qbs.length ? <NflQbTable qbs={qbs} /> : <div className="nfl-notice" role="status"><h2>No qualified quarterbacks yet</h2><p>No quarterback has {minDropbacks} dropbacks in completed games.</p></div>}
    <section className="nfl-method"><h2>Reading the numbers</h2>
      <p><strong>Dropbacks</strong> are passes, sacks, and scrambles in completed regular-season games, without kneels, spikes, conversions, or deleted plays. <strong>EPA/DB</strong> is nflverse QB EPA per dropback. <strong>SR</strong> is the share of dropbacks with QB EPA above zero. <strong>CPOE</strong> is completion percentage over expected, averaged over the attempts where nflverse defines it; missing values appear as —.</p>
      <p>The minimum is {dropbacksPerTeamGame} dropbacks for each game played by the team with the most games. A quarterback who changed teams is listed with his latest team; his stats include every team.</p>
      <p>Data: <a href="https://github.com/nflverse/nflverse-data/releases/tag/pbp">nflverse / nflfastR</a>.</p>
    </section>
  </div>
}
