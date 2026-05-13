# Design Brief: Main Rankings Page

## Problem

A knowledgeable but time-limited baseball fan lands on the site and wants to answer one question fast: *who are the best teams right now?* The current page answers that, but it's missing two things that would make it complete: (1) context for what the rankings actually mean (the headline metric is opaque at first glance), and (2) a light orientation to tonight — the page feels like it exists in a vacuum with no connection to what's happening today.

## Solution

A dense, KenPom-style power rankings table that is the authoritative answer to "who are the best teams" — with the metric explained upfront, division leader cards updated to reflect actual standings, two new columns (projected wins + playoff projection) that give the table forward-looking meaning, and a slim "Top Games Tonight" banner that connects the ranking to the day without distracting from it.

## Experience Principles

1. **Signal over decoration** — Every pixel on this page must either convey information or create space for information. No visual elements that don't earn their place with data.
2. **Confidence through context** — Raw numbers without context feel arbitrary. Every metric that needs it gets an explainer: what it measures, what it predicts, and what scale it's on. Confidence that the user is reading the right thing correctly.
3. **Orient fast, go deep optionally** — A user who spends 10 seconds should leave knowing the top 5 teams and who's playing tonight. A user who spends 5 minutes should be able to understand Pythagorean luck, playoff projections, and FIP-based pitching value.

## Aesthetic Direction

- **Philosophy**: Data-forward editorial — newspaper sports section meets advanced analytics. KenPom.com is the direct reference.
- **Tone**: Authoritative, calm, dense. Information-rich without feeling overwhelming.
- **Reference points**: KenPom.com (density, metric-first layout), FanGraphs standings page (advanced stat columns), The Athletic (editorial type treatment)
- **Anti-references**: SaaS dashboards with big cards and whitespace, ESPN/MLB.com (icon-heavy, entertainment-first), anything that uses color decoratively

## Existing Patterns

- **Typography**: Newsreader serif for hero titles; Inter sans for table headers/labels/captions; Roboto Mono for numeric data. Strict scale — no new sizes.
- **Colors**: Full CSS custom property system defined in `globals.css`. Warm off-white body (`--color-body-bg`), near-black text (`--color-text-primary`), red accent reserved for active/top states (`--color-accent`). Dark mode supported via `data-theme="dark"`.
- **Spacing**: 960px max-width, 12px horizontal padding. Table cells: `3px 6px` desktop, `5px 6px` mobile.
- **Components in use**: `hero-strip`, `data-table`, `rank-badge`, `.col-sticky-rank`, `.col-sticky-team`, `table-scroll`, `sort-btn`, `section-label`, `table-footnote`

## Component Inventory

| Component | Status | Notes |
|---|---|---|
| `hero-strip` | Modify | Add a one-line metric explainer below the subtitle, visible on load |
| Division leader cards | Modify | Change sort from Net AdjR to wins (actual standings leader); add "Division leaders by W-L" label |
| `SortableTable` | Modify | Add Proj W and Playoff columns; add rank badge to Luck column |
| Proj W column | New | Pythagorean wins extrapolated to 162: `pythWins / gamesPlayed × 162`. Round to nearest integer. |
| Playoff projection badge | New | Per-team label: D1 / D2 / D3 / WC1 / WC2 / WC3 / Out. Computed by ranking each league's teams by Proj W, assigning top of each division as Dx, next 3 non-division-leaders as WCx. |
| Tonight's games banner | New | Slim strip below hero. Top 3 games tonight by quality score. Format: `#5 NYY @ #12 BOS · 7:10 PM`. Links to /matchup/[gameId]. Hides if no games today. |

## Key Interactions

- **Sort**: clicking any column header re-sorts the table; active column header turns accent color. Already exists — no change.
- **Tonight's banner**: static display, each game row is a link to the matchup page. No expand/collapse.
- **Metric explainer**: static text in the hero strip, always visible. Not a tooltip. One sentence max: what Net AdjR measures and that it's projected to 162 games.
- **Division cards**: clicking a card navigates to that team's page (`/teams/[abbrev]`). Already exists.
- **Playoff badge**: display only, not interactive. Shown as a small styled badge in its own column.

## Responsive Behavior

- **Desktop (>768px)**: Full table with all columns. Tonight's banner visible. Division leader cards visible.
- **Mobile (<768px)**: Division leader cards hidden (`.hero-callouts` — already implemented). Tonight's banner collapses to a single line or hides (TBD at build time). Sticky rank + team columns. New Proj W and Playoff columns must scroll horizontally — they go to the right of existing columns.
- Playoff badge text should be short enough (≤3 chars: "D1", "WC2", "Out") to not cause layout issues on mobile.

## Accessibility Requirements

- Playoff badge must have sufficient contrast in both light and dark modes — use existing `--color-text-muted` or a new variable rather than hardcoded color.
- Tonight's banner links must have descriptive `aria-label` (e.g. "NYY vs BOS matchup page").
- Sort buttons already have keyboard support — preserve it when adding new columns.
- New columns must use the same `title` tooltip pattern as existing metric columns.

## Out of Scope

- Net AdjR calibration fix (the baseline undercount vs. FanGraphs WAR baseline) — flagged as a separate technical task.
- Win probability percentages for playoff projection — starting with labels only.
- "Top games" banner for dates other than today — today only, no date navigation on the main page.
- Any changes to the Games page, Team pages, or Matchup pages.
- Player-level data on this page.
