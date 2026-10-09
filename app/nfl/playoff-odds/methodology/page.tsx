export const metadata = { title: 'NFL Playoff Odds Methodology' }

export default function NflPlayoffOddsMethodology() {
  return <div className="nfl-page">
    <header className="nfl-hero"><p className="nfl-eyebrow">Football / Playoff picture</p><h1>Playoff Odds Methodology</h1></header>
    <section className="nfl-method">
      <h2>Game probabilities</h2>
      <p>A simple EPA model estimates the home-team win probability for each remaining regular-season game: sigmoid(0.17 + 4 × (home net EPA/play − away net EPA/play)). The home-field term and EPA coefficient are fixed values, not fitted to outcomes. The same model powers the Win % column on the schedule pages. Completed results stay fixed; the model does not predict playoff odds directly.</p>
      <h2>Season simulations</h2>
      <p>We run 25,000 seeded simulations of the remaining schedule. Each unplayed game produces one winner from its stored probability. The percentage of runs in which a team makes the playoffs, wins its division, or earns the No. 1 seed becomes its displayed odds. Projected wins are the average final wins across those runs.</p>
      <h2>Tiebreakers</h2>
      <p>Seeding uses available NFL rules: head-to-head, division and conference records, common games, strength of victory, and strength of schedule. Multi-team wild-card ties are reduced to one club per division first. Future scores and touchdowns are not simulated, so if a tie survives those rules we use current net EPA per play, then stable team ID order. This approximation can affect close races. Current seeds on the standings page come from ESPN and remain separate from projected odds.</p>
      <h2>Refresh and validation</h2>
      <p>A protected daily job checks the full 272-game schedule and reconciles completed results with standings before publishing a new immutable snapshot. The displayed timestamp and model version identify the projection. A change to results, schedule, performance data, or model version triggers a refresh. <a href="/api/nfl/playoff-odds/history">Recent snapshot changes</a> can be inspected separately.</p>
      <p>These odds are experimental. The underlying game probabilities are not calibrated against NFL outcomes. The simulation does not model future ties, scoring margins, injuries after the snapshot, or changes in team strength during simulated seasons. <a href="/api/nfl/predictions/evaluation">Game prediction evaluation</a> will show Brier score and calibration as pregame predictions finish.</p>
      <p><a href="https://www.nfl.com/_amp/nfl-tiebreaking-procedures">NFL tiebreaking procedures</a> · <a href="/nfl/standings">Return to standings</a></p>
    </section>
  </div>
}
