// Raw stats fetched from MLB API — all counting stats per team per season
export interface TeamBattingStats {
  teamId: number
  teamName: string
  nickname: string
  abbreviation: string
  gamesPlayed: number
  plateAppearances: number
  atBats: number
  hits: number
  doubles: number
  triples: number
  homeRuns: number
  walks: number
  intentionalWalks: number
  hitByPitch: number
  sacFlies: number
  strikeouts: number
  runsScoredPerGame: number
}

export interface TeamPitchingStats {
  teamId: number
  gamesPlayed: number
  inningsPitched: number        // decimal, e.g. 241.2 = 241 + 2/3 innings
  homeRunsAllowed: number
  walksAllowed: number
  hitByPitchAllowed: number
  strikeoutsRecorded: number
  earnedRunAverage: number
}

// Calculated metrics — output of lib/metrics.ts
export interface TeamMetrics {
  teamId: number
  teamName: string
  nickname: string
  abbreviation: string
  wins: number
  losses: number
  gamesPlayed: number
  actualRdPerGame: number       // raw (runs scored - runs allowed) / G
  pythWins: number              // Pythagorean expected wins (RS^1.83 / (RS^1.83 + RA^1.83) * G)
  adjRunsScoredPerGame: number  // park-adjusted runs scored per game (offense rating)
  adjRunsAllowedPerGame: number // park-adjusted runs allowed per game (pitching rating — lower is better)
  adjRunMarginPerGame: number   // headline: adjRunsScored - adjRunsAllowed, "runs better than average per game"
  winPctVsAvg: number           // Pythagorean expected win% vs a league-average team (0–1)
}

// MLB API schedule game
export interface ScheduleGame {
  gameId: number
  gameDate: string              // ISO date string, e.g. "2025-04-15"
  gameTime: string              // e.g. "7:10 PM ET"
  status: string                // e.g. "Preview", "Final", "In Progress"
  homeTeamId: number
  homeTeamName: string
  homeTeamAbbreviation: string
  awayTeamId: number
  awayTeamName: string
  awayTeamAbbreviation: string
  homeScore?: number
  awayScore?: number
  // Probable pitchers — present only when fetched with hydrate=probablePitcher
  homeProbablePitcher?: { id: number; name: string }
  awayProbablePitcher?: { id: number; name: string }
  // Inning info — present only when fetched with hydrate=linescore (live games)
  currentInning?: number
  inningState?: string          // 'Top' | 'Middle' | 'Bottom' | 'End'
}

// Starting pitcher info for a game
export interface ProbablePitcher {
  gameId: number
  teamId: number
  pitcherName: string
  pitcherId: number
}

// Line score for a completed or live game
export interface Linescore {
  innings: Array<{
    num: number
    home: { runs?: number; hits?: number; errors?: number }
    away: { runs?: number; hits?: number; errors?: number }
  }>
  homeTotal: { runs: number; hits: number; errors: number }
  awayTotal: { runs: number; hits: number; errors: number }
  currentInning?: number
  inningState?: string   // 'Top' | 'Middle' | 'Bottom' | 'End'
}

// Per-pitcher FIP stats for starting rotation display
export interface StarterStats {
  pitcherId: number
  pitcherName: string
  teamId: number
  war: number
  fip: number
  inningsPitched: number
  strikeoutsPer9: number
  walksPer9: number
  era?: number
  pitchHand?: string            // 'L', 'R', or 'S' (switch)
  // Optional fields used by callers that split rotation vs. bullpen.
  // Populated by fetchTeamPitchers; absent from fetchProbablePitchers output.
  gamesStarted?: number
  gamesPlayed?: number
}

// Per-batter season stats for lineup / regulars / bench display
export interface BatterStats {
  batterId: number
  batterName: string
  teamId: number
  position: string              // "SS", "CF", "DH", etc.
  batHand?: string              // 'L', 'R', or 'S' (switch)
  plateAppearances: number
  atBats: number
  homeRuns: number
  rbi: number
  walks: number
  strikeouts: number
  gamesPlayed: number           // for PA tiebreak + early-season sanity
  avg: number                   // from API — don't recompute
  obp: number
  slg: number
  ops: number
  woba: number                  // computed locally from counting stats
  oWar: number                  // computed locally — season total, not per-game
}

// A player currently on the injured list, with their established season production.
// `war` is the player's season WAR (oWAR for batters, FIP WAR for pitchers, both
// for two-way players) — what the team is missing while they're out.
export interface InjuredPlayer {
  playerId: number
  playerName: string
  position: string              // "P", "SS", "TWP", etc.
  statusCode: string            // MLB API code: "D7", "D10", "D15", "D60"
  statusDescription: string     // e.g. "Injured 60-Day"
  war: number                   // season WAR; 0 if no stats this season
}

// Division standings record from MLB API
export interface StandingRecord {
  wins: number
  losses: number
  divisionName: string   // e.g. "American League East"
  gamesBack: string      // e.g. "2.0" or "-" for division leader
  divisionWins: number   // wins within division only
  divisionLosses: number // losses within division only
  // Race fields the same standings response already returns (all optional —
  // pages fall back to computing playoff status from records when absent).
  divisionRank?: number      // 1 = division leader
  wildCardRank?: number      // 1–12 among non-division-leaders; absent for leaders
  wildCardGamesBack?: string // '+1.5' cushion for holders, '-' at the cut, '2.0' for chasers
  divisionLeader?: boolean
  streakCode?: string        // e.g. 'W4', 'L2'
  clinchIndicator?: string   // e.g. 'x'/'y' once something is clinched; absent otherwise
  lastTenWins?: number       // from the 'lastTen' split record
  lastTenLosses?: number
}

// League-wide rank lookups computed from full-season player stats.
// Batters ranked among 100+ PA; pitchers among 20+ IP. Ties share a rank.
export interface BatterLeagueRanks {
  obp?: number
  slg?: number
  ops?: number
  avg?: number
  woba?: number
}

export interface PitcherLeagueRanks {
  era?: number
  k9?: number
  fip?: number
  bb9?: number
}

export interface PlayerLeagueRanks {
  batters: Record<number, BatterLeagueRanks>
  pitchers: Record<number, PitcherLeagueRanks>
}

// Team-level batting split vs LHP or vs RHP
export interface TeamHittingSplit {
  avg: number
  obp: number
  slg: number
  ops: number
  plateAppearances: number
}

export interface TeamHittingSplits {
  vsL: TeamHittingSplit | null
  vsR: TeamHittingSplit | null
}

// Entry in a game's announced batting order
export interface BatterLineupEntry {
  batterId: number
  position: string
  battingOrder: number          // 1..9
  batterName?: string           // captured from boxscore for players not in current team list
  batHand?: string              // 'L' | 'R' | 'S'
}

// Boxscore-derived lineups for a specific game. `posted` is true when
// either side has a populated 9-deep batting order (usually ~2hrs pre-game).
export interface BoxscoreLineup {
  home: BatterLineupEntry[]
  away: BatterLineupEntry[]
  posted: boolean
}
