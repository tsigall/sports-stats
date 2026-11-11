export const metadata = { title: 'NFL Playoff Odds Methodology' }

export default function NflPlayoffOddsMethodology() {
  return <div className="nfl-page">
    <header className="nfl-hero"><h1>Playoff Odds Methodology</h1></header>
    <section className="nfl-method">
      <h2>Team ratings</h2>
      <p>Every team has a power rating in points: how much it would beat an average team by on a neutral field. The rating comes from two kinds of evidence. Final score margins count for a long time (a result loses half its weight after 16 weeks, and last season still counts a little). Betting point spreads count for a short time (half their weight after 2 weeks), including the spreads posted for the coming week. Spreads react quickly to news such as a change at quarterback, which scores alone cannot see. Home field is estimated from the same games and is not given at neutral sites. Each rating also has an uncertainty, which is larger early in the season.</p>
      <h2>Game probabilities</h2>
      <p>The expected margin of a game is the home rating minus the away rating, plus home field. The win probability treats the real margin as that number plus noise: about 13.5 points of game-to-game luck, plus the uncertainty of both ratings. The same model powers the Win % column on the schedule pages. Completed results stay fixed; the model does not predict playoff odds directly.</p>
      <h2>Season simulations</h2>
      <p>We run 25,000 seeded simulations of the remaining schedule. In each one, every team first gets a true strength drawn around its rating, so a team that is better than we think is better in all of its remaining games. Then every unplayed game gets a final score. The percentage of runs in which a team makes the playoffs, wins its division, or earns the No. 1 seed becomes its displayed odds. Projected wins are the average final wins across those runs.</p>
      <h2>Tiebreakers</h2>
      <p>Each simulated season is seeded with the same full NFL tiebreak procedure that orders the standings page: head-to-head, division and conference records, common games, strength of victory, strength of schedule, and the points-based steps, which now use the simulated scores. Net touchdowns and the coin toss are not simulated; a tie that reaches them is settled in a fixed team order, which is rare. Current seeds on the standings page come from real results and remain separate from projected odds.</p>
      <h2>How well it works</h2>
      <p>The model was tested on seasons it had not seen. Its settings were chosen on 2011–2018, and it was then scored on 2019–2025, always using only what was known before each week. For next-week games its Brier score was 0.216 against 0.235 for the earlier EPA model (0.250 is a coin flip; the closing betting line scores 0.211). For playoff odds made during 2019–2024, teams given about 25% made the playoffs 23% of the time, and teams given about 75% made it 72% of the time. A six-season test is small, so these numbers have wide ranges. In 2025 a simple coin-flip simulation beat every model we tested, this one included: one season can go that way.</p>
      <h2>Limits</h2>
      <p>The model does not know about injuries or a quarterback change until the betting spread for that week is posted, and spreads exist only for the coming week or two. Games further out rely on the ratings alone. The backtest used closing spreads; the live site reads spreads earlier in the week, so next-week accuracy here will be a little lower than the test. Team strength is fixed within one simulated season and does not drift from week to week. Percentages have a sampling error of up to about 0.3 points. If spreads become unavailable, the ratings fall back to scores only, which tested worse but still clearly better than the earlier model.</p>
      <h2>Refresh and validation</h2>
      <p>Ratings are refitted offline several times a day from nflverse data and stored with the site. A protected daily job checks the full 272-game schedule and reconciles completed results with standings before publishing a new immutable snapshot. The displayed timestamp and model version identify the projection. A change to results, schedule, ratings, or model version triggers a refresh. <a href="/api/nfl/playoff-odds/history">Recent snapshot changes</a> can be inspected separately, and <a href="/api/nfl/predictions/evaluation">game prediction evaluation</a> shows the live Brier score and calibration as pregame predictions finish.</p>
      <p><a href="https://www.nfl.com/_amp/nfl-tiebreaking-procedures">NFL tiebreaking procedures</a> · <a href="/nfl/standings">Return to standings</a></p>
    </section>
  </div>
}
