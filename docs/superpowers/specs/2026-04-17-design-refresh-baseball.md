# Design Refresh — Baseball Theme & Mobile Accessibility

**Date:** 2026-04-17
**Scope:** Visual redesign of all pages + mobile link tap-target fix

---

## Goals

1. Replace the plain Arial/white inline-style aesthetic with a distinctive baseball-themed look.
2. Fix mobile accessibility: links are currently small text with no padding, making them hard to tap.
3. Establish a consistent visual system that can serve as the template for future sport-specific themes.

---

## Color Palette

| Token | Value | Usage |
|---|---|---|
| `--color-header-bg` | `#1e2330` | Nav background |
| `--color-accent` | `#c8962a` | Accent stripe under nav, active sort column label |
| `--color-body-bg` | `#ffffff` | Page body background |
| `--color-text-primary` | `#1e2330` | Page headings, primary text |
| `--color-text-secondary` | `#555555` | Table data, secondary text |
| `--color-text-muted` | `#999999` | Row numbers, helper labels |
| `--color-border` | `#efefef` | Table row dividers |
| `--color-row-alt` | `#fafafa` | Alternating table row background |
| `--color-metric-pos` | `#2a7a2a` | Positive metric values (keep existing green) |
| `--color-metric-neg` | `#cc0000` | Negative metric values (keep existing red) |

---

## Typography

Two fonts loaded via Google Fonts:

- **EB Garamond** — used exclusively for the site wordmark in the nav and page-level headings (h1/h2). Slim, elegant serif that nods to classic baseball without feeling heavy.
- **Inter** — used for everything else: nav links, table column headers, table data, team names, body text, footer.

Font sizes remain close to current (compact data tables are intentional). The upgrade is font quality and consistency, not enlarging the data.

---

## Navigation Bar

**Current issues:** tiny text, no tap targets, plain white background.

**New design:**
- Background: `#1e2330`
- 3px amber (`#c8962a`) bottom border/stripe
- Site wordmark "MLB Stats" in EB Garamond, white, ~16px
- Nav links (Rankings, Today's Games) in Inter, `rgba(255,255,255,0.55)`, 13px
- Nav links get `padding: 8px 4px` minimum so tap targets are at least 40px tall
- Full-width on mobile; links remain horizontal (only two links, fits comfortably)

---

## Page Headings

- All `h1`/`h2` page titles use EB Garamond, `#1e2330`, ~20px, weight 500
- Thin `1px solid #e0e0e0` rule underneath, with the sort hint ("Sort by any column") right-aligned in Inter muted text
- No other heading changes — section titles within pages stay as-is

---

## Tables (Rankings, Games)

**Column headers:**
- Inter, uppercase, letter-spaced (`0.8px`), 10px, color `#999`
- Active/sorted column label switches to amber `#c8962a` + underline
- Header row separated from data by a 2px `#1e2330` bottom border (no filled background row)

**Data rows:**
- All cell text in Inter, 12px, `#555`
- Team names: Inter (not serif), `#1e2330`, weight 500 — same font as other data, slightly darker to give them visual weight as the primary identifier
- Row numbers: Inter, 11px, `#ccc`
- Alternating row background: white / `#fafafa`
- Row dividers: `1px solid #efefef`
- Cell padding: `9px 8px` (up from current `3–5px` — this is also the main mobile fix for table links)

**Links inside tables (team names, Matchup/Box Score):**
- Color: `#1e2330` for team names (styled as primary text, not blue)
- Color: `#c8962a` amber for action links (Matchup, Box Score)
- No underline by default; underline on hover
- Padding ensures tap target height is sufficient on mobile

---

## Mobile Accessibility

The core fix is padding. Every clickable link in the app gets substantially more vertical padding than the current near-zero, making them much easier to tap:

- Nav links: `padding: 10px 6px`
- Table team name links: row cell padding `9px 8px` provides sufficient height
- Matchup/Box Score action links: `padding: 6px 8px` with `display: inline-block`
- Prev/next day navigation buttons on Games page: `padding: 8px 14px`

No layout changes needed — the existing single-column table layout works on mobile. Tables may scroll horizontally on very small screens (existing behavior, acceptable).

---

## Footer

- Inter, 11px, `#aaa`
- Top border: `1px solid #efefef`
- No other changes

---

## Implementation Approach

All current styles are inline (no CSS classes, no Tailwind utilities despite Tailwind being imported). The implementation will:

1. Add CSS custom properties and base styles to `globals.css` using Tailwind's `@layer base` — this avoids rewriting every component while keeping styles centralized.
2. Add the Google Fonts `<link>` to `app/layout.tsx`.
3. Update each component and page file to use the new tokens/classes, removing old inline styles.
4. No new components needed — this is a style-only change across existing files.

Files touched:
- `app/globals.css`
- `app/layout.tsx`
- `components/NavBar.tsx`
- `components/SortableTable.tsx`
- `components/GamesTable.tsx`
- `components/StarterTable.tsx`
- `components/BatterTable.tsx`
- `app/page.tsx`
- `app/games/page.tsx`
- `app/teams/[abbrev]/page.tsx`
- `app/matchup/[gameId]/page.tsx`

---

## Out of Scope

- Layout/structure changes
- Data or metric changes
- Any sport-specific theming beyond baseball (future work)
- Dark mode
