# Done — Shipped Features & Fixes

Items moved here from `IMPROVEMENTS.md` after shipping. Most recent at top.

---

## 2026-05-29 Review Session

- **AI-Generated "What to Watch" narratives**: Built using Groq (llama-3.3-70b-versatile, free tier) via `lib/groq.ts`. Replaces rule-based bullets on matchup pages with a 2–3 sentence AI preview. Falls back to bullets if Groq unavailable. Key: `GROQ_API_KEY` in Vercel env vars. *(shipped 2026-04-25)*

## 2026-05-12

- **Performance — reduce batter rank calculations to key stats only**: Dropped HR, RBI, BB from rank API calls and coloring logic; only WAR, AVG, OBP, SLG, OPS, wOBA now fetched.
- **Schedule readability**: Added clear visual separator between completed and upcoming games; section headers distinguish past/future.
- **Color legend / explainer**: Added footnote/legend on batter stat tables explaining green/red = top/bottom quartile among ranked MLB players.
- **League rank badges — expand to matchup pages**: Rank badges now shown on player and team stats on matchup pages.

## 2026-04-24

- **ERA display**: Show actual ERA value + rank. Expanded pitcher leaderboard limit to 200; removed muted styling from ERA cell.
- **Missing rank numbers on stat cards**: Added rank badges inline (HR, AVG, OBP, SLG for batters; K/9 for pitchers).
- **Stat selection review / WAR to front**: Moved oWAR to front of batter stat cards.
- **Day of week in dates**: Dates on team page (Recent Results + Upcoming Schedule) and matchup page now show "Fri Apr 25" format.
- **Lineup table simplification**: Lineup variant on matchup pages now shows fewer columns (PA and RBI removed).

## Pre-2026-04-24

- **Bullpen section (matchup pages)**: Bullpen table with L/R designations.
- **Bullpen table (team pages)**: Consolidated as single table.
