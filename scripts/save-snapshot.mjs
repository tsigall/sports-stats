// Fetches current MLB team rankings and writes them to data/rank-snapshot.json.
// Run weekly via GitHub Actions (.github/workflows/update-snapshot.yml).
import { writeFileSync, mkdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

const BASE_URL = 'https://statsapi.mlb.com/api/v1'
const SEASON = '2026'

// All 30 unique MLB team IDs
const TEAM_IDS = [
  108, 109, 110, 111, 112, 113, 114, 115, 116, 117,
  118, 119, 120, 121, 133, 134, 135, 136, 137, 138,
  139, 140, 141, 142, 143, 144, 145, 146, 147, 158,
]

// Mirrors lib/constants.ts
const PARK_FACTORS = {
  COL: 115, CIN: 109, TEX: 107, BOS: 106, PHI: 105, BAL: 105, ATL: 104,
  MIL: 104, NYY: 103, ARI: 103, MIA: 103, SEA: 103, MIN: 102, HOU: 101,
  KC: 101, LAA: 100, NYM: 100, CHC: 100, TOR: 100, CLE: 99, DET: 99,
  OAK: 99, PIT: 99, STL: 98, TB: 98, WSH: 97, CWS: 97, SF: 96, LAD: 96, SDP: 95,
}
const LW = { wBB: 0.690, wHBP: 0.720, w1B: 0.870, w2B: 1.217, w3B: 1.529, wHR: 1.940, wOBAScale: 1.157, lgwOBA: 0.310 }
const FIP_CONSTANT = 3.10
const REPLACEMENT_FIP = 5.00
const RUNS_PER_WIN = 9.5

function parkFactor(abbrev) {
  return (PARK_FACTORS[abbrev] ?? 100) / 100
}

function parseIP(ip) {
  const [whole, thirds] = String(ip).split('.').map(Number)
  return whole + (thirds || 0) / 3
}

function offWarPerGame(s, abbrev) {
  const nonIbbBB = (s.baseOnBalls ?? 0) - (s.intentionalWalks ?? 0)
  const singles = (s.hits ?? 0) - (s.doubles ?? 0) - (s.triples ?? 0) - (s.homeRuns ?? 0)
  const denom = (s.atBats ?? 0) + nonIbbBB + (s.sacFlies ?? 0) + (s.hitByPitch ?? 0)
  if (denom === 0 || (s.gamesPlayed ?? 0) === 0) return 0
  const woba = (LW.wBB * nonIbbBB + LW.wHBP * (s.hitByPitch ?? 0) + LW.w1B * singles +
    LW.w2B * (s.doubles ?? 0) + LW.w3B * (s.triples ?? 0) + LW.wHR * (s.homeRuns ?? 0)) / denom
  const wraa = ((woba - LW.lgwOBA) / LW.wOBAScale) * (s.plateAppearances ?? 0)
  return Math.round(wraa / parkFactor(abbrev) / s.gamesPlayed / RUNS_PER_WIN * 162 * 10) / 10
}

function pitWarPerGame(s, abbrev) {
  const ip = parseIP(s.inningsPitched ?? '0.0')
  if (ip === 0 || (s.gamesPlayed ?? 0) === 0) return 0
  const fip = (13 * (s.homeRuns ?? 0) + 3 * ((s.baseOnBalls ?? 0) + (s.hitByPitch ?? 0)) - 2 * (s.strikeOuts ?? 0)) / ip + FIP_CONSTANT
  const warSeason = Math.max(0, ((REPLACEMENT_FIP - fip / parkFactor(abbrev)) / 9) * ip / RUNS_PER_WIN)
  return Math.round(warSeason / s.gamesPlayed * 162 * 10) / 10
}

async function fetchTeam(id) {
  const [battingRes, teamRes, pitchingRes] = await Promise.all([
    fetch(`${BASE_URL}/teams/${id}/stats?stats=season&season=${SEASON}&group=hitting`),
    fetch(`${BASE_URL}/teams/${id}`),
    fetch(`${BASE_URL}/teams/${id}/stats?stats=season&season=${SEASON}&group=pitching`),
  ])
  const [battingData, teamData, pitchingData] = await Promise.all([
    battingRes.json(), teamRes.json(), pitchingRes.json(),
  ])

  const rawAbbrev = teamData.teams?.[0]?.abbreviation ?? ''
  const abbrev = rawAbbrev === 'SD' ? 'SDP' : rawAbbrev
  const batting = battingData?.stats?.[0]?.splits?.[0]?.stat
  const pitching = pitchingData?.stats?.[0]?.splits?.[0]?.stat

  if (!batting || !pitching || !(batting.gamesPlayed > 0)) return null

  const net = Math.round((offWarPerGame(batting, abbrev) + pitWarPerGame(pitching, abbrev)) * 10) / 10
  return { teamId: id, net }
}

async function main() {
  console.log(`Fetching rankings for ${TEAM_IDS.length} teams...`)
  const results = await Promise.all(TEAM_IDS.map(fetchTeam))
  const valid = results.filter(Boolean).sort((a, b) => b.net - a.net)

  const snapshot = {
    savedAt: new Date().toISOString(),
    rankings: valid.map((t, i) => ({ teamId: t.teamId, rank: i + 1 })),
  }

  const outputPath = join(__dirname, '..', 'data', 'rank-snapshot.json')
  mkdirSync(join(__dirname, '..', 'data'), { recursive: true })
  writeFileSync(outputPath, JSON.stringify(snapshot, null, 2) + '\n')
  console.log(`Saved ${snapshot.rankings.length} teams → data/rank-snapshot.json (${snapshot.savedAt})`)
}

main().catch(err => { console.error(err); process.exit(1) })
