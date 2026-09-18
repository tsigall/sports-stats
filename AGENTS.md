<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->


## Project

Sports Stats is a Next.js 16 App Router analytics site, not the separate
baseball-rankings quiz. MLB routes remain at `/`, `/games`, `/divisions`,
`/leaderboards`, `/teams/[team]`, and `/matchup/[gameId]`. NFL lives under `/nfl`.

## Workflow

- Read `DESIGN.md` before UI edits. Preserve the editorial tables, CSS variables,
  shared typography, dark mode, and mobile table scrolling.
- Use server components for data fetching and client components for interaction.
- MLB data and metrics live in `lib/mlb-api.ts`, `lib/metrics.ts`, and
  `lib/projections.ts`. Keep NFL data and scoring independent in `lib/nfl-api.ts`.
- `lib/groq.ts` provides optional AI matchup narratives using `GROQ_API_KEY`.
  Coding-model configuration does not change this runtime provider.
- Preserve existing MLB URLs and metric definitions. Never present unavailable
  data as zero, mock data as live, or raw point margin as opponent-adjusted.
- Run `npm test`, `npm run lint`, and `npm run build` for substantive changes.
  Report pre-existing failures separately. Do not include unrelated local artifacts.
- Vercel deploys pushes to main. Do not run `vercel --prod`. Commit/push only when
  requested; keep changes reviewable locally otherwise.
- Evaluate local skills critically; prefer current installed framework docs and
  project conventions over stale or generic skill advice.

## Codex

Project default: `gpt-6-astra`, medium reasoning, in `.codex/config.toml`.
Project configuration requires repository trust and can be overridden by task settings.
