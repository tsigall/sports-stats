# How Our Metrics Work

A plain-English reference for the stats on the site. For the *reasoning* behind
why we switched to these, see `docs/decisions/2026-05-29-ranking-metric-redesign.md`.

---

## The headline stat: AdjRM/G (Adjusted Run Margin per game)

**What it means in one sentence:** how many runs this team would outscore a
**league-average team** by, per game, at a **neutral ballpark**.

### How it's calculated

Three steps, all from numbers the MLB API already gives us:

1. Start with the team's **actual** runs scored and runs allowed per game.
   - Runs scored per game = total runs scored ÷ games played
   - Runs allowed per game = total runs allowed ÷ games played
2. **Park-adjust** both numbers (divide by the team's effective park factor — see
   the park-factor section below). This strips out the inflating/deflating effect
   of the team's home stadium.
3. **Subtract:**

```
AdjRM/G = (adjusted runs scored/game) − (adjusted runs allowed/game)
```

### Example

The Dodgers, in the snapshot we built on: 5.22 adjusted runs scored, 3.24
adjusted runs allowed → **AdjRM/G = +1.98**. That reads as: *"At a neutral park,
the Dodgers would beat an average team by about two runs a game."* The worst team
(Angels) was about **−1.34**. Average is **0.0**.

The scale lands naturally between roughly −2.0 and +2.0. Bigger is better.

---

## The companion stat: Win% vAvg (win percentage vs. an average team)

**What it means:** the share of games this team would be expected to win against a
**league-average opponent** — e.g. **.620 = wins about 62% of the time**.

### How it's calculated

It runs the two park-adjusted run rates through the **Pythagorean win formula**
(the long-established baseball method for turning runs into expected wins):

```
Win% vAvg = (adjusted RS)^1.83 ÷ ( (adjusted RS)^1.83 + (adjusted RA)^1.83 )
```

The exponent **1.83** is the standard value Baseball-Reference uses for the modern
run-scoring environment.

Win% vAvg ranks teams in exactly the same order as AdjRM/G — it's the same
information expressed as a probability instead of a run margin. We show both
because the run margin is precise and the percentage is intuitive. Crucially,
because it's explicitly "vs. an average team," it makes **no claim about the
team's actual schedule** — so unlike a projected record, it doesn't have to add
up to any particular number of league-wide wins.

---

## The two halves: Off and Pit

These are just the two pieces of AdjRM/G shown separately — the baseball
equivalent of KenPom's "AdjO" and "AdjD":

- **Off** = adjusted **runs scored** per game (offense rating). Higher is better.
- **Pit** = adjusted **runs allowed** per game (run-prevention rating). **Lower is
  better.**

`AdjRM/G = Off − Pit`. So a team with a great offense and a great pitching staff
is good at both, and both push the headline number up.

---

## How does pitching factor in? (important, and a deliberate choice)

In this system, **pitching is measured through runs allowed** (the "Pit" number),
not through a pitching-specific stat.

That means "Pit" is really a **run-prevention** rating that bundles together
*everything* that stops the other team from scoring:

- starting pitching
- the bullpen
- team defense (fielding)
- and yes, some game-to-game luck

This is a **trade-off we chose on purpose:**

- **Upside:** it's honest and complete. A team that prevents runs with elite
  defense gets full credit, even if its pitchers' raw stuff is unremarkable.
  Actual runs allowed is what actually decides games.
- **Downside:** it can't *isolate* pitching skill from defense or luck. A staff
  with great underlying stuff but a bad defense behind it will look worse than it
  "should."

### What changed from before

The **old** ranking metric used **FIP** (Fielding Independent Pitching) — a stat
built only from strikeouts, walks, and home runs that deliberately *removes*
defense to isolate the pitcher. We moved away from FIP for the headline ranking
because the goal of the ranking is "how good is this team at run prevention,
right now," and actual runs allowed answers that more directly.

FIP and pitching WAR **haven't gone away** — they still power the **individual
pitcher** tables on team and matchup pages (starter and bullpen breakdowns), and
the planned injury adjustment will use pitching WAR to estimate what a team loses
when a pitcher is hurt. So: the *team ranking* uses runs allowed; *individual
pitcher evaluation* still uses FIP/WAR.

---

## The park-factor adjustment

Some ballparks inflate scoring (Coors Field in Denver — thin air), others suppress
it (Petco Park in San Diego). We use published park factors (where 100 = neutral,
125 = Coors inflates runs ~25%).

The subtlety: a team plays only **about half its games at home**, so we don't apply
the full park factor — we use the **half-weighted average** of its home park and a
neutral road environment:

```
effective park factor = (1 + rawFactor) ÷ 2
```

So Coors' 1.25 becomes an effective **1.125**, and Petco's 0.94 becomes **0.97**.
We then divide both the team's runs scored and runs allowed by this number, since a
hitter's park inflates *both* sides. The practical effect: a Rockies run margin gets
deflated a bit (their raw numbers are inflated by Coors), and a Padres margin gets
nudged up (surviving a pitcher's park means their raw numbers slightly understate
them).

> Note: the park-factor *values* are Statcast's three-year run factors for 2024–2026.
> The Athletics use a two-year value because they moved to Sacramento in 2025.
> Refresh the values each April.

---

## Luck

**Luck = actual wins − Pythagorean expected wins.**

Pythagorean expected wins are what a team's *season* run differential says its
record should be. If a team has won more games than its run differential predicts
(often by going hot in close/one-run games), Luck is positive; if it's
underperforming its run differential, Luck is negative. It's a quick read on
whether a team's record is "earned" or likely to regress.

---

## The "current-state" version (Games & Matchup pages)

The main rankings page answers *"who's the best team this season?"* — so it uses
the season-long AdjRM/G.

The Games and Matchup pages answer *"who's better **tonight**?"* — so there we
blend in **recent form**:

```
current-state margin = 0.30 × (last-15-games run margin) + 0.70 × (season AdjRM/G)
```

The recent run margin is computed the same way (runs for minus runs against,
park-adjusted by each game's ballpark) but only over the team's last ~15 games. We
lean 70% on the season because a short window is noisy, but the 30% recent weight
lets a hot or cold streak move the projection. A home-field bump (~0.1 run/game) is
added, and the per-game run-margin gap is converted to a single-game win
probability. *(A further "injury" adjustment — docking a team for players currently
on the injured list — is planned but not built yet.)*

---

## Has anyone done this before? Is it a custom calculation?

**Short answer: the packaging is ours, but every ingredient is standard,
well-validated sabermetrics. We did not invent a new statistic.**

Each building block is decades-established and widely trusted:

- **Run differential as a measure of team quality** — the idea that runs
  scored/allowed predict a team's true strength better than its actual win-loss
  record is foundational sabermetrics (Bill James, 1980s). Front offices and
  analysts use it constantly.
- **Pythagorean expectation** (the `RS^1.83 / (RS^1.83 + RA^1.83)` formula behind
  Win% vAvg) — also Bill James; Baseball-Reference publishes it for every team.
- **Park factors** — standard; FanGraphs, Baseball-Reference, and ESPN all publish
  them.

There are also published metrics very close to ours:

- **Baseball-Reference's SRS (Simple Rating System)** is essentially "runs per game
  better than average," adjusted for strength of schedule. That is nearly identical
  in spirit to our AdjRM/G — the main differences are that we add a park adjustment
  and we (for now) skip the strength-of-schedule adjustment.
- **Pythagorean / "expected record"** standings appear on Baseball-Reference,
  FanGraphs, and Baseball Prospectus (whose "third-order wins" go further, adjusting
  for opponent quality and underlying components).
- **KenPom's AdjEM** for college basketball is the direct presentation model we
  borrowed: a single "points better than an average team" rating as the headline.
  We translated points-per-100-possessions into runs-per-game.

So what's **custom** is the specific assembly and presentation: a single
park-adjusted run-margin-per-game number, shown KenPom-style alongside a "win% vs.
average" companion and an offense/defense split, with a recent-form blend for daily
matchups. The math underneath is all proven, mainstream sabermetrics — which is
exactly why we trust it.

---

## What we intentionally left out (for now)

- **Strength of schedule (opponent adjustment).** KenPom leans on this heavily
  because college basketball has 360+ teams on wildly unbalanced schedules. MLB has
  30 teams on a nearly balanced schedule, so the effect is small — we skipped it in
  the first version to keep things simple. It's the most likely future refinement,
  especially for early in the season when schedules are most uneven.
- **A run-environment-sensitive Pythagorean exponent** ("Pythagenpat"). Marginally
  more accurate than our fixed 1.83; not worth the added complexity yet.
- **Injury adjustment** on the daily/current-state metric — planned, not yet built.
