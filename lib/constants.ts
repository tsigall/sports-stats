// 2024 MLB park factors (runs, 100 = neutral, >100 = hitter-friendly)
// Source: FanGraphs Park Factors. Update each April with new-season values.
// The MLB feeds spell some teams two ways, so both codes are listed (as in TEAM_IDS).
// ATH is left out on purpose: OAK is the old Oakland Coliseum, and the Athletics now play in
// Sacramento, a much more hitter-friendly park. They stay neutral until the values are refreshed.
export const PARK_FACTORS: Record<string, number> = {
  COL: 115,
  CIN: 109,
  TEX: 107,
  BOS: 106,
  PHI: 105,
  BAL: 105,
  ATL: 104,
  MIL: 104,
  NYY: 103,
  ARI: 103, AZ: 103,
  MIA: 103,
  SEA: 103,
  MIN: 102,
  HOU: 101,
  KC:  101, KCR: 101,
  LAA: 100,
  NYM: 100,
  CHC: 100,
  TOR: 100,
  CLE:  99,
  DET:  99,
  OAK:  99,
  PIT:  99,
  STL:  98,
  TB:   98, TBR: 98,
  WSH:  97, WAS: 97,
  CWS:  97, CHA: 97,
  SF:   96,
  LAD:  96,
  SDP:  95,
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
