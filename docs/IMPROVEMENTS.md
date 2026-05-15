# Improvements Backlog

Improvements and feature requests, logged in order received. Move items to a plan doc when work begins.

---

## Pending

### AI / "What to Watch"
- **AI overview improvement**: Two levers to pull — (1) better model (upgrade from current), (2) better input data passed to the model. The second likely has more impact. Useful context to add: recent batting/pitching trends vs. L/R splits, park factor effects, last-10 form for both teams, starter's last 3 outings, bullpen usage/fatigue. May require new stat calculations not currently in the pipeline. Should evaluate what data is already available in the API vs. what needs to be computed. **Priority: Medium · Lift: High · Impact: High** *(2026-05-06)*

### Division Standings
- **Division standings — tighter stat + rank layout**: Rank badge and stat value sit in separate cells that feel visually disconnected. Should combine into a single cell so rank reads as context for the number rather than a standalone column. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-06)*

### Leaderboards (filters — phase 2)
- **Leaderboard — search/filter by player name**: "Where does X rank?" use case. Simple text input filtering the visible rows. **Priority: Medium · Lift: Low · Impact: Medium** *(2026-05-15)*
- **Leaderboard — filter by team**: Show only players from a selected team. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-15)*
- **Leaderboard — filter by position**: Filter batter leaderboard by fielding position. **Priority: Low · Lift: Low · Impact: Low** *(2026-05-15)*

### New Pages
- **Individual player pages** (`/players/[id]`): Full player profile pages. Requires game logs and career stats not currently in the pipeline. Note: user will provide KenPom reference screenshots before building — ask for them when starting. **Priority: Medium · Lift: High · Impact: High** *(2026-05-06)*

### Future Research
- **College baseball KenPom-style site**: A site replicating KenPom for college baseball exists. Review their methods, evaluate whether worth implementing, and extract any learnings. *(2026-04-22)*

---

## Completed

- **Performance — reduce batter rank calculations to key stats only**: Dropped HR, RBI, BB from rank API calls and coloring logic; only WAR, AVG, OBP, SLG, OPS, wOBA now fetched. *(shipped 2026-05-12)*
- **Schedule readability**: Added clear visual separator between completed and upcoming games; section headers distinguish past/future. *(shipped 2026-05-12)*
- **Color legend / explainer**: Added footnote/legend on batter stat tables explaining green/red = top/bottom quartile among ranked MLB players. *(shipped 2026-05-12)*
- **League rank badges — expand to matchup pages**: Rank badges now shown on player and team stats on matchup pages. *(shipped 2026-05-12)*
- **ERA display**: Show actual ERA value + rank. Expanded pitcher leaderboard limit to 200; removed muted styling from ERA cell. *(shipped 2026-04-24)*
- **Bullpen section (matchup pages)**: Bullpen table with L/R designations already present. *(shipped pre-2026-04-24)*
- **Bullpen table (team pages)**: Already consolidated as single table. *(shipped pre-2026-04-24)*
- **Missing rank numbers on stat cards**: Added rank badges inline (HR, AVG, OBP, SLG for batters; K/9 for pitchers). *(shipped 2026-04-24)*
- **Stat selection review / WAR to front**: Moved oWAR to front of batter stat cards. *(shipped 2026-04-24)*
- **Day of week in dates**: Dates on team page (Recent Results + Upcoming Schedule) and matchup page now show "Fri Apr 25" format. *(shipped 2026-04-24)*
- **Lineup table simplification**: Lineup variant on matchup pages now shows fewer columns (PA and RBI removed). *(shipped 2026-04-24)*
