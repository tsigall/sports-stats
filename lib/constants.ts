// MLB park factors, 2024–2026 (runs, 100 = neutral, >100 = hitter-friendly)
// Source: Baseball Savant Statcast Park Factors, "R" column, 3-year rolling. Refresh each April.
// These are full home-park values; effectiveParkFactor applies the half-home-games weighting.
// The Athletics use the 2-year value (2025–2026), which covers their Sacramento park only.
// The MLB feeds spell some teams two ways, so both codes are listed (as in TEAM_IDS).
export const PARK_FACTORS: Record<string, number> = {
  COL: 125,
  OAK: 123, ATH: 123,
  ARI: 106, AZ: 106,
  BOS: 106,
  MIN: 106,
  BAL: 104,
  KC:  104, KCR: 104,
  PHI: 104,
  WSH: 104, WAS: 104,
  CIN: 102,
  LAD: 102,
  NYY: 102,
  PIT: 102,
  TOR: 102,
  ATL: 100,
  DET: 100,
  HOU: 100,
  MIA: 100,
  CWS:  98, CHA: 98,
  LAA:  98,
  NYM:  98,
  CHC:  96,
  CLE:  96,
  MIL:  96,
  SDP:  94,
  SF:   94,
  STL:  94,
  TB:   94, TBR: 94,
  TEX:  88,
  SEA:  85,
}

// 2024 linear weights for wOBA calculation
// Source: FanGraphs guts page. Update each April.
export const LINEAR_WEIGHTS = {
  wBB:       0.690,
  wHBP:      0.720,
  w1B:       0.870,
  w2B:       1.217,
  w3B:       1.529,
  wHR:       1.940,
  wOBAScale: 1.157,   // converts wOBA to runs above average
  lgwOBA:    0.310,   // league average wOBA
}

// FIP constant: normalizes FIP to ERA scale for the current season
// Derived as: lgERA - (13*lgHR + 3*(lgBB+lgHBP) - 2*lgK) / lgIP * 9
// Using 2024 approximation; recalculate mid-season if run environment shifts significantly
export const FIP_CONSTANT = 3.10

// Replacement-level FIP for pitchers (roughly the FIP of a AAAA/replacement arm)
export const REPLACEMENT_FIP = 5.00

// Runs per win conversion (~9.5 in current era)
export const RUNS_PER_WIN = 9.5

// Pythagorean exponent for expected win% from runs (RS^x / (RS^x + RA^x)).
// 1.83 is the standard Baseball-Reference value for the modern run environment.
export const PYTHAGOREAN_EXPONENT = 1.83

// Logistic steepness converting an expected per-game run margin to a single-game
// win probability: winPct = 1 / (1 + e^(-k · margin)). Calibrated so a +1.0
// run/game edge ≈ 57% — single MLB games are high-variance, so this stays gentle.
export const WIN_PROB_LOGISTIC_K = 0.28

// Home-field advantage in runs per game (home teams win ~54%, ≈ +0.1 run/game).
export const HOME_FIELD_ADVANTAGE_RUNS_PER_GAME = 0.1

// Recent form must beat/trail the season AdjRM/G by at least this many runs/game
// before we show a hot/cold (↑/↓) arrow — avoids flagging teams near their norm.
export const FORM_ARROW_THRESHOLD = 0.5

// Number of Monte Carlo season simulations behind the projected W–L column.
// 10k gives stable projected-win means (jitter well under ±0.1 win) while still
// running in a fraction of a second.
export const SEASON_SIM_COUNT = 10000

// Replacement-level runs added to batting wRAA to convert from above-average to above-replacement.
// Calibrated so an average team (wRAA=0, lgFIP pitching) produces Net AdjR ≈ 33 → 81 projected wins.
// ~14.4 runs per 600 PA in this system (FanGraphs uses ~20 but includes positional adjustments separately).
export const BATTING_REPLACEMENT_RUNS_PER_600_PA = 14.4
