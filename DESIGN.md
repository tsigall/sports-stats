# DESIGN.md — sports-stats

Design system reference for the MLB Stats app. Read this before making any UI, layout, or styling changes.

---

## Design Philosophy

This is a **data-forward, editorial** interface — think The Athletic or FanGraphs, not a dashboard SaaS app. The aesthetic is newspaper-inspired: warm paper tones, serif headlines, dense tables with minimal chrome. Every design decision should serve legibility of statistical data, not visual flair.

Principles:
- Write for knowledgeable sports users. Keep explanatory copy minimal; avoid introductory slogans, basic metric tutorials, and routine sample-size caveats. Prefer concise labels and actionable error states.
- Information density is a feature, not a problem to solve
- Whitespace is used sparingly and intentionally
- The red accent (`#c8432d`) is reserved for active/selected states and top-performing metrics — do not use it decoratively
- Serif type is for headlines and editorial context; sans-serif is for data
- Transitions are subtle and fast (0.15s) — this is a utility app, not a marketing page

---

## Color System

All colors are CSS custom properties defined in `globals.css`. Always use the variable, never hardcode hex values — the dark mode theme overrides them.

### Light Mode (default)

| Variable | Value | Purpose |
|---|---|---|
| `--color-header-bg` | `#111111` | Nav background |
| `--color-accent` | `#c8432d` | Active states, top metrics, sort indicators |
| `--color-body-bg` | `#f5f3ef` | Page background — warm off-white |
| `--color-surface` | `#ffffff` | Card/surface backgrounds |
| `--color-text-primary` | `#141414` | Main text, strong labels |
| `--color-text-secondary` | `#4a4845` | Table cell text |
| `--color-text-muted` | `#706e69` | Captions, footnotes (4.6:1 on the page background) |
| `--color-border` | `#dddad5` | Table borders, dividers |
| `--color-row-alt` | `#eeebe6` | Alternating table rows |
| `--color-metric-pos` | `#1a7a3a` | Positive metrics (green) |
| `--color-metric-neg` | `#c0321e` | Negative metrics (red) |
| `--color-playoff-row` | `#edf5ee` | Top-3 playoff position rows |

### Dark Mode (`[data-theme="dark"]`)

Dark mode is applied via `data-theme="dark"` on `<html>`. The accent color is the same in both modes. Background shifts from warm off-white to near-black (`#0d0d0f`). Text inverts to warm white (`#f0ede8`).

---

## Typography

Three fonts, each with a strict role:

| Font | Variable | Role |
|---|---|---|
| Newsreader | `--font-serif` | Page headings, hero titles, brand mark, editorial callout values |
| Inter | `--font-sans` | Nav, labels, table headers, table body, captions, footnotes |
| Roboto Mono | `--font-mono` | Numeric data in tables |

### Type Scale

| Element | Font | Size | Weight | Notes |
|---|---|---|---|---|
| Brand / nav logo | serif | 17px | 400 italic | White on dark nav |
| Hero title | serif | 23px | 400 | Letter-spacing -0.2px |
| Page heading | serif | 20px | 500 | `.page-heading` class |
| Section label | sans | 11px | 600 | Uppercase, letter-spacing 0.8px, muted color |
| Table header | sans | 10px | 500 | Uppercase, `--color-text-secondary` |
| Table body | sans | 12px | 400 | `--color-text-secondary` |
| Table primary cell | sans | 12px | 500 | `--color-text-primary` |
| Footnote / hint | sans | 10px | 400 | Italic, muted |
| Hero callout value | serif | 21px | 400 | Line-height 1 |
| Hero callout label | sans | 8px | 400 | Uppercase, letter-spacing 1.1px |

### Typography Rules

- Body line length: tables are full-width by design — the 960px max-width constrains prose
- Number columns: use `Roboto Mono` (or `tabular-nums` on Inter) so digits align vertically
- Uppercase labels always get letter-spacing (0.8px minimum) — tight uppercase reads cramped
- Hero subtitle text: 9px sans, uppercase, letter-spacing 1.2px, deeply muted

---

## Layout

- **Max content width**: 960px, centered (`margin: 0 auto`)
- **Horizontal padding**: 12px on `.site-main`
- **Nav height**: 40px on desktop (sticky, z-index 100); 60px on two rows at 768px and below, where it scrolls away with the page
- **Page header**: one compact 30px bar (`.nfl-bar` / `.nfl-hero`): title, data-through tag, filters. MLB `.hero-strip` uses 6px 12px padding
- **Shared table classes**: the `.nfl-*` table classes are the site's shared sport-table styles; the NBA section and the MLB rankings page reuse them.
- **Density target**: every team fits on one 400x800 screen, as on KenPom. NFL rows are 32 × 20px; do not add height above the table without removing it elsewhere

---

## Component Reference

### `data-table`

The core component. Dense stats table with standardized class modifiers:

| Class | Purpose |
|---|---|
| `.th-left` / `.td-left` | Left-align a column (default is center) |
| `.th-active` | Active sort column — accent color + underline |
| `.td-primary` | Name/key column — primary text color, weight 500 |
| `.td-muted` | Secondary info — muted color, 11px |
| `.td-metric-pos` | Positive metric — green, weight 600 |
| `.td-metric-neg` | Negative metric — red, weight 600 |
| `.td-metric-value` | Metric cell paired with rank badge — tight right padding |
| `.rank-badge` | Small rank number next to metric — 9px, left-aligned, fixed width |
| `.row-alt` / `.row-odd` | Alternating row shading |
| `.playoff-row` | Top 3 in division — green-tinted rows |
| `.cutline-row` | Last playoff spot — 2px bottom border |
| `.td-divide` / `.th-divide` | Left border to separate column groups |
| `.table-footnote` | Spanning footnote row — italic, muted, left-aligned |

Rows are 20px at all widths: one line only, `0 3px` cell padding, 19px line height, 1px bottom border. Never stack a second line in a table cell; give the value its own column. Keep tap targets through the link (the team link fills its cell), not through row height.

`.table-sticky` pins the header natively with `position: sticky` at `var(--sticky-top)` (the nav height on desktop, 0 on phones). Use it on tables that fit the viewport, and do not put those tables in `table-scroll`: an overflow wrapper disables native sticky. On phones, cut columns or swap column sets instead of scrolling sideways.

### `hero-strip`

Page header section with title, subtitle, and optional callout stats. Full-bleed background, bottom border using `--color-hero-border` (accent at 25% opacity). Callouts are hidden on mobile via `.hero-callouts`.

### `stat-box`

Quick-stat summary tiles. `1px solid --color-border`, `6px 10px` padding, flex equal-width. Value at 26px/800 weight; label at 10px uppercase muted.

### NFL team page

KenPom structure: `.nfl-team-columns` puts the scouting report (292px) beside the schedule at 900px and up, and stacks them below. Won and lost rows use a 16% tint of the metric colors. `.nfl-scouting-value` cells tint by league rank, up to 38%; style stats and schedule strength get no tint. On phones `.nfl-wide` columns drop out.

### `section-label`

Category separator above table sections (e.g., "Regulars", "Bullpen"). 11px, uppercase, 0.8px letter-spacing, `--color-text-muted`. `12px 0 4px` margin; first child drops top margin.

### `nav-link` / `nav-link-active`

12px Inter, `0 12px` padding, 38px height (28px in the phone page row). Active state: white text + `2px solid --color-accent` bottom border (with `-2px` margin-bottom to align with nav border).

### `.date-nav-link`

Bordered navigation button for date paging. On hover: border and text shift to accent. `transition: color 0.15s ease, border-color 0.15s ease`.

### `.sort-link-btn`

In-table sort control. Looks like plain text with `dotted underline`. Active state: accent color + solid underline. Hover: accent color.

### `table-scroll`

Wrapper for wide MLB and team-page tables. `overflow-x: auto`, flex-centered on desktop. On mobile: `display: block` so table starts at left edge. New tables should fit the width and use `.table-sticky` instead.

---

## Interactions

All transitions use `0.15s ease`. No bounce, no spring, no delays. Table rows never animate in. This is a utility app.

| Element | Default | Hover/Active |
|---|---|---|
| Nav link | 45% white | 75% white |
| Nav link active | White + accent underline | — |
| Table link | Primary text | Underline |
| Action link (accent) | Accent color | Underline |
| Sort button | Inherited text | Accent |
| Active sort column header | Accent + underline | — |
| Date nav button | Border + text | Accent border + accent text |
| Dark/light toggle | — | Handled by ThemeToggle component |

---

## Dark/Light Mode

- Theme is read from `localStorage` on page load; falls back to `prefers-color-scheme`
- Applied as `data-theme="dark"` on `<html>` via an inline script in `layout.tsx` (before paint, no flash)
- All color variables are overridden in `[data-theme="dark"]` — never hardcode colors
- Sticky columns on mobile need their background overridden for both `.row-odd` and `thead` to avoid bleed-through

---

## Mobile Behavior

- Breakpoint: 768px
- Nav brand text shrinks to 14px; "Today's Games" truncates to "Games"
- Hero callouts hidden (`.hero-callouts { display: none }`)
- Wide tables get sticky first column(s): `.col-sticky`, `.col-sticky-rank` (28px fixed), `.col-sticky-team` (left: 28px)
- Table scroll wrapper switches from flex to block
- `table-scroll` must be the wrapper — never put `overflow-x` on `.site-main`

---

## What Not to Do

- Do not use the accent color (`#c8432d`) for decorative purposes — it signals active/selected/top
- Do not add hover backgrounds to table rows — use the border and text color shift only
- Do not introduce new font sizes outside the scale above without a clear reason
- Do not use `ease-in` for UI transitions — elements shouldn't accelerate into their resting state
- Do not hardcode hex values — always use the CSS custom property
- Do not add padding or margin that breaks the 960px column alignment
- Do not use `overflow-x` on `.site-main` — always wrap wide content in `.table-scroll`
