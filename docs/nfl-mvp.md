# NFL MVP

## Delivered

- `/nfl`: 32-team regular-season rankings with AFC/NFC filters, team-color
  accents, and sortable net/offensive/defensive EPA per play, success rates,
  records, and point differential/game. See [EPA methodology](nfl-epa.md).
- `/nfl/games`: full weekly scoreboard, previous/next week links, kickoff times
  in Eastern time, broadcast information, and ESPN game-detail links.
- Shared MLB/NFL navigation and sport-specific footer; existing MLB URLs remain.
- Loading, empty schedule, and unavailable-data states. Teams without completed
  games are unranked; missing scoring fields remain unavailable rather than zero.
- Astra coding defaults in `.codex/config.toml`, plus project guidance in AGENTS.md.
  Task-level overrides can supersede the defaults. Groq remains the optional
  runtime narrative provider, per the user's cost preference.

## Data and limitations

ESPN's public feeds are an unofficial integration and can change without notice.
`lib/nfl-api.ts` owns the provider boundary. Standings require all 32 teams; a
partial response shows the unavailable state. The default scoreboard resolves
season/week first, then explicitly requests the full week (the unfiltered feed
can contain only today's games).

Diff/G is descriptive and not adjusted for schedule strength. It is not EPA/play,
a predictive model, or an official playoff seeding. No NFL player leaderboards,
team-detail pages, or AI writeups are part of this first slice.

## Validation (September 16, 2026)

- Production build passed, including TypeScript and MLB page generation.
- 106 tests in the main checkout passed, including 10 new NFL tests.
  Command: `npm test -- --exclude '.claude/**'`.
- Changed/new NFL, navigation, footer, and test files passed ESLint.
- Full source lint has 5 existing errors and 6 warnings in MLB code/font loading.
  Unscoped `npm run lint` additionally scans old `.claude/worktrees` artifacts.
- Live standings and the weekly scoreboard rendered in the browser.
- Desktop and 375px scoreboard layouts inspected. Week 1 production HTTP
  response verified to contain 16 games and final scores.
- Final browser navigation/mobile rankings checks were interrupted by app
  updates and browser connection timeouts. Existing root theme script also
  produces an HTML `data-theme` hydration warning; it predates this work.
- Changes are local, uncommitted, and not deployed.

## Next conversation

1. EPA follow-up completed: the user selected nflverse and approved the Python
   pipeline. Definitions, coverage, refresh workflow, and limitations are in
   [nfl-epa.md](nfl-epa.md). The one-time reminder has been addressed.
2. Explore Mobbin references and design improvements separately. The MVP keeps
   the established editorial system; no Mobbin subscription was purchased.
