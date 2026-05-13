# Design Tokens: Main Rankings Page

## Philosophy

Extending the existing **data-forward editorial** token system. No new fonts, no new spacing scale, no new breakpoints. Only new tokens for the two genuinely new UI surfaces: playoff projection badges and the tonight's games banner.

## What Already Exists (reused as-is)

| Token | Value | Used for |
|---|---|---|
| `--color-body-bg` | `#f5f3ef` / `#0d0d0f` | Page background |
| `--color-surface` | `#ffffff` / `#111114` | Banner background |
| `--color-text-primary` | `#141414` / `#f0ede8` | Strong labels, team names |
| `--color-text-secondary` | `#4a4845` / `#9a9691` | Table cell text |
| `--color-text-muted` | `#aaa9a7` / `#4a4845` | Labels, captions, "Out" badge |
| `--color-border` | `#dddad5` / `#1e1e22` | Banner border, table dividers |
| `--color-accent` | `#c8432d` | Active sort, active states |
| `--color-metric-pos` | `#1a7a3a` / `#4caf7d` | Positive metrics |
| `--color-metric-neg` | `#c0321e` / `#e05050` | Negative metrics |
| `--color-hero-border` | accent @ 25% opacity | Hero strip bottom border |
| `--font-serif` | Newsreader | Hero title, team names |
| `--font-sans` | Inter | Labels, table headers |
| `--font-mono` | Roboto Mono | Numeric data |

## New Tokens Added to `globals.css`

### Playoff Projection Badges

Three tiers with distinct but restrained color signals:

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--color-badge-div-text` | `#1a7a3a` | `#4caf7d` | D1/D2/D3 — division winner text |
| `--color-badge-div-bg` | `rgba(26,122,58,0.09)` | `rgba(76,175,125,0.12)` | D1/D2/D3 — pill background |
| `--color-badge-wc-text` | `#2a6090` | `#5b9bd5` | WC1/WC2/WC3 — wild card text |
| `--color-badge-wc-bg` | `rgba(42,96,144,0.09)` | `rgba(91,155,213,0.12)` | WC1/WC2/WC3 — pill background |
| `--color-badge-out-text` | `var(--color-text-muted)` | same | "Out" — very subdued |
| `--color-badge-out-bg` | `transparent` | same | "Out" — no fill |

**Rationale**: Green for division winners mirrors `--color-metric-pos` already used for positive metrics — consistent signal. Blue for wild cards introduces a second color that doesn't conflict with green or red. "Out" uses muted text only — no fill, no color, intentionally low-signal.

### Tonight's Games Banner

| Token | Value | Purpose |
|---|---|---|
| `--color-tonight-bg` | `var(--color-surface)` | Banner background — inherits dark mode automatically |
| `--color-tonight-border` | `var(--color-border)` | Banner border — inherits dark mode automatically |

**Rationale**: Aliasing to existing tokens means no dark mode override needed for the banner. It will correctly flip with the rest of the surface layer.

## Motion (unchanged)

All transitions remain `0.15s ease`. No new motion tokens. The tonight's banner is static display.

## What Was Explicitly NOT Added

- No new font sizes — all banner and badge text uses existing scale (10–12px sans, 9px for badge labels)
- No new spacing tokens — 4px/6px/8px/12px from existing usage covers all new components
- No new breakpoints — 768px breakpoint already covers all responsive behavior
