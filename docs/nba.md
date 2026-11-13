# NBA ratings

KenPom-style tempo-free team ratings, adapted to the NBA. Math: `lib/nba-ratings.ts`; data
(`data/nba-games.json`, `data/nba-teams.json`, computed once at load): `lib/nba-data.ts`.

## Constants

| Name | Value | Why |
| --- | --- | --- |
| `NBA_FT_POSSESSION_WEIGHT` | 0.44 | NBA convention (KenPom uses 0.475 for college) |
| `NBA_HOME_ADVANTAGE` (h) | 0.010 | ~1% each side ≈ 2–2.5 pts/game (KenPom college: 0.014) |
| `NBA_PYTHAGOREAN_EXPONENT` | 14 | expected win% for Luck |
| `NBA_MARGIN_SD` | 12 | SD of actual minus projected margin, in points |
| `NBA_PROJECTION_PRIOR_GAMES` | 7 | Games of league-average weight added to each rating in projections |
| `NBA_RATING_TOLERANCE` / `NBA_MAX_ITERATIONS` | 1e-9 / 500 | stop rule |

## Per game

- Team possessions = FGA − OREB + TOV + 0.44·FTA. Game possessions P = mean of both
  teams' values; both teams get P.
- Minutes = 48 + 5·(periods − 4). Tempo = P·48 / minutes.
- Offensive efficiency = 100·pts / P. Defensive efficiency = the opponent's offensive efficiency.
- Games with P ≤ 0 (no box score) are ignored. Games are sorted by id first, so the
  output does not depend on input order.

## League and raw values

- League offense L = 100·Σ points / Σ (2·P) over all games. League tempo LT = mean game tempo.
- Raw O/D = 100·points for/against ÷ Σ P (possession-weighted). Raw T = mean game tempo.

## Opponent adjustment

For team A against B, with venue factor v = 1 + h (home), 1 − h (away), 1 (neutral):

- game AdjO = rawO · (L / AdjD_B) / v_A
- game AdjD = rawD · (L / AdjO_B) / v_B
- game AdjT = tempo · (LT / AdjT_B)

AdjO, AdjD, AdjT = mean of the game values. Start from the raw values; update all teams
from the previous pass. Stop when no rating moves ≥ 1e-9, or after 500 passes
(`converged` is then false). AdjEM = AdjO − AdjD. All games have equal weight: no recency
weights, no preseason prior, no margin cap, no garbage-time filter.

**Damping.** A plain simultaneous update never converges: the overall level of O and D
(and of tempo) flips up and down every pass (iteration eigenvalue −1). Each pass
therefore moves halfway from the old value to the new one. This does not change the
fixed point. A weakly connected schedule (first ~2 weeks) can still hit the 500-pass
cap; the error is then about 0.02 AdjEM points.

**Centring.** Multiplying every AdjO by c and dividing every AdjD by c gives the same
fixed point and the same projections, so the system does not fix the O/D split. Each
pass rescales by c = √(mean AdjD / mean AdjO) (team means), so mean AdjO = mean AdjD
and mean AdjEM = 0 exactly: AdjEM is "vs an average team". Both means stay within
~0.1 of L, but not exactly at L.

## Other values

- Luck = W/G − PF^14 / (PF^14 + PA^14) on season points (simple form of KenPom's luck).
- SOS = mean opponent AdjEM, one entry per game (repeat opponents count each time);
  OppO / OppD = mean opponent AdjO / AdjD.
- Four Factors (season totals, fractions): eFG = (FGM + 0.5·3PM)/FGA; TO% = TOV / own
  possession estimate; OR% = OREB / (OREB + opponent DREB); FT rate = FTA/FGA;
  3PA rate = 3PA/FGA. Defense = the same from opponents' boxes against the team.
- Teams without games have null ratings, never 0.

## Projection (FanMatch style)

- Each rating is first regressed toward the league average: r' = avg + (r − avg) · n / (n + 7), with n =
  the team's games (`NBA_PROJECTION_PRIOR_GAMES` = 7 ≈ game margin variance 12² ÷ team strength
  variance 4.5²). This replaces a preseason prior for projections only; published ratings are not regressed.
- Tempo = AdjT_home · AdjT_away / LT.
- Home pts/100 = AdjO_home · AdjD_away / L · (1 + h); away = AdjO_away · AdjD_home / L · (1 − h); h = 0 on a neutral court.
- Score = pts/100 · tempo / 100 (unrounded). Home win prob = Φ(margin / 12), with Φ from
  the Abramowitz–Stegun 7.1.26 erf approximation (error < 1.5e-7).
