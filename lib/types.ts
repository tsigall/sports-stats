// Raw stats fetched from MLB API — all counting stats per team per season
export interface TeamBattingStats {
  teamId: number
  teamName: string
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
  abbreviation: string
  wins: number
  losses: number
  gamesPlayed: number
  offWarPerGame: number         // Batting runs per game / runsPerWin
  pitWarPerGame: number         // FIP WAR per game
  netAdjRPerGame: number        // offWarPerGame - pitWarPerGame
  actualRdPerGame: number       // raw (runs scored - runs allowed) / G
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
}
