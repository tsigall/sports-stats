<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->


## Project

Sports Stats is a Next.js 16 App Router analytics site, not the separate
baseball-rankings quiz. MLB rankings live at `/mlb` (`/` temporarily redirects to `/nfl` in
next.config.ts for the NFL season); other MLB routes remain at `/games`, `/divisions`,
`/leaderboards`, `/teams/[team]`, and `/matchup/[gameId]`. NFL lives under `/nfl`. NBA lives under
`/nba` (KenPom-style ratings; method in `docs/nba.md`).

## Workflow

- Read `DESIGN.md` before UI edits. Preserve the editorial tables, CSS variables,
  shared typography, dark mode, and mobile table scrolling.
- Use server components for data fetching and client components for interaction.
- MLB data and metrics live in `lib/mlb-api.ts`, `lib/metrics.ts`, and
  `lib/projections.ts`. Keep NFL data and scoring independent in `lib/nfl-api.ts`.
- NBA ratings math lives in `lib/nba-ratings.ts`, the box-score snapshot access in
  `lib/nba-data.ts`, and live ESPN feeds in `lib/nba-api.ts`. `scripts/update_nba_games.py`
  refreshes `data/nba-games.json` on a schedule. NBA pages reuse the shared `.nfl-*` table classes.
- `lib/groq.ts` provides optional AI matchup narratives using `GROQ_API_KEY`.
  Coding-model configuration does not change this runtime provider.
- Preserve existing MLB URLs and metric definitions. Never present unavailable
  data as zero, mock data as live, or raw point margin as opponent-adjusted.
- Run `npm test`, `npm run lint`, and `npm run build` for substantive changes.
  Report pre-existing failures separately. Do not include unrelated local artifacts.
- Vercel deploys pushes to main. Do not run `vercel --prod`. After completing a
  task that changes code, commit and push to `main` with a descriptive message.
  Do not leave uncommitted changes at the end of a session.
- For work that completes a GitHub issue, include `Closes #N` for each completed
  issue in the PR description when merging into `main`. For a direct push to
  `main`, include `Closes #N` in the commit message. GitHub then closes the issue
  automatically when the change reaches the default branch. Keep partial or
  unverified issues open.
- Evaluate local skills critically; prefer current installed framework docs and
  project conventions over stale or generic skill advice.

## Codex

Project model and reasoning effort are unset in `.codex/config.toml` so the task picker can select them.
User-level defaults in `~/.codex/config.toml` still apply when no task setting is selected.
