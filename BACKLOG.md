# Backlog

Future improvements to implement. Add new items here rather than inline TODOs.

---

## Readability — KenPom-style visual overhaul

- Tighter table density: smaller cell padding, more rows visible without scrolling
- Stronger typographic hierarchy: bolder team name column, lighter stat columns
- Cleaner column headers: better abbreviations, crisper alignment
- Subtler alternating row shading (KenPom uses very light stripes)
- Reduce font size in stat cells; increase contrast between the primary name column and data columns

---

## Bug: Win streak uses `>=` instead of `>`

`teams/[team]/page.tsx` line 167 — the `outcome` lambda uses `>=` to detect a win, so a 0–0 or tied score counts as a win. Should be strict `>`.

The team page also duplicates the streak logic that already exists in `WhatToWatch.tsx` (`computeStreak`). These should share one implementation.

---

## Bug: Double headers show as identical rows in the schedule

`ScheduleGame` (lib/types.ts) has no `doubleHeader` or `gameNumber` field. The MLB API returns both on each game object but `parseSchedule()` (lib/mlb-api.ts:131) drops them, so two games on the same date vs. the same opponent are indistinguishable.

Fix:
1. Add `doubleHeader?: string` and `gameNumber?: number` to `ScheduleGame` in `lib/types.ts`
2. Populate them in `parseSchedule()` from `game.doubleHeader` and `game.gameNumber`
3. Render a "G1" / "G2" label in the schedule table on `teams/[team]/page.tsx` when `doubleHeader` is `'Y'` or `'S'`
