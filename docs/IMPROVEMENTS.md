# Improvements Backlog

Improvements and feature requests, logged in order received. Move items to a plan doc when work begins.

---

## Pending

### AI / "What to Watch"
- **AI overview improvement**: Two levers to pull — (1) better model (upgrade from current), (2) better input data passed to the model. The second likely has more impact. Useful context to add: recent batting/pitching trends vs. L/R splits, park factor effects, last-10 form for both teams, starter's last 3 outings, bullpen usage/fatigue. May require new stat calculations not currently in the pipeline. Should evaluate what data is already available in the API vs. what needs to be computed. *(2026-05-06)*

### Future Research
- **College baseball KenPom-style site**: A site replicating KenPom for college baseball exists. Review their methods, evaluate whether worth implementing, and extract any learnings. *(2026-04-22)*

---

## Completed

- **ERA display**: Show actual ERA value + rank. Expanded pitcher leaderboard limit to 200; removed muted styling from ERA cell. *(shipped 2026-04-24)*
- **Bullpen section (matchup pages)**: Bullpen table with L/R designations already present. *(shipped pre-2026-04-24)*
- **Bullpen table (team pages)**: Already consolidated as single table. *(shipped pre-2026-04-24)*
- **Missing rank numbers on stat cards**: Added rank badges inline (HR, AVG, OBP, SLG for batters; K/9 for pitchers). *(shipped 2026-04-24)*
- **Stat selection review / WAR to front**: Moved oWAR to front of batter stat cards. *(shipped 2026-04-24)*
- **Day of week in dates**: Dates on team page (Recent Results + Upcoming Schedule) and matchup page now show "Fri Apr 25" format. *(shipped 2026-04-24)*
- **Lineup table simplification**: Lineup variant on matchup pages now shows fewer columns (PA and RBI removed). *(shipped 2026-04-24)*
